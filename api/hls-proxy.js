/**
 * Vercel Serverless Function: /api/hls-proxy
 * Signed streaming proxy for CloudX .m3u8 manifests, .ts/.m4s media segments, and .vtt/.srt subtitles.
 * Protected by HMAC-SHA256 signatures, strict IP/DNS/redirect SSRF defense, origin-restricted CORS,
 * sliding-window rate limiting, and non-document media Content-Type enforcement.
 */
import zlib from 'node:zlib';
import { extractDirectMediaFromHost } from './_cloudxCore.js';
import {
  evaluateCors,
  checkRateLimit,
  verifySignedProxyParams,
  signProxyUrl,
  assertPublicHttpUrl,
  safeFetch,
  sanitizeHeaderValue,
  readTextBounded,
} from './_security.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TOKEN_TTL_MS = 10 * 60 * 1000;
const TOKEN_CACHE_MAX = 150;
const containerTokenCache = new Map();
const inflightRefresh = new Map();

const DANGEROUS_CONTENT_TYPE_REGEX =
  /(text\/html|application\/xhtml|image\/svg|javascript|ecmascript|text\/xml|application\/xml)/i;

function getCachedToken(embedUrl) {
  const entry = containerTokenCache.get(embedUrl);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    containerTokenCache.delete(embedUrl);
    return null;
  }
  return entry;
}

async function refreshContainerToken(embedUrl, ref) {
  if (!embedUrl) return null;
  if (inflightRefresh.has(embedUrl)) {
    return inflightRefresh.get(embedUrl);
  }

  const job = (async () => {
    try {
      const extracted = await extractDirectMediaFromHost(embedUrl, ref, { skipVerify: true });
      const candidates = extracted?.streams || [];
      const streamCand = candidates.find((s) => /\/stream\//i.test(s.url));
      const hls2Cand = candidates.find((s) => /\/hls2\//i.test(s.url));
      const fallbackCand = candidates.find((s) => s.type === 'hls') || candidates[0];
      if (!streamCand && !hls2Cand && !fallbackCand) return null;

      let streamUrl = '';
      if (streamCand?.url) {
        const verifiedStream = await assertPublicHttpUrl(streamCand.url);
        streamUrl = verifiedStream.href;
      }

      let hls2Origin = '';
      let hls2Search = '';
      if (hls2Cand?.url) {
        const verifiedHls2 = await assertPublicHttpUrl(hls2Cand.url);
        hls2Origin = verifiedHls2.origin;
        hls2Search = verifiedHls2.search;
      }

      let fallbackUrl = '';
      let fallbackChildSearch = '';
      if (!streamUrl && !hls2Origin && fallbackCand?.url) {
        const verifiedFallback = await assertPublicHttpUrl(fallbackCand.url);
        fallbackUrl = verifiedFallback.href;
        if (/latencywriter-uplink\.com/i.test(verifiedFallback.hostname)) {
          try {
            const mRes = await safeFetch(
              verifiedFallback.href,
              {
                headers: {
                  'User-Agent': USER_AGENT,
                  Referer: fallbackCand.referer || ref || '',
                },
                signal: AbortSignal.timeout(3500),
              },
              2
            );
            if (mRes.ok) {
              const mTxt = await mRes.text();
              const childLine = mTxt
                .split(/\r?\n/)
                .map((l) => l.trim())
                .find((l) => l && !l.startsWith('#'));
              if (childLine) {
                const parsedChild = new URL(childLine, verifiedFallback.href);
                fallbackChildSearch = parsedChild.search;
              }
            }
          } catch {
            // Keep master fallbackUrl even if child prefetch fails
          }
        }
      }

      const tokenEntry = {
        streamUrl,
        hls2Origin,
        hls2Search,
        fallbackUrl,
        fallbackChildSearch,
        expiresAt: Date.now() + TOKEN_TTL_MS,
      };
      if (containerTokenCache.size >= TOKEN_CACHE_MAX) {
        const oldest = containerTokenCache.keys().next().value;
        if (oldest) containerTokenCache.delete(oldest);
      }
      containerTokenCache.set(embedUrl, tokenEntry);
      return tokenEntry;
    } catch {
      return null;
    } finally {
      inflightRefresh.delete(embedUrl);
    }
  })();

  inflightRefresh.set(embedUrl, job);
  return job;
}

function applyContainerToken(targetUrlObj, tokenInfo, preferStreamFallback = false) {
  if (!tokenInfo) return targetUrlObj;
  try {
    if (/\/stream\//i.test(targetUrlObj.pathname) && /\.m3u8$/i.test(targetUrlObj.pathname) && tokenInfo.streamUrl) {
      const freshUrl = new URL(tokenInfo.streamUrl);
      const targetFile = targetUrlObj.pathname.split('/').pop();
      if (targetFile && targetFile !== 'master.m3u8' && /\/stream\//i.test(freshUrl.pathname)) {
        freshUrl.pathname = freshUrl.pathname.replace(/\/[^/]+$/, `/${targetFile}`);
      }
      return freshUrl;
    }

    if (/\/hls2\//i.test(targetUrlObj.pathname)) {
      if (preferStreamFallback && tokenInfo.streamUrl && /master\.m3u8$/i.test(targetUrlObj.pathname)) {
        return new URL(tokenInfo.streamUrl);
      }
      if (tokenInfo.hls2Origin) {
        const rebuilt = new URL(targetUrlObj.href);
        const freshOriginUrl = new URL(tokenInfo.hls2Origin);
        rebuilt.protocol = freshOriginUrl.protocol;
        rebuilt.host = freshOriginUrl.host;
        if (tokenInfo.hls2Search) {
          rebuilt.search = tokenInfo.hls2Search;
        }
        return rebuilt;
      }
      if (tokenInfo.streamUrl && /master\.m3u8$/i.test(targetUrlObj.pathname)) {
        return new URL(tokenInfo.streamUrl);
      }
    }

    if (tokenInfo.fallbackUrl) {
      if (/master\.m3u8$/i.test(targetUrlObj.pathname)) {
        return new URL(tokenInfo.fallbackUrl);
      }
      if (/latencywriter-uplink\.com/i.test(targetUrlObj.hostname) && tokenInfo.fallbackChildSearch) {
        const freshMaster = new URL(tokenInfo.fallbackUrl);
        const healed = new URL(targetUrlObj.href);
        healed.protocol = freshMaster.protocol;
        healed.host = freshMaster.host;
        healed.search = tokenInfo.fallbackChildSearch;
        return healed;
      }
    }
    return targetUrlObj;
  } catch {
    return targetUrlObj;
  }
}

function rewriteM3u8Manifest(manifestText, baseUrl, ref, emb, origin = '') {
  const lines = manifestText.split(/\r?\n/);
  const hasItaDefault = lines.some(
    (l) => /#EXT-X-MEDIA:/i.test(l) && /TYPE=AUDIO/i.test(l) && /LANGUAGE="ita"/i.test(l) && /DEFAULT=YES/i.test(l)
  );
  const hasEngAudio = lines.some(
    (l) => /#EXT-X-MEDIA:/i.test(l) && /TYPE=AUDIO/i.test(l) && /LANGUAGE="eng"/i.test(l)
  );
  const preferEnglishAudio = hasItaDefault && hasEngAudio;

  return lines
    .map((rawLine) => {
      const line = rawLine.trim();
      if (!line) return rawLine;

      if (line.startsWith('#')) {
        let updatedLine = rawLine;
        if (preferEnglishAudio && /#EXT-X-MEDIA:/i.test(updatedLine) && /TYPE=AUDIO/i.test(updatedLine)) {
          if (/LANGUAGE="ita"/i.test(updatedLine)) {
            updatedLine = updatedLine
              .replace(/\bDEFAULT=YES\b/gi, 'DEFAULT=NO')
              .replace(/\bAUTOSELECT=YES\b/gi, 'AUTOSELECT=NO');
          } else if (/LANGUAGE="eng"/i.test(updatedLine)) {
            updatedLine = updatedLine
              .replace(/\bDEFAULT=NO\b/gi, 'DEFAULT=YES')
              .replace(/\bAUTOSELECT=NO\b/gi, 'AUTOSELECT=YES');
          }
        }
        return updatedLine.replace(/URI="([^"]+)"/gi, (_, uriVal) => {
          try {
            const abs = new URL(uriVal, baseUrl).href;
            return `URI="${signProxyUrl(abs, ref, emb, origin)}"`;
          } catch {
            return `URI="${uriVal}"`;
          }
        });
      }

      try {
        const abs = new URL(line, baseUrl).href;
        return signProxyUrl(abs, ref, emb, origin);
      } catch {
        return rawLine;
      }
    })
    .join('\n');
}

function convertSrtToVtt(srtText) {
  const clean = (srtText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return clean.startsWith('WEBVTT') ? clean : `WEBVTT\n\n${clean}`;
}

function decodeSubtitleBuffer(buf) {
  if (!buf || buf.length === 0) return '';
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.allocUnsafe(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    return swapped.toString('utf16le');
  }
  return buf.toString('utf8');
}

function extractSubFromZipBuffer(buf) {
  if (!buf || buf.length < 22) return null;
  // Pass 1: Local file headers when compressed size is populated
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const flags = buf.readUInt16LE(offset + 6);
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    if ((flags & 0x08) !== 0 || compSize === 0xffffffff) break;
    const fileName = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    if (dataStart + compSize > buf.length) break;
    const rawData = buf.subarray(dataStart, dataStart + compSize);
    if (/\.(vtt|srt)$/i.test(fileName) && !/__MACOSX/i.test(fileName)) {
      const out = method === 0 ? rawData : method === 8 ? zlib.inflateRawSync(rawData) : null;
      if (out) return { fileName, text: decodeSubtitleBuffer(out) };
    }
    offset = dataStart + compSize;
  }

  // Pass 2: Central directory scan (handles data-descriptor ZIPs)
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) !== 0x06054b50) continue;
    let cdOff = buf.readUInt32LE(i + 16);
    const total = buf.readUInt16LE(i + 10);
    for (let e = 0; e < total && cdOff + 46 <= buf.length; e++) {
      if (buf.readUInt32LE(cdOff) !== 0x02014b50) break;
      const method = buf.readUInt16LE(cdOff + 10);
      const compSize = buf.readUInt32LE(cdOff + 20);
      const nameLen = buf.readUInt16LE(cdOff + 28);
      const extraLen = buf.readUInt16LE(cdOff + 30);
      const commentLen = buf.readUInt16LE(cdOff + 32);
      const localOff = buf.readUInt32LE(cdOff + 42);
      const fileName = buf.subarray(cdOff + 46, cdOff + 46 + nameLen).toString('utf8');
      if (/\.(vtt|srt)$/i.test(fileName) && !/__MACOSX/i.test(fileName) && localOff + 30 <= buf.length) {
        const lNameLen = buf.readUInt16LE(localOff + 26);
        const lExtraLen = buf.readUInt16LE(localOff + 28);
        const dataStart = localOff + 30 + lNameLen + lExtraLen;
        if (dataStart + compSize <= buf.length) {
          const rawData = buf.subarray(dataStart, dataStart + compSize);
          const out = method === 0 ? rawData : method === 8 ? zlib.inflateRawSync(rawData) : null;
          if (out) return { fileName, text: decodeSubtitleBuffer(out) };
        }
      }
      cdOff += 46 + nameLen + extraLen + commentLen;
    }
    break;
  }
  return null;
}

export async function OPTIONS(request) {
  const cors = evaluateCors(request);
  if (!cors.allowed) {
    return new Response(null, { status: 403, headers: cors.headers });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...cors.headers,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type',
    },
  });
}

export async function GET(request) {
  const cors = evaluateCors(request);
  if (!cors.allowed) {
    return Response.json({ error: 'Origin not allowed' }, { status: 403, headers: cors.headers });
  }

  const rl = checkRateLimit(request, 'hls-proxy', 300, 60000);
  if (!rl.allowed) {
    return Response.json(
      { error: 'Too many requests' },
      { status: 429, headers: { ...cors.headers, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const baseSecHeaders = {
    ...cors.headers,
    'Content-Security-Policy': 'sandbox',
  };

  try {
    const reqUrl = new URL(request.url);
    const targetRaw = reqUrl.searchParams.get('url') || '';
    const refParam = reqUrl.searchParams.get('ref') || '';
    const originParam = reqUrl.searchParams.get('origin') || '';
    const embParam = reqUrl.searchParams.get('emb') || '';
    const expParam = reqUrl.searchParams.get('exp') || '';
    const sigParam = reqUrl.searchParams.get('sig') || '';

    if (!targetRaw) {
      return Response.json({ error: 'Missing required url parameter' }, { status: 400, headers: baseSecHeaders });
    }

    const sigCheck = verifySignedProxyParams({
      url: targetRaw,
      ref: refParam,
      emb: embParam,
      origin: originParam,
      exp: expParam,
      sig: sigParam,
    });
    if (!sigCheck.ok) {
      return Response.json({ error: 'Forbidden' }, { status: 403, headers: baseSecHeaders });
    }

    let parsedTarget;
    try {
      parsedTarget = await assertPublicHttpUrl(targetRaw);
    } catch {
      return Response.json({ error: 'Blocked target host' }, { status: 403, headers: baseSecHeaders });
    }

    if (embParam) {
      try {
        await assertPublicHttpUrl(embParam);
      } catch {
        return Response.json({ error: 'Blocked embed host' }, { status: 403, headers: baseSecHeaders });
      }
    }

    const upstreamHeaders = {
      'User-Agent': USER_AGENT,
      Accept: '*/*',
    };

    const looksLikePlaylist =
      /\.m3u8(\?|$)/i.test(parsedTarget.pathname + parsedTarget.search) ||
      /\/playlist\/\d+/i.test(parsedTarget.pathname);
    if (looksLikePlaylist) {
      upstreamHeaders['Accept-Encoding'] = 'identity';
    }

    const safeRef = sanitizeHeaderValue(refParam);
    if (safeRef && /^https?:\/\//i.test(safeRef)) {
      upstreamHeaders.Referer = safeRef;
    }

    const safeOrigin = sanitizeHeaderValue(originParam);
    if (safeOrigin && /^https?:\/\//i.test(safeOrigin)) {
      upstreamHeaders.Origin = safeOrigin;
    }

    const safeRange = sanitizeHeaderValue(request.headers.get('range'), 100);
    if (safeRange && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(safeRange)) {
      upstreamHeaders.Range = safeRange;
    }

    let activeTarget = parsedTarget;
    if (embParam) {
      const cachedToken = getCachedToken(embParam);
      if (cachedToken) {
        activeTarget = applyContainerToken(parsedTarget, cachedToken);
        try {
          activeTarget = await assertPublicHttpUrl(activeTarget.href);
        } catch {
          activeTarget = parsedTarget;
        }
      }
    }

    const isStreamPath = /\/stream\//i.test(parsedTarget.pathname);
    const fetchOnce = (href, timeoutMs = 8500) =>
      safeFetch(
        href,
        {
          method: 'GET',
          headers: upstreamHeaders,
          signal: AbortSignal.timeout(timeoutMs),
        },
        4
      );

    let upstream = null;
    let firstErr = null;
    try {
      upstream = await fetchOnce(activeTarget.href, embParam && isStreamPath ? 3800 : 8500);
    } catch (err) {
      firstErr = err;
    }

    const shouldRefreshToken =
      Boolean(embParam) &&
      (Boolean(firstErr) ||
        upstream?.status === 403 ||
        upstream?.status === 404 ||
        upstream?.status === 410 ||
        upstream?.status === 502 ||
        upstream?.status === 503);

    if (shouldRefreshToken) {
      if (upstream?.body) upstream.body.cancel().catch(() => {});
      const freshToken = await refreshContainerToken(embParam, safeRef);
      if (freshToken) {
        const refreshedUrl = applyContainerToken(parsedTarget, freshToken, !isStreamPath);
        activeTarget = await assertPublicHttpUrl(refreshedUrl.href);
        upstream = await fetchOnce(activeTarget.href, 8500);
        firstErr = null;
      }
    }

    if (firstErr) {
      throw firstErr;
    }

    if (!upstream.ok && upstream.status !== 206) {
      if (upstream.body) upstream.body.cancel().catch(() => {});
      console.error(`[/api/hls-proxy] Upstream HTTP ${upstream.status} for ${activeTarget.hostname}`);
      return new Response(`Upstream error HTTP ${upstream.status}`, {
        status: upstream.status,
        headers: baseSecHeaders,
      });
    }

    const finalUrl = upstream.url || activeTarget.href;
    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isDisguisedHlsSegment =
      contentType.includes('text/html') &&
      /\/hls\/.+\.html(\?|$)/i.test(finalUrl) &&
      parsedTarget.searchParams.has('token') &&
      parsedTarget.searchParams.has('expires');

    // Never proxy active web documents, SVGs, or scripts back to the browser
    if (!isDisguisedHlsSegment && DANGEROUS_CONTENT_TYPE_REGEX.test(contentType)) {
      if (upstream.body) upstream.body.cancel().catch(() => {});
      return Response.json({ error: 'Unsupported media type' }, { status: 415, headers: baseSecHeaders });
    }

    const isZipSubtitle =
      /\.zip(\?|$)/i.test(finalUrl) ||
      contentType.includes('application/zip') ||
      contentType.includes('application/x-zip');

    if (isZipSubtitle) {
      const ab = await upstream.arrayBuffer();
      if (ab.byteLength > 2 * 1024 * 1024) {
        return Response.json({ error: 'Subtitle archive too large' }, { status: 413, headers: baseSecHeaders });
      }
      const extracted = extractSubFromZipBuffer(Buffer.from(ab));
      if (!extracted || !extracted.text.trim()) {
        return Response.json({ error: 'No subtitle inside archive' }, { status: 404, headers: baseSecHeaders });
      }
      const vttBody = convertSrtToVtt(extracted.text);
      return new Response(vttBody, {
        status: 200,
        headers: {
          ...baseSecHeaders,
          'Content-Type': 'text/vtt; charset=utf-8',
          'Cache-Control': 'public, max-age=600',
        },
      });
    }

    const isSubtitleUrl =
      /\.(vtt|srt)(\?|$)/i.test(finalUrl) ||
      contentType.includes('text/vtt') ||
      contentType.includes('subrip') ||
      contentType.includes('x-subrip');

    if (isSubtitleUrl) {
      const subText = await readTextBounded(upstream, 5 * 1024 * 1024);
      const vttBody =
        /\.srt(\?|$)/i.test(finalUrl) || !subText.trim().startsWith('WEBVTT')
          ? convertSrtToVtt(subText)
          : subText;

      return new Response(vttBody, {
        status: 200,
        headers: {
          ...baseSecHeaders,
          'Content-Type': 'text/vtt; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    const isM3u8Header =
      contentType.includes('mpegurl') ||
      contentType.includes('x-mpegurl') ||
      /\.m3u8(\?|$)/i.test(finalUrl);

    if (isM3u8Header) {
      const manifestText = await readTextBounded(upstream, 5 * 1024 * 1024);
      if (manifestText.trimStart().startsWith('#EXTM3U')) {
        const rewritten = rewriteM3u8Manifest(manifestText, finalUrl, safeRef, embParam, safeOrigin);
        return new Response(rewritten, {
          status: 200,
          headers: {
            ...baseSecHeaders,
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Cache-Control': 'public, max-age=30',
          },
        });
      }
      return Response.json({ error: 'Invalid media playlist' }, { status: 415, headers: baseSecHeaders });
    }

    const outHeaders = new Headers({
      ...baseSecHeaders,
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
      'Cache-Control': 'public, max-age=300',
    });

    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      if (isDisguisedHlsSegment && h === 'content-type') continue;
      const val = upstream.headers.get(h);
      if (val) outHeaders.set(h, val);
    }

    if (isDisguisedHlsSegment) {
      outHeaders.set('content-type', 'video/mp2t');
      outHeaders.set('x-content-type-options', 'nosniff');
    } else if (!outHeaders.has('content-type')) {
      outHeaders.set('content-type', 'video/mp2t');
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  } catch (err) {
    console.error('[/api/hls-proxy] Proxy failure:', err.message);
    return new Response('Upstream proxy error', {
      status: 502,
      headers: baseSecHeaders,
    });
  }
}
