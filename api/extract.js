/**
 * Vercel Serverless Function: /api/extract
 * Extracts direct .m3u8 / .mp4 streams and .vtt/.srt subtitles across CloudX providers.
 * Enforces Origin-restricted CORS, per-IP rate limiting, strict query sanitization,
 * and signs every generated /api/hls-proxy URL with HMAC-SHA256.
 */
import crypto from 'node:crypto';
import { getCloudXMirrors, PROVIDER_PRIORITY, extractFromProvider } from './_cloudxCore.js';
import {
  evaluateCors,
  checkRateLimit,
  signProxyUrl,
  sanitizeQueryText,
  sanitizeYear,
  clampInt,
} from './_security.js';

const EXTRACT_CACHE_TTL_MS = 15 * 60 * 1000;
const EXTRACT_CACHE_MAX = 200;
const extractCache = new Map();

function getCachedExtraction(key) {
  const hit = extractCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    extractCache.delete(key);
    return null;
  }
  return hit.payload;
}

function setCachedExtraction(key, payload) {
  if (extractCache.size >= EXTRACT_CACHE_MAX) {
    const oldestKey = extractCache.keys().next().value;
    if (oldestKey) extractCache.delete(oldestKey);
  }
  extractCache.set(key, { payload, expiresAt: Date.now() + EXTRACT_CACHE_TTL_MS });
}

const VIDROCK_GCM_KEY = Buffer.from(
  '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f',
  'hex'
);

function decryptVidrockToken(rawB64Url) {
  let b64 = String(rawB64Url || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 28) throw new Error('Ciphertext too short');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(buf.length - 16);
  const ct = buf.subarray(12, buf.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', VIDROCK_GCM_KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

function streamScore(s) {
  if (s.provider === 'vidrock') {
    if (s.isRegionalDub) return 85;
    return s.priorityScore || 135;
  }
  if (s.provider === 'vixsrc') return 125;
  let score = s.type === 'hls' ? 100 : 10;
  if (/\/hls2\/|acek-cdn|dramiyos-cdn|premilkyway|radiantgroveproduction/i.test(s.url)) {
    score += 50;
  } else if (/\/stream\//i.test(s.url)) {
    score -= 10;
  }
  return score;
}

async function fetchGraniteSubtitles(tmdbId, type, season, episode) {
  if (!tmdbId) return [];
  try {
    const endpoint =
      type === 'tv'
        ? `https://sub.vdrk.site/v1/tv/${tmdbId}/${season}/${episode}`
        : `https://sub.vdrk.site/v1/movie/${tmdbId}`;
    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://vidora.ac/',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const list = await res.json();
    if (!Array.isArray(list)) return [];

    const valid = list.filter((e) => e && typeof e.file === 'string' && e.file.startsWith('http') && e.label);
    const indo = valid.filter((e) => /indo|bahasa/i.test(e.label)).slice(0, 3);
    const engNonHi = valid.filter((e) => /^english(?:\s*\d+)?$/i.test(e.label.trim()));
    const engAny = valid.filter((e) => /^english\b/i.test(e.label.trim()));
    const eng = (engNonHi.length > 0 ? engNonHi : engAny).slice(0, 2);
    const malay = valid.filter((e) => /malay/i.test(e.label)).slice(0, 1);

    const out = [];
    const pushTrack = (entry, lang, displayPrefix) => {
      try {
        const encoded = encodeURI(entry.file.trim());
        out.push({
          url: encoded,
          label: displayPrefix ? `${displayPrefix} (${entry.label.trim()})` : entry.label.trim(),
          lang,
          referer: 'https://vidora.ac/',
        });
      } catch {}
    };
    for (const e of indo) pushTrack(e, 'id', 'Indonesia');
    for (const e of eng) pushTrack(e, 'en', 'English');
    for (const e of malay) pushTrack(e, 'ms', 'Malay');
    return out;
  } catch {
    return [];
  }
}

async function fetchImdbId(tmdbId, type) {
  if (!tmdbId) return '';
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${type === 'tv' ? 'tv' : 'movie'}/${tmdbId}/external_ids?api_key=4e44d9029b1270a757cddc766a1bcb63`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return '';
    const json = await res.json();
    return typeof json?.imdb_id === 'string' && /^tt\d+$/i.test(json.imdb_id.trim()) ? json.imdb_id.trim() : '';
  } catch {
    return '';
  }
}

async function fetchOpenSubtitlesV3(imdbId, type, season, episode) {
  if (!imdbId) return [];
  try {
    const endpoint =
      type === 'tv'
        ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${season}:${episode}.json`
        : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;
    const res = await fetch(endpoint, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.subtitles) ? data.subtitles : [];
    const indo = list.filter((s) => /^(ind|id|in)$/i.test(String(s?.lang || '').trim()) && typeof s.url === 'string').slice(0, 3);
    const eng = list.filter((s) => /^eng?$/i.test(String(s?.lang || '').trim()) && typeof s.url === 'string').slice(0, 1);

    const out = [];
    indo.forEach((s, idx) => {
      out.push({
        url: s.url,
        label: idx === 0 ? 'Indonesia (OpenSubtitles)' : `Indonesia (OpenSubtitles ${idx + 1})`,
        lang: 'id',
        referer: '',
      });
    });
    if (eng[0]) {
      out.push({
        url: eng[0].url,
        label: 'English (OpenSubtitles)',
        lang: 'en',
        referer: '',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchYifyIndoSubtitles(imdbId, type) {
  if (!imdbId || type === 'tv') return [];
  try {
    const pageRes = await fetch(`https://yifysubtitles.ch/movie-imdb/${imdbId}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!pageRes.ok) return [];
    const html = await pageRes.text();
    const indoRows = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)].filter((m) => /Indonesian/i.test(m[0]));
    const detailPaths = indoRows
      .map((m) => m[0].match(/href="(\/subtitles\/[^"]+)"/i)?.[1])
      .filter(Boolean)
      .slice(0, 2);

    const out = [];
    await Promise.all(
      detailPaths.map(async (p, idx) => {
        try {
          const dRes = await fetch(`https://yifysubtitles.ch${p}`, {
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://yifysubtitles.ch/movie-imdb/${imdbId}` },
            signal: AbortSignal.timeout(3000),
          });
          if (!dRes.ok) return;
          const dHtml = await dRes.text();
          const dlPath = dHtml.match(/href="(\/subtitle\/[^"]+\.zip)"/i)?.[1];
          if (!dlPath) return;
          out.push({
            url: `https://yifysubtitles.ch${dlPath}`,
            label: idx === 0 ? 'Indonesia (YIFY)' : `Indonesia (YIFY ${idx + 1})`,
            lang: 'id',
            referer: 'https://yifysubtitles.ch/',
          });
        } catch {}
      })
    );
    return out;
  } catch {
    return [];
  }
}

async function fetchExtraIndoSubtitles(tmdbId, type, season, episode) {
  if (!tmdbId) return [];
  const imdbId = await fetchImdbId(tmdbId, type);
  if (!imdbId) return [];
  const [osSubs, yifySubs] = await Promise.all([
    fetchOpenSubtitlesV3(imdbId, type, season, episode),
    fetchYifyIndoSubtitles(imdbId, type),
  ]);
  return [...yifySubs, ...osSubs];
}

async function extractFromVixSrc(tmdbId, type, season, episode) {
  if (!tmdbId) return null;
  const userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
  try {
    const apiUrl =
      type === 'tv'
        ? `https://vixsrc.to/api/tv/${tmdbId}/${season}/${episode}?lang=en`
        : `https://vixsrc.to/api/movie/${tmdbId}?lang=en`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': userAgent,
        Referer: 'https://vixsrc.to/',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.src || typeof data.src !== 'string') return null;

    const embedUrl = data.src.startsWith('http') ? data.src : `https://vixsrc.to${data.src}`;
    const embedRes = await fetch(embedUrl, {
      headers: {
        'User-Agent': userAgent,
        Referer: 'https://vixsrc.to/',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!embedRes.ok) return null;

    const html = await embedRes.text();
    const idx = html.indexOf('window.masterPlaylist');
    if (idx === -1) return null;

    const blk = html.slice(idx, idx + 700);
    const urlMatch = blk.match(/url:\s*['"]([^'"]+)['"]/);
    const tokenMatch = blk.match(/['"]token['"]:\s*['"]([^'"]+)['"]/);
    const expiresMatch = blk.match(/['"]expires['"]:\s*['"]([^'"]+)['"]/);
    if (!urlMatch || !tokenMatch || !expiresMatch) return null;

    const masterUrl = new URL(urlMatch[1]);
    masterUrl.searchParams.set('token', tokenMatch[1]);
    masterUrl.searchParams.set('expires', expiresMatch[1]);
    if (/window\.canPlayFHD\s*=\s*true/i.test(blk)) {
      masterUrl.searchParams.set('h', '1');
    }

    return {
      provider: 'vixsrc',
      providerLabel: 'Global HD',
      matchedTitle: null,
      streams: [
        {
          provider: 'vixsrc',
          providerLabel: 'Global HD',
          host: 'vixsrc',
          url: masterUrl.toString(),
          referer: embedUrl,
          origin: 'https://vixsrc.to',
          embedUrl: '',
          type: 'hls',
          forceProxy: true,
        },
      ],
      subtitles: [],
    };
  } catch {
    return null;
  }
}

async function extractFromVidrock(tmdbId, type, season, episode) {
  if (!tmdbId) return null;
  const userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
  try {
    const endpoint =
      type === 'tv'
        ? `https://vidrock.net/api/tv/${tmdbId}/${season}/${episode}`
        : `https://vidrock.net/api/movie/${tmdbId}`;
    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': userAgent,
        Referer: 'https://vidrock.net/',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json || typeof json !== 'object') return null;

    const candidates = [];
    const srvRank = { Astra: 138, Nova: 136, Lyra: 134, Elara: 130, Vega: 128 };
    for (const [srv, entry] of Object.entries(json)) {
      if (!entry || typeof entry !== 'object' || !entry.url) continue;
      let decodedUrl = '';
      try {
        decodedUrl = decryptVidrockToken(entry.url);
      } catch {
        continue;
      }
      if (!decodedUrl.startsWith('http') || /cdn2\.ngcloud\.app/i.test(decodedUrl)) continue;
      const lang = String(entry.language || 'Original').trim();
      const isRegionalDub = /\b(hindi|tamil|telugu|malayalam|kannada|bengali|punjabi|marathi)\b/i.test(lang);
      candidates.push({
        srv,
        url: decodedUrl,
        type: entry.type === 'mp4' && !decodedUrl.includes('.m3u8') ? 'mp4' : 'hls',
        lang,
        isRegionalDub,
        priorityScore: srvRank[srv] || 124,
      });
    }

    candidates.sort((a, b) => {
      if (a.isRegionalDub !== b.isRegionalDub) return a.isRegionalDub ? 1 : -1;
      return b.priorityScore - a.priorityScore;
    });

    const verified = await Promise.all(
      candidates.slice(0, 8).map(async (c) => {
        try {
          const r = await fetch(c.url, {
            method: c.type === 'mp4' ? 'HEAD' : 'GET',
            headers: {
              'User-Agent': userAgent,
              Referer: 'https://vidrock.net/',
              Origin: 'https://vidrock.net',
            },
            signal: AbortSignal.timeout(3500),
          });
          if (!r.ok) return null;
          if (c.type === 'hls') {
            const body = await r.text();
            if (!body.trimStart().startsWith('#EXTM3U')) return null;
          }
          return {
            provider: 'vidrock',
            providerLabel: `Global ${c.srv} (${c.lang})`,
            host: `vidrock_${c.srv.toLowerCase()}`,
            url: c.url,
            referer: 'https://vidrock.net/',
            origin: 'https://vidrock.net',
            embedUrl: '',
            type: c.type,
            isRegionalDub: c.isRegionalDub,
            priorityScore: c.priorityScore,
            forceProxy: Boolean(/planetaryodyssey|ngcloud/i.test(c.url)),
          };
        } catch {
          return null;
        }
      })
    );

    const working = verified.filter(Boolean);
    if (working.length === 0) return null;
    return {
      provider: 'vidrock',
      providerLabel: 'Global HD',
      matchedTitle: null,
      streams: working,
      subtitles: [],
    };
  } catch {
    return null;
  }
}

async function raceProvidersWithGrace(providerKeys, mirrors, params, graceMs = 1200, hardCapMs = 8000) {
  return new Promise((resolve) => {
    const results = [];
    let settled = 0;
    let done = false;
    let graceTimer = null;
    const total = providerKeys.length;
    if (total === 0) {
      resolve([]);
      return;
    }

    const finish = () => {
      if (done) return;
      done = true;
      if (graceTimer) clearTimeout(graceTimer);
      clearTimeout(hardTimer);
      resolve(results);
    };

    const hardTimer = setTimeout(finish, hardCapMs);

    for (const key of providerKeys) {
      extractFromProvider(key, mirrors[key], params)
        .then((res) => {
          if (done) return;
          if (res) results.push(res);
          settled += 1;
          if (res?.streams?.length > 0 && !graceTimer) {
            graceTimer = setTimeout(finish, graceMs);
          }
          if (settled >= total) {
            finish();
          }
        })
        .catch(() => {
          if (done) return;
          settled += 1;
          if (settled >= total) {
            finish();
          }
        });
    }
  });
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
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function GET(request) {
  const cors = evaluateCors(request);
  if (!cors.allowed) {
    return Response.json(
      { ok: false, error: 'Origin not allowed', streams: [], subtitles: [] },
      { status: 403, headers: cors.headers }
    );
  }

  const rl = checkRateLimit(request, 'extract', 30, 60000);
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: 'Too many requests', streams: [], subtitles: [] },
      { status: 429, headers: { ...cors.headers, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  try {
    const reqUrl = new URL(request.url);
    const title = sanitizeQueryText(reqUrl.searchParams.get('title'), 150);
    const originalTitle = sanitizeQueryText(reqUrl.searchParams.get('originalTitle'), 150);
    const year = sanitizeYear(reqUrl.searchParams.get('year'));
    const type = reqUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
    const season = clampInt(reqUrl.searchParams.get('season'), 1, 100, 1);
    const episode = clampInt(reqUrl.searchParams.get('episode'), 1, 2000, 1);
    const rawTmdb = (reqUrl.searchParams.get('tmdbId') || '').trim();
    const tmdbId = /^\d{1,10}$/.test(rawTmdb) ? rawTmdb : '';
    const rawHint = (reqUrl.searchParams.get('provider') || '').toLowerCase().trim();
    const hintProvider = /^[a-z0-9]{1,20}$/.test(rawHint) ? rawHint : '';
    const forceRefresh = reqUrl.searchParams.get('refresh') === '1';

    if (!title && !originalTitle) {
      return Response.json(
        { ok: false, error: 'Missing required query parameter: title', streams: [], subtitles: [] },
        { status: 400, headers: cors.headers }
      );
    }

    const mappedHint = hintProvider === 'layarkaca' ? 'filmkita' : hintProvider;
    const cacheKey = `${type}|${title.toLowerCase()}|${originalTitle.toLowerCase()}|${year}|${season}|${episode}|${mappedHint}`;

    if (!forceRefresh) {
      const cached = getCachedExtraction(cacheKey);
      if (cached) {
        return Response.json(cached, {
          headers: {
            ...cors.headers,
            'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
          },
        });
      }
    }

    const mirrors = await getCloudXMirrors();

    const orderedKeys = [];
    if (mappedHint && mirrors[mappedHint]) {
      orderedKeys.push(mappedHint);
    }
    for (const k of PROVIDER_PRIORITY) {
      if (!orderedKeys.includes(k) && mirrors[k]) {
        orderedKeys.push(k);
      }
    }

    const wave1 = orderedKeys.slice(0, 6);
    const wave2 = orderedKeys.slice(6, 16);
    const params = { title, originalTitle, year, type, season, episode, tmdbId };

    const [providerResults, graniteSubs, extraSubs, vixsrcResult, vidrockResult] = await Promise.all([
      raceProvidersWithGrace(wave1, mirrors, params, 2200, 7500),
      fetchGraniteSubtitles(tmdbId, type, season, episode),
      fetchExtraIndoSubtitles(tmdbId, type, season, episode),
      extractFromVixSrc(tmdbId, type, season, episode),
      extractFromVidrock(tmdbId, type, season, episode),
    ]);

    const providersChecked = [...wave1, ...(tmdbId ? ['vixsrc', 'vidrock'] : [])];
    let allProviderResults = [
      ...providerResults,
      ...(vixsrcResult ? [vixsrcResult] : []),
      ...(vidrockResult ? [vidrockResult] : []),
    ];
    const hasWave1Streams = providerResults.some((r) => Array.isArray(r?.streams) && r.streams.length > 0);
    const hasGlobalStreams =
      Boolean(vixsrcResult?.streams?.length > 0) || Boolean(vidrockResult?.streams?.length > 0);
    if (!hasWave1Streams && wave2.length > 0) {
      const wave2Keys = hasGlobalStreams ? wave2.slice(0, 6) : wave2;
      const wave2Grace = hasGlobalStreams ? 1200 : 1800;
      const wave2Cap = hasGlobalStreams ? 4200 : 6500;
      providersChecked.push(...wave2Keys);
      const wave2Results = await raceProvidersWithGrace(wave2Keys, mirrors, params, wave2Grace, wave2Cap);
      allProviderResults = [...allProviderResults, ...wave2Results];
    }

    const seenStreamUrls = new Set();
    const seenSubUrls = new Set();
    const rawStreams = [];
    const subtitles = [];
    let matchedTitle = null;

    for (const res of allProviderResults) {
      if (!matchedTitle && res.matchedTitle && res.streams.length > 0) {
        matchedTitle = res.matchedTitle;
      }
      for (const s of res.streams || []) {
        if (!s.url || seenStreamUrls.has(s.url)) continue;
        seenStreamUrls.add(s.url);
        rawStreams.push(s);
      }
      for (const sub of res.subtitles || []) {
        if (!sub.url || seenSubUrls.has(sub.url)) continue;
        seenSubUrls.add(sub.url);
        const proxiedSub = signProxyUrl(sub.url, sub.referer || '');
        subtitles.push({
          url: proxiedSub,
          rawUrl: sub.url,
          label: sub.label || 'Subtitle',
          lang: sub.lang || 'id',
        });
      }
    }

    for (const gsub of [...graniteSubs, ...extraSubs]) {
      if (!gsub.url || seenSubUrls.has(gsub.url)) continue;
      seenSubUrls.add(gsub.url);
      subtitles.push({
        url: signProxyUrl(gsub.url, gsub.referer || ''),
        rawUrl: gsub.url,
        label: gsub.label,
        lang: gsub.lang,
      });
    }

    rawStreams.sort((a, b) => streamScore(b) - streamScore(a));

    const seenProviderHost = new Set();
    const providerMirrorCount = Object.create(null);
    const streams = [];

    for (const s of rawStreams) {
      const phKey = `${s.provider}|${s.host}`;
      if (seenProviderHost.has(phKey)) continue;
      seenProviderHost.add(phKey);

      const pLabel = s.providerLabel || s.provider;
      const num = (providerMirrorCount[s.provider] || 0) + 1;
      providerMirrorCount[s.provider] = num;

      const signedProxy = signProxyUrl(s.url, s.referer || '', s.embedUrl || '', s.origin || '');

      streams.push({
        id: `${s.provider}_${s.host}_${streams.length}`,
        label: `${pLabel} HD ${num}`,
        url: s.forceProxy ? signedProxy : s.url,
        proxyUrl: signedProxy,
        embedUrl: s.embedUrl || '',
        preferProxy: Boolean(s.forceProxy) || /tnmr\.org|\/stream\//i.test(s.url),
        type: s.type || 'hls',
        provider: s.provider,
        providerLabel: pLabel,
        host: s.host,
      });
    }

    subtitles.sort((a, b) => {
      const rank = (l) => (l.lang === 'id' ? 0 : l.lang === 'en' ? 1 : 2);
      return rank(a) - rank(b);
    });

    const payload = {
      ok: streams.length > 0,
      matchedTitle: matchedTitle || title || originalTitle,
      streams,
      subtitles,
      providersChecked,
    };

    if (streams.length > 0) {
      setCachedExtraction(cacheKey, payload);
    }

    return Response.json(payload, {
      headers: {
        ...cors.headers,
        'Cache-Control': streams.length > 0 ? 's-maxage=120, stale-while-revalidate=300' : 'no-store',
      },
    });
  } catch (err) {
    console.error('[/api/extract] Unhandled error:', err.message);
    return Response.json(
      { ok: false, error: 'Extraction temporarily unavailable', streams: [], subtitles: [] },
      { status: 500, headers: cors.headers }
    );
  }
}
