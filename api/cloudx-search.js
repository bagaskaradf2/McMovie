/**
 * Vercel Serverless Function: /api/cloudx-search
 * Live multi-mirror CloudX search with typo-tolerant query recovery and TMDB enrichment.
 * Surfaces theatrical re-releases / special cuts (e.g. "Avengers: Endgame Encore (2026)")
 * that live on CloudX mirrors even when TMDB merges them under an older theatrical entry.
 */
import {
  getCloudXMirrors,
  parseSearchArticles,
  normalizeTitleForMatch,
  PROVIDER_LABELS,
} from './_cloudxCore.js';
import {
  evaluateCors,
  checkRateLimit,
  sanitizeQueryText,
  safeFetch,
} from './_security.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TMDB_KEYS = [
  '4e44d9029b1270a757cddc766a1bcb63',
  '2dca580c2a14b55200e784d157207b4d',
];

const ADULT_FILTER_REGEX =
  /\[[A-Z]{2,6}-\d{2,5}\]|\b(jav|bokep|semi\s*korea|18\+|dewasa|disetubuhi|telanjang|mesum|uncensored|hentai|erotic|xxx)\b/i;

const EDITION_REGEX = /\b(encore|extended|director'?s?\s*cut|imax|remastered|special\s*edition|uncut)\b/i;

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const SEARCH_CACHE_MAX = 150;
const searchCache = new Map();

function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (la > lb) i += 1;
      else if (lb > la) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
}

function fuzzyTokensMatch(queryTokens, titleTokens) {
  if (queryTokens.length === 0 || titleTokens.length === 0) return false;
  let matched = 0;
  for (const qt of queryTokens) {
    const hit = titleTokens.some((tt) => {
      if (tt.includes(qt) || (qt.length >= 4 && qt.includes(tt) && tt.length >= 4)) return true;
      if (qt.length >= 5 && tt.length >= 5 && editDistanceAtMostOne(qt, tt)) return true;
      return false;
    });
    if (hit) matched += 1;
  }
  return matched >= Math.max(1, queryTokens.length - (queryTokens.length >= 3 ? 1 : 0)) &&
    matched / queryTokens.length >= 0.66;
}

function parseArticleMeta(rawTitle, rawUrl = '') {
  const str = String(rawTitle || '').trim();
  const yearMatch = str.match(/\b(19\d\d|20\d\d)\b/);
  const year = yearMatch ? yearMatch[1] : '';
  const isTv =
    /\/(tv|series|serial|eps)\//i.test(rawUrl) ||
    /\b(season|musim|episode|eps\.?)\s*\d+\b/i.test(str) ||
    /\bs0?\d{1,2}\b/i.test(str);

  let displayTitle = str
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(\s*(19\d\d|20\d\d)(?:\s*[-–—]\s*(19\d\d|20\d\d))?\s*\)/g, ' ')
    .replace(/\b(subs?\s*indo|subtitle\s*indonesia|completed|ongoing|batch|web-dl|bluray|blu-ray|hdrip|hdcam|cam)\b/gi, ' ')
    .replace(/\b(?:eps?|episode)\s*\d+\s*added\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\-–—:\s]+|[\-–—:\s]+$/g, '')
    .trim();

  if (/\s+aka\s+/i.test(displayTitle)) {
    displayTitle = displayTitle.split(/\s+aka\s+/i)[0].trim();
  }

  const baseForTmdb = displayTitle
    .replace(EDITION_REGEX, ' ')
    .replace(/\b(season|musim|s)\s*0*\d+\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\-–—:\s]+|[\-–—:\s]+$/g, '')
    .trim();

  const hasEdition = EDITION_REGEX.test(displayTitle);
  return { displayTitle, baseForTmdb: baseForTmdb || displayTitle, year, isTv, hasEdition };
}

function buildSearchQueries(rawQuery) {
  const clean = rawQuery
    .replace(/[:!?.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').filter(Boolean);
  const queries = [clean];

  const strippedEdition = clean.replace(EDITION_REGEX, ' ').replace(/\s+/g, ' ').trim();
  if (strippedEdition && strippedEdition !== clean) {
    queries.push(strippedEdition);
  }
  if (words.length >= 3) {
    // Drop middle word (handles e.g. "avengers engame encore" -> "avengers encore") and first+last combos
    queries.push(`${words[0]} ${words[words.length - 1]}`);
    queries.push(words[0]);
  } else if (words.length === 2 && words[0].length >= 4) {
    queries.push(words[0]);
  }
  return [...new Set(queries.filter((q) => q.length >= 2))].slice(0, 3);
}

async function lookupTmdbBase(queryText, isTv, keyIdx) {
  if (!queryText) return null;
  const apiKey = TMDB_KEYS[keyIdx % TMDB_KEYS.length];
  const endpoint = `https://api.themoviedb.org/3/search/multi?api_key=${apiKey}&query=${encodeURIComponent(
    queryText
  )}&language=en-US&include_adult=false&page=1`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data = await res.json();
    const list = (data?.results || []).filter(
      (r) => (r.media_type === 'movie' || r.media_type === 'tv') && !r.adult && r.poster_path
    );
    if (list.length === 0) return null;
    const targetNorm = normalizeTitleForMatch(queryText);
    const preferredType = isTv ? 'tv' : 'movie';
    list.sort((a, b) => {
      const aExact = normalizeTitleForMatch(a.title || a.name) === targetNorm ? 1 : 0;
      const bExact = normalizeTitleForMatch(b.title || b.name) === targetNorm ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      const aType = a.media_type === preferredType ? 1 : 0;
      const bType = b.media_type === preferredType ? 1 : 0;
      if (aType !== bType) return bType - aType;
      return (b.popularity || 0) - (a.popularity || 0);
    });
    return list[0];
  } catch {
    return null;
  }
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
    return Response.json({ ok: false, items: [] }, { status: 403, headers: cors.headers });
  }

  const rl = checkRateLimit(request, 'cloudx-search', 45, 60000);
  if (!rl.allowed) {
    return Response.json({ ok: false, items: [] }, { status: 429, headers: cors.headers });
  }

  try {
    const reqUrl = new URL(request.url);
    const q = sanitizeQueryText(reqUrl.searchParams.get('q'), 100);
    if (!q || q.length < 2) {
      return Response.json({ ok: true, items: [] }, { headers: cors.headers });
    }

    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return Response.json(cached.payload, {
        headers: { ...cors.headers, 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' },
      });
    }

    const mirrors = await getCloudXMirrors();
    const activeProviders = ['indomax', 'ngefilm', 'savefilm', 'wgfilm21'].filter((k) => mirrors[k]);
    const searchQueries = buildSearchQueries(q);
    const queryTokens = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    const rawHits = [];
    await Promise.all(
      activeProviders.map(async (provKey) => {
        const base = mirrors[provKey];
        for (const sq of searchQueries) {
          try {
            const url = `${base}/?s=${encodeURIComponent(sq)}&post_type[]=post&post_type[]=tv`;
            const res = await safeFetch(
              url,
              {
                headers: {
                  'User-Agent': USER_AGENT,
                  Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
                },
                signal: AbortSignal.timeout(3200),
              },
              3
            );
            if (!res.ok) continue;
            const html = await res.text();
            const articles = parseSearchArticles(html, res.url || base);
            let matchedOnQuery = 0;
            for (const art of articles) {
              if (!art.title || ADULT_FILTER_REGEX.test(art.title)) continue;
              if (/\b(?:episode|eps)\s*\d+\b/i.test(art.title) && !/\badded\b/i.test(art.title)) {
                continue;
              }
              const titleTokens = art.title
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter(Boolean);
              if (!fuzzyTokensMatch(queryTokens, titleTokens)) continue;
              rawHits.push({ ...art, provider: provKey });
              matchedOnQuery += 1;
            }
            if (matchedOnQuery > 0) break;
          } catch {
            // Skip unreachable mirror
          }
        }
      })
    );

    const deduped = [];
    const seenKeys = new Set();
    for (const hit of rawHits) {
      const meta = parseArticleMeta(hit.title, hit.url);
      if (!meta.displayTitle) continue;
      const normKey = `${meta.isTv ? 'tv' : 'mv'}_${meta.displayTitle.toLowerCase().replace(/[^a-z0-9]/g, '')}_${meta.year}`;
      if (seenKeys.has(normKey)) continue;
      seenKeys.add(normKey);
      deduped.push({ ...hit, ...meta });
    }

    const enriched = await Promise.all(
      deduped.slice(0, 10).map(async (entry, idx) => {
        const tmdb = await lookupTmdbBase(entry.baseForTmdb, entry.isTv, idx);
        const mediaType = entry.isTv ? 'tv' : 'movie';
        const entryYearNum = entry.year ? parseInt(entry.year, 10) : null;
        const tmdbRel = tmdb ? tmdb.release_date || tmdb.first_air_date || '' : '';
        const tmdbYearNum = tmdbRel ? parseInt(tmdbRel.slice(0, 4), 10) : null;
        const isCustomEdition = Boolean(
          entry.hasEdition || (entryYearNum && tmdbYearNum && Math.abs(entryYearNum - tmdbYearNum) >= 2)
        );

        const slug = entry.displayTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48);

        if (tmdb && !isCustomEdition) {
          return {
            id: tmdb.id,
            tmdbId: tmdb.id,
            media_type: tmdb.media_type || mediaType,
            title: tmdb.title || tmdb.name || entry.displayTitle,
            original_title: tmdb.original_title || tmdb.original_name || entry.displayTitle,
            poster_path: tmdb.poster_path || entry.poster || '',
            backdrop_path: tmdb.backdrop_path || tmdb.poster_path || entry.poster || '',
            vote_average: tmdb.vote_average ? Number(tmdb.vote_average.toFixed(1)) : 8.0,
            release_date: tmdb.release_date || (entry.year ? `${entry.year}-01-01` : ''),
            first_air_date: tmdb.first_air_date || '',
            year: entry.year || (tmdbRel ? tmdbRel.slice(0, 4) : ''),
            overview: tmdb.overview || '',
            provider: entry.provider,
            badge: PROVIDER_LABELS[entry.provider] || 'Sub Indo',
            isDubIndo: false,
          };
        }

        const customId = `cx_${entry.provider}_${entry.year || '2026'}_${slug}`;
        const safePoster =
          tmdb?.poster_path ||
          (entry.poster && !/gowatchs/i.test(entry.poster) ? entry.poster : '');
        return {
          id: customId,
          tmdbId: isCustomEdition ? null : tmdb?.id || null,
          baseTmdbId: tmdb?.id || null,
          isCustomEdition: true,
          media_type: mediaType,
          title: entry.displayTitle,
          original_title: entry.displayTitle,
          poster_path: safePoster,
          backdrop_path: tmdb?.backdrop_path || safePoster,
          vote_average: tmdb?.vote_average ? Number(tmdb.vote_average.toFixed(1)) : 8.4,
          release_date: entry.year ? `${entry.year}-09-23` : tmdbRel,
          year: entry.year || (tmdbRel ? tmdbRel.slice(0, 4) : ''),
          overview:
            tmdb?.overview
              ? `${entry.displayTitle}${entry.year ? ` (${entry.year})` : ''} — ${tmdb.overview}`
              : `${entry.displayTitle}${entry.year ? ` (${entry.year})` : ''} tersedia dengan kualitas HD Sub Indo.`,
          provider: entry.provider,
          badge: PROVIDER_LABELS[entry.provider] || 'Sub Indo',
          isDubIndo: false,
        };
      })
    );

    const validItems = enriched.filter((i) => i && i.poster_path);
    const payload = { ok: true, items: validItems };
    if (searchCache.size >= SEARCH_CACHE_MAX) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }
    searchCache.set(cacheKey, { payload, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });

    return Response.json(payload, {
      headers: {
        ...cors.headers,
        'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    console.error('[/api/cloudx-search] Error:', err.message);
    return Response.json({ ok: false, items: [] }, { status: 500, headers: cors.headers });
  }
}
