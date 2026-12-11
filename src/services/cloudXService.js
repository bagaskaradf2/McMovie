/**
 * CloudX Multi-Provider Service for McMovies
 * Integrates Indonesian & International streaming providers adapted from CloudX-V2:
 * - MovieBox Pro (Verified 4K Direct Streams & Full Movies)
 * - Idlix (Subtitle Indonesia Box Office & Series)
 * - KlikXXI (Bioskop Indonesia XXI & Hollywood)
 * - LayarKaca / LK21 (Film Bioskop Indonesia & Terpopuler)
 * - Ngefilm (Film Indonesia, Sinetron & Series Asia)
 * - PusatFilm / Savefilm (Pusat Film 21 & Series)
 * - Sflix Global (International Movies & Series)
 * - Dubbing Indonesia (Film Layar Lebar Suara Bahasa Indonesia)
 */

import { MovieBoxService } from './movieBoxService';
import { DubIndoService } from './dubIndoService';
import { TmdbService } from './tmdbService';

export const CLOUDX_PROVIDERS = [
  {
    id: 'all',
    name: 'Semua Provider',
    tag: 'Semua Provider',
    icon: 'Sparkles',
    badge: 'Semua',
    color: 'from-cyan-500 to-blue-600',
    border: 'border-cyan-500/30 text-cyan-300 bg-cyan-500/10'
  },
  {
    id: 'moviebox',
    name: 'MovieBox',
    tag: 'MovieBox',
    icon: 'Zap',
    badge: 'MovieBox',
    description: 'Direct 4K Streams, Box Office & Netflix Original Series',
    color: 'from-amber-500 to-yellow-600',
    border: 'border-amber-500/30 text-amber-300 bg-amber-500/10'
  },
  {
    id: 'idlix',
    name: 'Idlix',
    tag: 'Idlix',
    icon: 'Film',
    badge: 'Idlix',
    description: 'Film Bioskop & Serial Subtitle Indonesia Terlengkap',
    color: 'from-emerald-500 to-teal-600',
    border: 'border-emerald-500/30 text-emerald-300 bg-emerald-500/10'
  },
  {
    id: 'klikxxi',
    name: 'KlikXXI',
    tag: 'KlikXXI',
    icon: 'Clapperboard',
    badge: 'KlikXXI',
    description: 'Streaming Film Bioskop & Series Indonesia XXI',
    color: 'from-rose-500 to-pink-600',
    border: 'border-rose-500/30 text-rose-300 bg-rose-500/10'
  },
  {
    id: 'layarkaca',
    name: 'LayarKaca (LK21)',
    tag: 'LK21',
    icon: 'Tv',
    badge: 'LK21',
    description: 'LayarKaca21 Film Bioskop Indonesia & Hollywood',
    color: 'from-blue-500 to-cyan-600',
    border: 'border-blue-500/30 text-blue-300 bg-blue-500/10'
  },
  {
    id: 'ngefilm',
    name: 'Ngefilm',
    tag: 'Ngefilm',
    icon: 'Video',
    badge: 'Ngefilm',
    description: 'Koleksi Film Indonesia, Horror, dan Series Asia',
    color: 'from-indigo-500 to-purple-600',
    border: 'border-indigo-500/30 text-indigo-300 bg-indigo-500/10'
  },
  {
    id: 'pusatfilm',
    name: 'PusatFilm / Savefilm',
    tag: 'PusatFilm',
    icon: 'Disc',
    badge: 'PusatFilm',
    description: 'Pusat Film Bioskop 21 & Drama Terupdate',
    color: 'from-violet-500 to-fuchsia-600',
    border: 'border-violet-500/30 text-violet-300 bg-violet-500/10'
  },
  {
    id: 'sflix',
    name: 'Sflix Global',
    tag: 'Sflix',
    icon: 'Globe',
    badge: 'Sflix',
    description: 'Streaming Mancanegara Full HD & 4K',
    color: 'from-sky-500 to-blue-600',
    border: 'border-sky-500/30 text-sky-300 bg-sky-500/10'
  },
  {
    id: 'dubindo',
    name: 'Dub Indo',
    tag: 'Dub Indo',
    icon: 'Mic',
    badge: 'Dub Indo',
    description: 'Film Layar Lebar Suara Bahasa Indonesia Resmi',
    color: 'from-emerald-600 to-green-700',
    border: 'border-emerald-500/30 text-emerald-300 bg-emerald-500/10'
  }
];

let cachedCloudXCatalog = null;
const liveCloudXItemCache = new Map();

export const CURATED_SPECIAL_EDITIONS = [
  {
    id: 'cx_indomax_2026_avengers-endgame-encore',
    tmdbId: null,
    baseTmdbId: 299534,
    isCustomEdition: true,
    isMcu: true,
    isLatestUpload: true,
    media_type: 'movie',
    title: 'Avengers: Endgame Encore',
    original_title: 'Avengers: Endgame Encore',
    poster_path: '/jtDv3lCnST0fZRvdYFwR5CVwK2x.jpg',
    backdrop_path: '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg',
    vote_average: 8.4,
    release_date: '2026-09-23',
    year: '2026',
    runtime: 185,
    overview:
      'Avengers: Endgame Encore (2026) — Edisi rilis ulang bioskop September 2026 berdurasi 185 menit dengan tambahan adegan eksklusif menuju Avengers: Doomsday.',
    provider: 'indomax',
    badge: 'Encore 2026',
    isDubIndo: false,
  },
];

for (const ed of CURATED_SPECIAL_EDITIONS) {
  liveCloudXItemCache.set(ed.id, ed);
}

function editDistanceLeq1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

export function matchesFuzzyQuery(text, query) {
  const hay = String(text || '').toLowerCase();
  const q = String(query || '').toLowerCase().trim();
  if (!q) return false;
  if (hay.includes(q)) return true;
  const qTokens = q.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tTokens = hay.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (qTokens.length === 0 || tTokens.length === 0) return false;
  let hits = 0;
  for (const qt of qTokens) {
    const matched = tTokens.some(
      (tt) => tt.includes(qt) || (qt.length >= 5 && tt.length >= 5 && editDistanceLeq1(qt, tt))
    );
    if (matched) hits += 1;
  }
  return (
    hits >= Math.max(1, qTokens.length - (qTokens.length >= 3 ? 1 : 0)) &&
    hits / qTokens.length >= 0.66
  );
}

export const CloudXService = {
  /**
   * Loads the pre-compiled, 100% verified CloudX provider catalog.
   */
  async getCatalog() {
    if (cachedCloudXCatalog) return cachedCloudXCatalog;
    try {
      const res = await fetch('/data/cloudx_catalog.json');
      if (res.ok) {
        cachedCloudXCatalog = await res.json();
        return cachedCloudXCatalog;
      }
    } catch (err) {
      console.warn('Failed to load /data/cloudx_catalog.json:', err);
    }
    return [];
  },

  /**
   * Retrieves items belonging to a specific provider.
   */
  async getByProvider(providerId) {
    if (providerId === 'moviebox') {
      const catalog = await MovieBoxService.getFullCatalog();
      if (!catalog) return [];
      const combined = [
        ...(catalog.indo_netflix || []),
        ...(catalog.trending_movies || []),
        ...(catalog.sinetron_series || [])
      ];
      return combined.map(i => ({ ...i, provider: 'moviebox', badge: 'MovieBox' }));
    }

    if (providerId === 'dubindo') {
      const dubMovies = await DubIndoService.getTopMovies(60);
      return dubMovies.map(i => ({ ...i, provider: 'dubindo', badge: 'Dub Indo' }));
    }

    const all = await this.getCatalog();
    if (providerId === 'all') return all;
    return all.filter(i => i.provider === providerId);
  },

  /**
   * Searches across CloudX providers with optional provider filter.
   */
  async search(query, providerId = 'all') {
    const q = (query || '').toLowerCase().trim();
    if (!q) return [];

    // 1. If searching specifically for MovieBox
    if (providerId === 'moviebox') {
      const mbRes = await MovieBoxService.search(q);
      return (mbRes || []).map(i => ({
        ...i,
        provider: 'moviebox',
        badge: 'MovieBox'
      }));
    }

    // 2. If searching specifically for Dub Indo
    if (providerId === 'dubindo') {
      const dubRes = await DubIndoService.searchDubIndo(q);
      return (dubRes || []).map(i => ({
        ...i,
        isDubIndo: true,
        audioType: 'dub_indo',
        provider: 'dubindo',
        badge: 'Dub Indo'
      }));
    }

    // 3. Search in CloudX Catalog (with fuzzy typo-tolerant token match + curated special editions)
    const cloudxItems = [...CURATED_SPECIAL_EDITIONS, ...(await this.getCatalog())];
    let matchingCloudX = cloudxItems.filter(item => {
      const title = `${item.title || ''} ${item.original_title || ''}`;
      const overview = (item.overview || '').toLowerCase();
      const matchesText = matchesFuzzyQuery(title, q) || overview.includes(q);
      if (providerId !== 'all') {
        return matchesText && item.provider === providerId;
      }
      return matchesText;
    });

    // Live CloudX mirror search (discovers 2026 theatrical re-releases / special cuts like Endgame Encore)
    const fetchLiveCloudX = async () => {
      try {
        const r = await fetch(`/api/cloudx-search?q=${encodeURIComponent(query.trim())}`);
        if (!r.ok) return [];
        const j = await r.json();
        const items = Array.isArray(j?.items) ? j.items : [];
        for (const it of items) {
          if (it?.id) liveCloudXItemCache.set(String(it.id), it);
        }
        return providerId === 'all' ? items : items.filter((i) => i.provider === providerId);
      } catch {
        return [];
      }
    };

    // If a specific provider was requested, combine catalog + live matches
    if (providerId !== 'all') {
      const liveProv = await fetchLiveCloudX();
      return [...liveProv, ...matchingCloudX];
    }

    // 4. If providerId is 'all', aggregate Live CloudX, MovieBox, Dub Indo, and TMDB
    const [liveCxRes, mbRes, dubRes, tmdbRes] = await Promise.all([
      fetchLiveCloudX(),
      MovieBoxService.search(q).catch(() => []),
      DubIndoService.searchDubIndo(q).catch(() => []),
      TmdbService.searchMulti(q).catch(() => [])
    ]);

    const taggedMb = (mbRes || []).map(i => ({ ...i, isDubIndo: Boolean(i.isDubIndo), provider: 'moviebox', badge: 'MovieBox' }));
    const taggedDub = (dubRes || []).map(i => ({ ...i, isDubIndo: true, audioType: 'dub_indo', provider: 'dubindo', badge: 'Dub Indo' }));
    const taggedTmdb = (tmdbRes || []).map(i => ({ ...i, isDubIndo: false, provider: 'sflix', badge: 'Sub Indo' }));
    const taggedCloudX = [...liveCxRes, ...matchingCloudX].map(i => ({ ...i, isDubIndo: Boolean(i.isDubIndo) }));

    // Keep Dub Indo and Non-Dub (Sub Indo / Original) strictly separate during deduplication
    const combined = [
      ...taggedDub.slice(0, 16),
      ...taggedCloudX,
      ...taggedMb.slice(0, 10),
      ...taggedTmdb
    ];

    const seen = new Set();
    const finalResults = [];

    for (const item of combined) {
      if (!item) continue;
      const normKey = (item.title || item.name || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
      const yearPart = item.isCustomEdition ? `_${item.year || (item.release_date || '').slice(0, 4)}` : '';
      const bucket = item.isDubIndo ? 'dub' : 'sub';
      const dedupeKey = `${bucket}_${normKey}${yearPart}`;
      if (normKey && !seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        finalResults.push(item);
      }
    }

    return finalResults;
  },

  /**
   * Find item detail by ID from CloudX catalog
   */
  async getDetail(id) {
    const raw = String(id || '');
    if (liveCloudXItemCache.has(raw)) {
      return liveCloudXItemCache.get(raw);
    }
    const all = [...CURATED_SPECIAL_EDITIONS, ...(await this.getCatalog())];
    const stripped = raw.replace(/^cx_[a-z0-9]+_/i, '');
    const found = all.find(
      (i) =>
        String(i.id) === raw ||
        String(i.tmdbId) === raw ||
        (i.tmdbId && String(i.tmdbId) === stripped)
    );
    if (found) return found;

    // Reconstruct direct deep-linked live CloudX item: cx_<provider>_<year>_<slug>
    const customMatch = raw.match(/^cx_([a-z0-9]+)_(\d{4})_([a-z0-9-]+)$/i);
    if (customMatch) {
      const [, prov, yr, slug] = customMatch;
      const curatedBySlug = CURATED_SPECIAL_EDITIONS.find((ed) => ed.id.endsWith(`_${slug}`));
      if (curatedBySlug) {
        return { ...curatedBySlug, id: raw, provider: prov };
      }
      const reconstructedTitle = slug
        .split('-')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      return {
        id: raw,
        tmdbId: null,
        isCustomEdition: true,
        media_type: 'movie',
        title: reconstructedTitle,
        original_title: reconstructedTitle,
        year: yr,
        release_date: `${yr}-01-01`,
        provider: prov,
        badge: 'Sub Indo',
        isDubIndo: false,
      };
    }
    return null;
  }
};
