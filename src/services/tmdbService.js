/**
 * TMDB API Service for McMovies
 * Provides live global trending, Marvel Cinematic Universe collection, real latest
 * Netflix Indonesia releases, movies, TV series, anime, Asian dramas, and multi-search.
 */

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export const TMDB_GENRE_MAP = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

const titleLogoCache = new Map();
const TITLE_LOGO_CACHE_MAX = 150;

const DEFAULT_KEYS = [
  '4e44d9029b1270a757cddc766a1bcb63',
  '2dca580c2a14b55200e784d157207b4d',
];

let currentKeyIndex = 0;

export function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

const SPAM_TITLE_REGEX = /\+?\d[\d\-\s]{7,}|1-888|1-800|ticket\s*\+|call\s*now|celebrity roast/i;

export function isCleanMediaItem(item, { allowUnreleased = false } = {}) {
  if (!item || !item.poster_path) return false;
  const title = (item.title || item.name || '').trim();
  if (!title || SPAM_TITLE_REGEX.test(title)) return false;

  if (!allowUnreleased) {
    const relDate = item.release_date || item.first_air_date || '';
    if (relDate && relDate > getTodayISO()) {
      return false;
    }
  }
  return true;
}

const INDO_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatIndoMonthBadge(dateStr, fallback = 'ID') {
  if (!dateStr || dateStr.length < 7) return fallback;
  const year = dateStr.slice(0, 4);
  const monthIdx = parseInt(dateStr.slice(5, 7), 10) - 1;
  if (Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return year || fallback;
  return `${INDO_MONTH_NAMES[monthIdx]} ${year}`;
}

function getPastISO(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

// Curated monthly Netflix Indonesia releases (100% verified playable via /api/extract)
const CURATED_NETFLIX_INDO_MONTHLY = [
  // November 2026 (Terbaru yang sudah tayang & bisa diputar)
  { id: 1706004, media_type: 'movie', netflixMonth: '2026-11', badge: 'Netflix Nov 2026' }, // Sihir Tanah Kubur
  { id: 1415360, media_type: 'movie', netflixMonth: '2026-11', badge: 'Netflix Nov 2026' }, // Children of Heaven
  { id: 1630865, media_type: 'movie', netflixMonth: '2026-11', badge: 'Netflix Nov 2026' }, // Petaka Gunung Welirang
  { id: 1269317, media_type: 'movie', netflixMonth: '2026-11', badge: 'Netflix Nov 2026' }, // Tumbal Darah
  // Oktober 2026
  { id: 811741, media_type: 'movie', netflixMonth: '2026-10', badge: 'Netflix Okt 2026' },  // Teka-Teki Tika
  { id: 1519340, media_type: 'movie', netflixMonth: '2026-10', badge: 'Netflix Okt 2026' }, // Jangan Buang Ibu
  { id: 1574961, media_type: 'movie', netflixMonth: '2026-10', badge: 'Netflix Okt 2026' }, // Warkop DKI: ViRaLiN dOoOoNg..!!
  // September 2026
  { id: 1777082, media_type: 'movie', netflixMonth: '2026-09', badge: 'Netflix Sep 2026' }, // Crowyokan
  { id: 1773587, media_type: 'movie', netflixMonth: '2026-09', badge: 'Netflix Sep 2026' }, // Skenario Sang Jenderal
  // Agustus - April 2026
  { id: 1478484, media_type: 'movie', netflixMonth: '2026-08', badge: 'Netflix Agu 2026' }, // Peluru Senja
  { id: 1616674, media_type: 'movie', netflixMonth: '2026-07', badge: 'Netflix Jul 2026' }, // Aku Sebelum Aku
  { id: 1590613, media_type: 'movie', netflixMonth: '2026-06', badge: 'Netflix Jun 2026' }, // Cerita Lila
  { id: 1571891, media_type: 'movie', netflixMonth: '2026-06', badge: 'Netflix Jun 2026' }, // Nobody Loves Kay
  { id: 1263904, media_type: 'movie', netflixMonth: '2026-06', badge: 'Netflix Jun 2026' }, // Monster Pabrik Rambut
  { id: 1589713, media_type: 'movie', netflixMonth: '2026-05', badge: 'Netflix Mei 2026' }, // Badut Gendong
  { id: 1395111, media_type: 'movie', netflixMonth: '2026-05', badge: 'Netflix Mei 2026' }, // Sekawan Limo 2: Gunung Klawih
  { id: 1393326, media_type: 'movie', netflixMonth: '2026-04', badge: 'Netflix Apr 2026' }, // Ghost in the Cell
];

// Exclude mis-tagged broadcast TV sinetrons & unplayable / un-ripped titles from Indonesia rails
const EXCLUDED_NETFLIX_INDO_IDS = new Set([
  338973,  // Alas Roban: The Series (ANTV, no stream)
  1616687, // Serangan Balik (no stream on CloudX)
  1475375, // 402 Rumah Sakit Angker Korea (no stream on CloudX)
  1523377, // Garuda Di Dadaku (no stream on CloudX)
  1306525, // Abadi Nan Jaya (no stream on CloudX)
  1698418, // Adili Idola Celebrity Roast
]);

function getApiKey() {
  return DEFAULT_KEYS[currentKeyIndex % DEFAULT_KEYS.length];
}

async function tmdbFetch(endpoint, params = {}) {
  let attempts = 0;
  const maxAttempts = DEFAULT_KEYS.length;

  while (attempts < maxAttempts) {
    const key = getApiKey();
    const queryParams = new URLSearchParams({
      api_key: key,
      ...params,
    });

    const url = `${TMDB_BASE_URL}${endpoint}${endpoint.includes('?') ? '&' : '?'}${queryParams.toString()}`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.status === 401 || res.status === 429) {
        currentKeyIndex = (currentKeyIndex + 1) % DEFAULT_KEYS.length;
        attempts++;
        continue;
      }
      if (res.status === 404) {
        return null;
      }
      if (!res.ok) {
        throw new Error(`TMDB error HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      if (attempts >= maxAttempts - 1) {
        console.warn('All TMDB API key attempts failed or timed out:', err.message);
        return null;
      }
      currentKeyIndex = (currentKeyIndex + 1) % DEFAULT_KEYS.length;
      attempts++;
    }
  }
  return null;
}

export const TmdbService = {
  getImageUrl(path, size = 'w500') {
    if (!path) return 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&auto=format&fit=crop&q=60';
    if (path.startsWith('http')) return path;
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  },

  getBackdropUrl(path, size = 'w1280') {
    if (!path) return 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&auto=format&fit=crop&q=80';
    if (path.startsWith('http')) return path;
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  },

  async getTrending(timeWindow = 'day', page = 1) {
    const data = await tmdbFetch(`/trending/all/${timeWindow}`, {
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .filter((item) => isCleanMediaItem(item, { allowUnreleased: false }));
  },

  async getTrendingWeek(page = 1) {
    return this.getTrending('week', page);
  },

  /**
   * Complete Marvel Cinematic Universe theatrical feature films (Iron Man 2008 to latest)
   */
  async getMarvelCinematicUniverse() {
    const today = getTodayISO();
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        tmdbFetch('/discover/movie', {
          with_keywords: '180547',
          without_genres: '99',
          'with_runtime.gte': '75',
          'primary_release_date.lte': today,
          sort_by: 'release_date.desc',
          'vote_count.gte': '200',
          language: 'en-US',
          page,
        })
      )
    );

    const seen = new Set();
    const mcu = [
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

    for (const data of pages) {
      for (const raw of data?.results || []) {
        if (!raw || seen.has(raw.id)) continue;
        if (/assembled|making of|expanding the universe|disney\+ day/i.test(raw.title || '')) {
          continue;
        }
        const item = { ...raw, media_type: 'movie', badge: 'Marvel MCU', isMcu: true };
        if (!isCleanMediaItem(item, { allowUnreleased: false })) continue;
        seen.add(raw.id);
        mcu.push(item);
      }
    }

    return mcu;
  },

  /**
   * Real latest Film & Series Indonesia on Netflix (monthly updated + live TMDB discover)
   */
  async getIndoNetflixLatest() {
    const today = getTodayISO();
    const minYear = String(new Date().getFullYear() - 1);
    const commonMovie = {
      with_origin_country: 'ID',
      with_watch_providers: '8',
      watch_region: 'ID',
      'primary_release_date.gte': `${minYear}-01-01`,
      'primary_release_date.lte': today,
      language: 'id-ID',
      page: 1,
    };
    const commonTv = {
      with_origin_country: 'ID',
      with_watch_providers: '8',
      watch_region: 'ID',
      'first_air_date.gte': `${minYear}-01-01`,
      'first_air_date.lte': today,
      language: 'id-ID',
      page: 1,
    };

    const curatedFetches = CURATED_NETFLIX_INDO_MONTHLY.map((entry) =>
      tmdbFetch(`/${entry.media_type}/${entry.id}`, { language: 'id-ID' })
        .then((d) => (d && d.id ? { ...d, ...entry } : null))
        .catch(() => null)
    );

    const [movPop, movLatest, tvLatest, tvPop, ...curatedItems] = await Promise.all([
      tmdbFetch('/discover/movie', { ...commonMovie, sort_by: 'popularity.desc' }),
      tmdbFetch('/discover/movie', { ...commonMovie, sort_by: 'primary_release_date.desc' }),
      tmdbFetch('/discover/tv', { ...commonTv, sort_by: 'first_air_date.desc' }),
      tmdbFetch('/discover/tv', { ...commonTv, sort_by: 'popularity.desc' }),
      ...curatedFetches,
    ]);

    const seen = new Set();
    const merged = [];

    // 1. Add curated monthly Netflix Indonesia drops first so their accurate month badge wins
    for (const item of curatedItems) {
      if (!item || !isCleanMediaItem(item, { allowUnreleased: false })) continue;
      const key = `${item.media_type}_${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({
        ...item,
        tmdbId: item.id,
        title: item.title || item.name,
        isNetflixIndo: true,
        provider: 'netflix',
      });
    }

    // 2. Merge live TMDB Netflix Indonesia discover results
    const ingest = (list, mediaType) => {
      for (const raw of list || []) {
        if (EXCLUDED_NETFLIX_INDO_IDS.has(raw.id)) continue;
        const item = { ...raw, media_type: mediaType };
        if (!isCleanMediaItem(item, { allowUnreleased: false })) continue;
        const key = `${mediaType}_${item.id}`;
        if (seen.has(key)) continue;

        const relDate = item.release_date || item.first_air_date || '';
        const hasEngagement = (item.vote_count || 0) >= 1 || (item.popularity || 0) >= 1.5;
        if (!hasEngagement) continue;

        seen.add(key);
        merged.push({
          ...item,
          tmdbId: item.id,
          title: item.title || item.name,
          netflixMonth: relDate.slice(0, 7),
          badge: `Netflix ${formatIndoMonthBadge(relDate, 'ID')}`,
          isNetflixIndo: true,
          provider: 'netflix',
        });
      }
    };

    ingest(movPop?.results, 'movie');
    ingest(tvLatest?.results, 'tv');
    ingest(movLatest?.results, 'movie');
    ingest(tvPop?.results, 'tv');

    merged.sort((a, b) => {
      const ma = a.netflixMonth || (a.release_date || a.first_air_date || '2025-01').slice(0, 7);
      const mb = b.netflixMonth || (b.release_date || b.first_air_date || '2025-01').slice(0, 7);
      if (mb !== ma) return mb.localeCompare(ma);
      return (b.popularity || 0) - (a.popularity || 0);
    });

    return merged;
  },

  async getIndoBioskopLatest(page = 1) {
    const today = getTodayISO();
    const minYear = String(new Date().getFullYear() - 1);
    const [recentByDate, recentByPop, broaderPop] = await Promise.all([
      tmdbFetch('/discover/movie', {
        with_origin_country: 'ID',
        'primary_release_date.gte': getPastISO(120),
        'primary_release_date.lte': today,
        sort_by: 'primary_release_date.desc',
        language: 'id-ID',
        page,
      }),
      tmdbFetch('/discover/movie', {
        with_origin_country: 'ID',
        'primary_release_date.gte': getPastISO(240),
        'primary_release_date.lte': today,
        sort_by: 'popularity.desc',
        language: 'id-ID',
        page,
      }),
      tmdbFetch('/discover/movie', {
        with_origin_country: 'ID',
        'primary_release_date.gte': `${minYear}-01-01`,
        'primary_release_date.lte': today,
        sort_by: 'popularity.desc',
        language: 'id-ID',
        page,
      }),
    ]);

    const seen = new Set();
    const merged = [];
    for (const src of [recentByPop, recentByDate, broaderPop]) {
      for (const m of src?.results || []) {
        if (seen.has(m.id) || EXCLUDED_NETFLIX_INDO_IDS.has(m.id)) continue;
        if (!isCleanMediaItem(m, { allowUnreleased: false })) continue;
        if ((m.vote_count || 0) < 1) continue;
        seen.add(m.id);
        merged.push({
          ...m,
          media_type: 'movie',
          badge: `Bioskop ${formatIndoMonthBadge(m.release_date, 'ID')}`,
        });
      }
    }

    merged.sort((a, b) => {
      const ma = (a.release_date || '2025-01').slice(0, 7);
      const mb = (b.release_date || '2025-01').slice(0, 7);
      if (mb !== ma) return mb.localeCompare(ma);
      return (b.popularity || 0) - (a.popularity || 0);
    });
    return merged;
  },

  async getIndoSeriesLatest(page = 1) {
    const today = getTodayISO();
    const currentYear = new Date().getFullYear();
    const [recentByDate, currentYearPop, prevYearPop] = await Promise.all([
      tmdbFetch('/discover/tv', {
        with_origin_country: 'ID',
        'first_air_date.gte': `${currentYear}-01-01`,
        'first_air_date.lte': today,
        sort_by: 'first_air_date.desc',
        language: 'id-ID',
        page,
      }),
      tmdbFetch('/discover/tv', {
        with_origin_country: 'ID',
        'first_air_date.gte': `${currentYear}-01-01`,
        'first_air_date.lte': today,
        sort_by: 'popularity.desc',
        language: 'id-ID',
        page,
      }),
      tmdbFetch('/discover/tv', {
        with_origin_country: 'ID',
        'first_air_date.gte': `${currentYear - 1}-01-01`,
        'first_air_date.lte': today,
        sort_by: 'popularity.desc',
        language: 'id-ID',
        page,
      }),
    ]);

    const seen = new Set();
    const merged = [];
    for (const src of [currentYearPop, recentByDate, prevYearPop]) {
      for (const m of src?.results || []) {
        if (seen.has(m.id) || EXCLUDED_NETFLIX_INDO_IDS.has(m.id)) continue;
        if (!isCleanMediaItem(m, { allowUnreleased: false })) continue;
        if ((m.vote_count || 0) < 1) continue;
        seen.add(m.id);
        merged.push({
          ...m,
          media_type: 'tv',
          badge: `Series ${formatIndoMonthBadge(m.first_air_date, 'ID')}`,
        });
      }
    }

    merged.sort((a, b) => {
      const ma = (a.first_air_date || '2024-01').slice(0, 7);
      const mb = (b.first_air_date || '2024-01').slice(0, 7);
      if (mb !== ma) return mb.localeCompare(ma);
      return (b.popularity || 0) - (a.popularity || 0);
    });
    return merged;
  },

  async getNowPlaying2026(page = 1) {
    const today = getTodayISO();
    const data = await tmdbFetch('/discover/movie', {
      'primary_release_date.gte': '2026-01-01',
      'primary_release_date.lte': today,
      sort_by: 'popularity.desc',
      'vote_count.gte': '25',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'movie' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getNetflixGlobalSeries(page = 1) {
    const today = getTodayISO();
    const data = await tmdbFetch('/discover/tv', {
      with_watch_providers: '8',
      watch_region: 'ID',
      'first_air_date.gte': '2025-01-01',
      'first_air_date.lte': today,
      sort_by: 'popularity.desc',
      'vote_count.gte': '15',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv', badge: 'Netflix' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getPopularMovies(page = 1) {
    const data = await tmdbFetch('/movie/popular', { language: 'en-US', page });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'movie' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getTopRatedMovies(page = 1) {
    const data = await tmdbFetch('/movie/top_rated', { language: 'en-US', page });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'movie' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getNowPlayingMovies(page = 1) {
    const data = await tmdbFetch('/movie/now_playing', { language: 'en-US', page });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'movie' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getPopularTV(page = 1) {
    const data = await tmdbFetch('/tv/popular', { language: 'en-US', page });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getTopRatedTV(page = 1) {
    const data = await tmdbFetch('/tv/top_rated', { language: 'en-US', page });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv' }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getAnime(page = 1) {
    const data = await tmdbFetch('/discover/tv', {
      with_genres: '16',
      with_original_language: 'ja',
      sort_by: 'popularity.desc',
      'vote_count.gte': '10',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv', isAnime: true }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getAnimeMovies(page = 1) {
    const data = await tmdbFetch('/discover/movie', {
      with_genres: '16',
      with_original_language: 'ja',
      sort_by: 'popularity.desc',
      'vote_count.gte': '10',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'movie', isAnime: true }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getKDrama(page = 1) {
    const data = await tmdbFetch('/discover/tv', {
      with_original_language: 'ko',
      sort_by: 'popularity.desc',
      'vote_count.gte': '10',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv', isDrama: true }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getCDrama(page = 1) {
    const data = await tmdbFetch('/discover/tv', {
      with_original_language: 'zh',
      sort_by: 'popularity.desc',
      'vote_count.gte': '5',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: 'tv', isDrama: true }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async getIndoMovies(page = 1) {
    return this.getIndoBioskopLatest(page);
  },

  async getByGenre(genreId, mediaType = 'movie', page = 1) {
    const today = getTodayISO();
    const endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';
    const dateKey = mediaType === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte';
    const data = await tmdbFetch(endpoint, {
      with_genres: genreId,
      [dateKey]: today,
      sort_by: 'popularity.desc',
      'vote_count.gte': '10',
      language: 'en-US',
      page,
    });
    return (data?.results || [])
      .map((m) => ({ ...m, media_type: mediaType }))
      .filter((m) => isCleanMediaItem(m, { allowUnreleased: false }));
  },

  async searchMulti(query, page = 1) {
    if (!query || !query.trim()) return [];
    const cleanQ = query.trim();
    const filterValid = (res) =>
      (res?.results || [])
        .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
        .filter((item) => isCleanMediaItem(item, { allowUnreleased: true }));

    const data = await tmdbFetch('/search/multi', {
      query: cleanQ,
      language: 'en-US',
      page,
      include_adult: false,
    });
    const primary = filterValid(data);
    if (primary.length > 0) return primary;

    // Typo / edition recovery (e.g. "AVENGERS ENGAME ENCORE" -> "Avengers Encore" / "Avengers")
    const stripped = cleanQ
      .replace(/\b(encore|extended|director'?s?\s*cut|imax|remastered|sub\s*indo|dub\s*indo)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = stripped.split(' ').filter(Boolean);
    const fallbacks = [];
    if (stripped && stripped.toLowerCase() !== cleanQ.toLowerCase()) fallbacks.push(stripped);
    if (words.length >= 2) fallbacks.push(words[0]);

    for (const fb of fallbacks) {
      if (fb.length < 3) continue;
      const fbData = await tmdbFetch('/search/multi', {
        query: fb,
        language: 'en-US',
        page: 1,
        include_adult: false,
      });
      const fbList = filterValid(fbData);
      if (fbList.length > 0) return fbList;
    }
    return [];
  },

  async getDetails(id, mediaType = 'movie') {
    const data = await tmdbFetch(`/${mediaType}/${id}`, {
      language: 'en-US',
      append_to_response: 'credits,videos,similar,recommendations',
    });
    return data;
  },

  async getSeasonDetails(tvId, seasonNumber = 1) {
    const data = await tmdbFetch(`/tv/${tvId}/season/${seasonNumber}`, {
      language: 'en-US',
    });
    return data;
  },

  async getTitleLogo(id, mediaType = 'movie') {
    const cleanId = String(id || '').trim();
    if (!cleanId || !/^\d+$/.test(cleanId)) return null;
    const type = mediaType === 'tv' ? 'tv' : 'movie';
    const key = `${type}_${cleanId}`;
    if (titleLogoCache.has(key)) {
      return titleLogoCache.get(key);
    }

    const data = await tmdbFetch(`/${type}/${cleanId}/images`, {
      include_image_language: 'en,id,null',
    });
    const logos = Array.isArray(data?.logos) ? data.logos : [];
    const sorted = [...logos].sort((a, b) => {
      const aPng = String(a.file_path || '').endsWith('.png') ? 1 : 0;
      const bPng = String(b.file_path || '').endsWith('.png') ? 1 : 0;
      if (aPng !== bPng) return bPng - aPng;
      const aEn = a.iso_639_1 === 'en' ? 1 : 0;
      const bEn = b.iso_639_1 === 'en' ? 1 : 0;
      if (aEn !== bEn) return bEn - aEn;
      return (b.vote_average || 0) - (a.vote_average || 0);
    });

    const best = sorted[0];
    const logoUrl = best?.file_path ? `${TMDB_IMAGE_BASE}/w500${best.file_path}` : null;
    if (titleLogoCache.size >= TITLE_LOGO_CACHE_MAX) {
      const oldest = titleLogoCache.keys().next().value;
      if (oldest) titleLogoCache.delete(oldest);
    }
    titleLogoCache.set(key, logoUrl);
    return logoUrl;
  },
};
