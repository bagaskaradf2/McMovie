/**
 * Vercel Serverless Function: /api/extract
 * Extracts direct .m3u8 / .mp4 streams and .vtt/.srt subtitles across CloudX providers.
 * Enforces Origin-restricted CORS, per-IP rate limiting, strict query sanitization,
 * and signs every generated /api/hls-proxy URL with HMAC-SHA256.
 */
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

function streamScore(s) {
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
    const indo = valid.filter((e) => /indo/i.test(e.label)).slice(0, 2);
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

function buildBackupServers(tmdbId, type, season, episode) {
  if (!tmdbId) return [];
  const qs = 'primaryColor=ffffff&secondaryColor=141418&iconColor=ffffff&title=false&poster=true&autoplay=true&nextbutton=false';
  const vidoraUrl =
    type === 'tv'
      ? `https://vidora.ac/tv/${tmdbId}/${season}/${episode}?${qs}`
      : `https://vidora.ac/movie/${tmdbId}?${qs}`;
  const atlanticUrl =
    type === 'tv'
      ? `https://atlantic.bz/tv/${tmdbId}`
      : `https://atlantic.bz/movie/${tmdbId}`;
  return [
    {
      id: 'vidora_4k',
      label: 'Vidora 4K (Backup)',
      provider: 'vidora',
      type: 'embed',
      url: vidoraUrl,
    },
    {
      id: 'atlantic_web',
      label: 'Atlantic Mirror',
      provider: 'atlantic',
      type: 'external',
      url: atlanticUrl,
    },
  ];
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
    const wave2 = orderedKeys.slice(6, 12);
    const params = { title, originalTitle, year, type, season, episode, tmdbId };

    const [providerResults, graniteSubs] = await Promise.all([
      raceProvidersWithGrace(wave1, mirrors, params, 2200, 7500),
      fetchGraniteSubtitles(tmdbId, type, season, episode),
    ]);

    const providersChecked = [...wave1];
    let allProviderResults = [...providerResults];
    const hasWave1Streams = providerResults.some((r) => Array.isArray(r?.streams) && r.streams.length > 0);
    if (!hasWave1Streams && wave2.length > 0) {
      providersChecked.push(...wave2);
      const wave2Results = await raceProvidersWithGrace(wave2, mirrors, params, 1800, 6500);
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

    for (const gsub of graniteSubs) {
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

      streams.push({
        id: `${s.provider}_${s.host}_${streams.length}`,
        label: `${pLabel} HD ${num}`,
        url: s.url,
        proxyUrl: signProxyUrl(s.url, s.referer || '', s.embedUrl || ''),
        embedUrl: s.embedUrl || '',
        preferProxy: /tnmr\.org|\/stream\//i.test(s.url),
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

    const backupServers = buildBackupServers(tmdbId, type, season, episode);
    const payload = {
      ok: streams.length > 0 || backupServers.length > 0,
      matchedTitle: matchedTitle || title || originalTitle,
      streams,
      subtitles,
      backupServers,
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
