import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Play,
  Star,
  Bookmark,
  BookmarkCheck,
  Share2,
  Calendar,
  Clock,
  Tv,
  Film,
  Sparkles,
  ChevronLeft,
  Video,
  Check,
  Plus,
  X
} from 'lucide-react';

import { TmdbService } from '../services/tmdbService';
import { DubIndoService } from '../services/dubIndoService';
import { MovieBoxService } from '../services/movieBoxService';
import { CloudXService } from '../services/cloudXService';
import { StorageService } from '../services/storageService';
import MovieCard from '../components/MovieCard';

export default function DetailPage({ type: propType }) {
  const { id: paramId, type: paramType } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const preloadedItem = location.state?.item;

  const type = propType || paramType || 'movie';
  const id = paramId;

  const [item, setItem] = useState(preloadedItem || null);
  const [details, setDetails] = useState(preloadedItem || null);
  const [loading, setLoading] = useState(!preloadedItem);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [seasonData, setSeasonData] = useState(null);
  const [loadingSeason, setLoadingSeason] = useState(false);
  const [isWatchlisted, setIsWatchlisted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!preloadedItem) {
      setLoading(true);
    }
    setShowTrailer(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    async function loadDetailPage() {
      // 1. FAST PATH: MovieBox & Local Scraped Catalog lookup (skip for pure numeric TMDB IDs)
      if (!/^\d+$/.test(String(id))) {
        try {
          const localItem = await MovieBoxService.getDetail(id);
          if (localItem && isMounted) {
            const fullItem = { ...localItem, media_type: localItem.media_type || (type === 'tv' ? 'tv' : 'movie') };
            setItem(fullItem);
            setDetails(fullItem);
            setIsWatchlisted(StorageService.isWatchlisted(fullItem.id));

            let genEps = [];
            if (Array.isArray(fullItem.episodesList) && fullItem.episodesList.length > 0) {
              genEps = fullItem.episodesList;
            } else if (Array.isArray(fullItem.episodes) && fullItem.episodes.length > 0) {
              genEps = fullItem.episodes;
            } else {
              const totalEps = (typeof fullItem.episodes === 'number' && fullItem.episodes > 0)
                ? fullItem.episodes
                : (fullItem.parts?.length || 1);

              genEps = Array.from({ length: totalEps }, (_, i) => {
                const epNum = i + 1;
                return {
                  episode_number: epNum,
                  name: `Episode ${epNum}`,
                  overview: epNum === 1 && fullItem.parts?.length > 0
                    ? `Episode 1 lengkap durasi penuh kualitas HD.`
                    : `Episode ${epNum} dari serial ${fullItem.title || 'Serial'} durasi penuh.`,
                  still_path: fullItem.backdrop_path || fullItem.poster_path
                };
              });
            }
            setSeasonData({ episodes: genEps, season_number: 1 });
            setSelectedSeason(1);

            setLoading(false);

            // If item has a TMDB ID and no local episodesList, fetch extra seasons/credits from TMDB
            if (fullItem.tmdbId && fullItem.media_type === 'tv' && (!fullItem.episodesList || fullItem.episodesList.length === 0) && (!fullItem.parts || fullItem.parts.length === 0)) {
              fetchSeason(fullItem.tmdbId, 1);
            }
            return;
          }
        } catch (e) {
          console.warn('Fast path detail catalog lookup error:', e);
        }
      }

      // 1.5. CLOUDX PROVIDER PATH (KlikXXI, Idlix, LK21, Ngefilm, Pusatfilm, Sflix)
      try {
        const cloudxItem = await CloudXService.getDetail(id);
        if (cloudxItem && isMounted) {
          const mediaType = cloudxItem.media_type === 'tv' || type === 'tv' ? 'tv' : 'movie';
          let fullItem = { ...cloudxItem, media_type: mediaType };
          const enrichTmdbKey = cloudxItem.tmdbId || cloudxItem.baseTmdbId;
          if (enrichTmdbKey) {
            try {
              const tmdbRich = await TmdbService.getDetails(enrichTmdbKey, mediaType);
              if (tmdbRich && isMounted) {
                fullItem = cloudxItem.isCustomEdition
                  ? {
                      ...tmdbRich,
                      ...cloudxItem,
                      id: cloudxItem.id,
                      tmdbId: null,
                      baseTmdbId: tmdbRich.id || cloudxItem.baseTmdbId,
                      title: cloudxItem.title,
                      original_title: cloudxItem.original_title || cloudxItem.title,
                      release_date: cloudxItem.release_date || tmdbRich.release_date,
                      runtime: cloudxItem.runtime || tmdbRich.runtime,
                      overview: cloudxItem.overview || tmdbRich.overview,
                      media_type: mediaType,
                    }
                  : {
                      ...tmdbRich,
                      ...cloudxItem,
                      tmdbId: tmdbRich.id || cloudxItem.tmdbId,
                      original_title:
                        tmdbRich.original_title || tmdbRich.original_name || cloudxItem.original_title,
                      media_type: mediaType,
                    };
              }
            } catch {
              // Keep cloudx metadata if TMDB times out
            }
          }
          if (!isMounted) return;
          setItem(fullItem);
          setDetails(fullItem);
          setIsWatchlisted(StorageService.isWatchlisted(fullItem.id));
          if (fullItem.tmdbId && fullItem.media_type === 'tv') {
            fetchSeason(fullItem.tmdbId, 1);
          }
          setLoading(false);
          return;
        }
      } catch (e) {
        console.warn('CloudX detail lookup error:', e);
      }

      // 2. DUB INDO PATH
      if (type === 'dub') {
        DubIndoService.getMovieOrSeriesById(id).then(async (found) => {
          if (!isMounted) return;
          if (found) {
            if (!found.tmdbId) {
              const resolvedTmdb = await DubIndoService.resolveDubTmdbId(found.title, found.year);
              if (resolvedTmdb) {
                found.tmdbId = resolvedTmdb;
              }
            }

            // If TMDB ID is available, fetch rich cast & crew metadata
            if (found.tmdbId) {
              try {
                const dubMediaType = found.media_type || (found.episodes?.length > 0 ? 'tv' : 'movie');
                const tmdbData = await TmdbService.getDetails(found.tmdbId, dubMediaType);
                if (tmdbData && isMounted) {
                  setDetails(tmdbData);
                }
              } catch (e) {
                console.warn('Could not fetch TMDB details for dub item:', e);
              }
            }

            setItem(found);
            setIsWatchlisted(StorageService.isWatchlisted(found.id));
          }
          setLoading(false);
        });
      } else {
        // 3. TMDB PATH (strip cx_<provider>_ prefix if direct URL)
        const mediaType = type === 'tv' ? 'tv' : 'movie';
        const cxMatch = String(id || '').match(/^cx_([a-z0-9]+)_(.+)$/i);
        const cleanTmdbId = cxMatch ? cxMatch[2] : id;
        const providerHint = preloadedItem?.provider || (cxMatch ? cxMatch[1] : undefined);
        try {
          const data = await TmdbService.getDetails(cleanTmdbId, mediaType);
          if (!isMounted) return;

          if (data) {
            const fullItem = {
              ...data,
              id: preloadedItem?.id || data.id,
              tmdbId: data.id,
              provider: providerHint,
              media_type: mediaType,
            };
            setItem(fullItem);
            setDetails(fullItem);
            setIsWatchlisted(StorageService.isWatchlisted(fullItem.id));

            if (mediaType === 'tv') {
              const initialSeason = data?.seasons?.find(s => s.season_number > 0)?.season_number || 1;
              setSelectedSeason(initialSeason);
              fetchSeason(cleanTmdbId, initialSeason);
            }
            setLoading(false);
            return;
          }
        } catch (err) {
          console.error('Failed to load details from TMDB:', err);
        }

        // 4. Secondary fallback
        try {
          const fallback = await MovieBoxService.getDetail(id);
          if (fallback && isMounted) {
            setItem(fallback);
            setDetails(fallback);
            setIsWatchlisted(StorageService.isWatchlisted(fallback.id));
            setLoading(false);
            return;
          }
        } catch (e) {}

        if (isMounted) setLoading(false);
      }
    }

    loadDetailPage();

    return () => {
      isMounted = false;
    };
  }, [type, id]);

  const fetchSeason = async (tvId, sNum) => {
    setLoadingSeason(true);
    try {
      const cleanTvId = String(tvId || '').replace(/^cx_[a-z0-9]+_/i, '');
      const data = await TmdbService.getSeasonDetails(cleanTvId, sNum);
      if (data && data.episodes && data.episodes.length > 0) {
        setSeasonData(data);
      } else if (item?.episodes && typeof item.episodes === 'number') {
        const genEps = Array.from({ length: item.episodes }, (_, i) => ({
          episode_number: i + 1,
          name: `Episode ${i + 1}`,
          overview: `Episode ${i + 1} dari ${item.title || item.name || 'Serial'}`,
          still_path: item.backdrop_path || item.poster_path
        }));
        setSeasonData({ episodes: genEps, season_number: sNum });
      } else {
        setSeasonData(data);
      }
    } catch (e) {
      console.warn('Could not fetch season from TMDB:', e);
      if (item?.episodes && typeof item.episodes === 'number') {
        const genEps = Array.from({ length: item.episodes }, (_, i) => ({
          episode_number: i + 1,
          name: `Episode ${i + 1}`,
          overview: `Episode ${i + 1} dari ${item.title || item.name || 'Serial'}`,
          still_path: item.backdrop_path || item.poster_path
        }));
        setSeasonData({ episodes: genEps, season_number: sNum });
      }
    } finally {
      setLoadingSeason(false);
    }
  };

  const handleSeasonChange = (sNum) => {
    setSelectedSeason(sNum);
    if (type !== 'dub') {
      fetchSeason(id, sNum);
    }
  };

  const handleToggleWatchlist = () => {
    if (!item) return;
    const res = StorageService.toggleWatchlist(item);
    setIsWatchlisted(res.inList !== undefined ? res.inList : !isWatchlisted);
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handlePlayDirect = (season = 1, episode = 1) => {
    if (!item) return;
    const playItem = {
      ...(details || {}),
      ...item,
      original_title: details?.original_title || details?.original_name || item.original_title,
      tmdbId: item.tmdbId || details?.id || item.id,
    };
    const targetWatchId = playItem.provider && !String(playItem.id).startsWith('cx_') && !playItem.isDubIndo
      ? playItem.tmdbId
      : playItem.id;
    if (playItem.isDubIndo) {
      navigate(`/watch/dub/${playItem.id}`, { state: { item: playItem, initialEpisode: episode } });
    } else if (isSeries) {
      navigate(`/watch/tv/${targetWatchId}/${season}/${episode}`, { state: { item: playItem } });
    } else {
      navigate(`/watch/movie/${targetWatchId}`, { state: { item: playItem } });
    }
  };

  if (loading) {
    return (
      <div className="w-full h-screen bg-[#060709] flex flex-col items-center justify-center text-zinc-400">
        <div className="w-12 h-12 rounded-full border-2 border-white/20 border-t-white animate-spin mb-4" />
        <p className="text-sm font-semibold tracking-wide text-zinc-300 animate-pulse">Memuat Informasi Tayangan...</p>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="w-full min-h-screen bg-[#06070a] flex flex-col items-center justify-center text-center px-4 py-12">
        <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-4 text-emerald-400">
          <Sparkles className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Tayangan Tidak Ditemukan</h2>
        <p className="text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
          Maaf, halaman tayangan ini tidak dapat ditemukan di server kami. Silakan kembali ke beranda.
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-full bg-white text-black font-extrabold text-xs transition-all active:scale-95 shadow-md"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  const data = details || item;
  const title = item.title || item.name || data.title || data.name || 'Untitled';
  const isSeries = item.media_type === 'tv' || data.media_type === 'tv' || (data.seasons && data.seasons.length > 0) || (item.episodes && item.episodes.length > 0);

  const rawBackdrop = data.backdrop_path || item.backdrop_path || data.thumbnail;
  const backdropUrl = rawBackdrop?.startsWith('http')
    ? rawBackdrop
    : TmdbService.getBackdropUrl(rawBackdrop, 'original');

  const rawPoster = data.poster_path || item.poster_path || data.thumbnail;
  const posterUrl = rawPoster?.startsWith('http')
    ? rawPoster
    : TmdbService.getImageUrl(rawPoster, 'w500');

  const releaseDate = data.release_date || data.first_air_date || item.release_date || '';
  const year = releaseDate ? releaseDate.slice(0, 4) : (item.year || '2026');
  const rating = (data.vote_average || item.vote_average || 8.5).toFixed(1);
  const runtime = data.runtime
    ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}m`
    : (item.duration || '2h 25m');
  const genres = data.genres || item.genres || [];
  const cast = data?.credits?.cast?.slice(0, 8) || [];
  const similar = data?.similar?.results?.slice(0, 12) || [];

  // Trailer (validated key & privacy-enhanced nocookie embed)
  const rawTrailer = data?.videos?.results?.find(
    (v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
  );
  const trailer =
    rawTrailer && /^[A-Za-z0-9_-]{6,20}$/.test(String(rawTrailer.key || ''))
      ? rawTrailer
      : null;

  // Episodes List for Series: handle both Array and Number formats safely
  const rawEpisodes = item.isDubIndo
    ? (item.episodes || [])
    : (seasonData?.episodes || (Array.isArray(data.episodes) ? data.episodes : []));

  const episodesList = Array.isArray(rawEpisodes) && rawEpisodes.length > 0
    ? rawEpisodes
    : (typeof data.episodes === 'number' && data.episodes > 0
        ? Array.from({ length: data.episodes }, (_, i) => ({
            episode_number: i + 1,
            name: `Episode ${i + 1}`,
            overview: `Episode ${i + 1} dari ${data.title || 'Serial'} durasi penuh.`,
            still_path: data.backdrop_path || data.poster_path
          }))
        : []);

  const validSeasons = Array.isArray(data?.seasons) && data.seasons.length > 0
    ? data.seasons.filter(s => s.season_number > 0)
    : (typeof data?.seasons === 'number' && data.seasons > 0
        ? Array.from({ length: data.seasons }, (_, i) => ({ id: i + 1, season_number: i + 1, name: `Season ${i + 1}` }))
        : [{ id: 1, season_number: 1, name: 'Season 1' }]);

  return (
    <div className="min-h-screen bg-[#06070a] text-white selection:bg-white selection:text-black">
      {/* Top Bar with Clean Header Actions */}
      <div className="sticky top-0 z-40 bg-[#06070a]/90 backdrop-blur-2xl border-b border-white/[0.06] px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-[1400px] mx-auto w-full flex items-center justify-between gap-3">
          <button
            onClick={() => navigate(-1) || navigate('/')}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all active:scale-95 shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleWatchlist}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
                isWatchlisted
                  ? 'bg-amber-400 text-black shadow-md'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-white/10'
              }`}
            >
              {isWatchlisted ? <BookmarkCheck className="w-3.5 h-3.5 fill-current" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isWatchlisted ? 'Tersimpan' : 'Watchlist'}</span>
            </button>

            <button
              onClick={handleShare}
              className="p-2 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-white/10 text-xs transition-all"
              title="Bagikan"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            {/* Close button matching reference image */}
            <button
              onClick={() => navigate(-1) || navigate('/')}
              className="p-1.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 transition-all active:scale-95 ml-1"
              title="Tutup Halaman"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Hero Backdrop Banner (Purely atmospheric) */}
      <div className="relative w-full h-[240px] sm:h-[320px] md:h-[400px] overflow-hidden bg-zinc-950">
        {showTrailer && trailer ? (
          <div className="w-full h-full">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0`}
              title="Official Trailer"
              className="w-full h-full border-0"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <>
            <img
              src={backdropUrl || posterUrl}
              alt={title}
              className="w-full h-full object-cover filter brightness-[0.65]"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&auto=format&fit=crop&q=80';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/60 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#06070a]/85 via-transparent to-transparent hidden sm:block" />
          </>
        )}
      </div>

      {/* Main Container (Editorial Two-Column Layout) */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 -mt-28 sm:-mt-36 md:-mt-44 relative z-20 pb-16">
        <div className="flex flex-col md:flex-row gap-6 lg:gap-10 items-start">
          {/* Left Column: Poster Card */}
          <div className="w-36 sm:w-44 md:w-56 lg:w-64 shrink-0 rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-[#11131b]">
            <img
              src={posterUrl || backdropUrl}
              alt={title}
              className="w-full aspect-[2/3] object-cover"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&auto=format&fit=crop&q=60';
              }}
            />
          </div>

          {/* Right Column: Badges -> Title -> Genres -> Action Buttons -> Synopsis */}
          <div className="flex-1 min-w-0 md:pt-8">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              {item.isDubIndo ? (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-md bg-emerald-500 text-black">
                  DUBBING INDONESIA
                </span>
              ) : (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-md bg-white/10 text-white border border-white/20">
                  {isSeries ? 'TV SERIES' : 'MOVIE'}
                </span>
              )}

              <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-black/60 text-amber-400 text-xs font-bold border border-white/10">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <span>{rating}</span>
              </div>

              {year && (
                <span className="text-xs font-semibold text-zinc-300">
                  {year}
                </span>
              )}

              {runtime && (
                <span className="text-xs font-semibold text-zinc-400">
                  • {runtime}
                </span>
              )}

              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-900 text-zinc-300 border border-white/10">
                4K Ultra HD
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.1]">
              {title}
            </h1>

            {data.tagline && (
              <p className="mt-2 text-sm text-zinc-400 italic">
                "{data.tagline}"
              </p>
            )}

            {/* Genres */}
            {genres.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {genres.map((g) => (
                  <span
                    key={g.id || g.name}
                    className="px-3 py-1 rounded-full text-xs font-medium bg-[#12141c] border border-white/[0.08] text-zinc-300"
                  >
                    {g.name}
                  </span>
                ))}
              </div>
            )}

            {/* Primary Actions Row */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => handlePlayDirect(1, 1)}
                className="flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-white hover:bg-zinc-200 text-black font-extrabold text-sm shadow-2xl hover:scale-[1.02] active:scale-95 transition-all"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>Mulai Putar</span>
              </button>

              <button
                onClick={handleToggleWatchlist}
                className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-semibold text-sm backdrop-blur-md active:scale-95 transition-all"
              >
                {isWatchlisted ? <Check className="w-4 h-4 text-emerald-400" /> : <Plus className="w-4 h-4" />}
                <span>{isWatchlisted ? 'Tersimpan di Watchlist' : 'Simpan ke Watchlist'}</span>
              </button>

              {trailer && (
                <button
                  onClick={() => setShowTrailer((p) => !p)}
                  className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-semibold text-sm backdrop-blur-md active:scale-95 transition-all"
                >
                  <Video className="w-4 h-4 text-red-400" />
                  <span>{showTrailer ? 'Tutup Trailer' : 'Trailer'}</span>
                </button>
              )}
            </div>

            {/* Synopsis */}
            <div className="mt-6 pt-6 border-t border-white/[0.08]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Sinopsis
              </h3>
              <p className="max-w-3xl text-sm sm:text-[15px] text-zinc-300 leading-relaxed">
                {(data.overview || data.description || 'Sinopsis belum tersedia untuk tayangan ini.').replace(/\s*—\s*/g, ' - ')}
              </p>
            </div>
          </div>
        </div>

        {/* 
          ========================================================================
          SECTION 1: PEMERAN UTAMA (Exact match to Reference Image media_1795187618051_190c7bdf.jpg)
          ========================================================================
        */}
        {cast.length > 0 && (
          <div className="mt-10 border-t border-white/[0.08] pt-8">
            <h3 className="text-sm sm:text-base font-bold uppercase tracking-wider text-white mb-6">
              PEMERAN UTAMA
            </h3>
            <div className="flex items-start gap-4 sm:gap-6 overflow-x-auto no-scrollbar py-2">
              {cast.map((actor) => (
                <div key={actor.id} className="flex-none w-20 sm:w-24 text-center group">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 aspect-square mx-auto rounded-full overflow-hidden bg-zinc-900 border-2 border-white/10 group-hover:border-white transition-all shadow-md">
                    <img
                      src={TmdbService.getImageUrl(actor.profile_path, 'w185')}
                      alt={actor.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=185&auto=format&fit=crop&q=80';
                      }}
                    />
                  </div>
                  <h4 className="mt-2 text-xs font-bold text-white line-clamp-1 group-hover:text-zinc-200 transition-colors">
                    {actor.name}
                  </h4>
                  <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5">
                    {actor.character}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 
          ========================================================================
          SECTION 2: DAFTAR EPISODE (Exact match to Reference Image media_1795187618051_190c7bdf.jpg)
          ========================================================================
        */}
        {isSeries && (
          <div className="mt-10 border-t border-white/[0.08] pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Tv className="w-4 h-4 text-white" />
                <span>DAFTAR EPISODE</span>
              </h3>

              {/* Season Selector Tabs */}
              {validSeasons.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {validSeasons.map((s) => (
                    <button
                      key={s.id || s.season_number}
                      onClick={() => handleSeasonChange(s.season_number)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        selectedSeason === s.season_number
                          ? 'bg-white text-black shadow-sm'
                          : 'bg-[#181920] hover:bg-[#20222b] text-zinc-300'
                      }`}
                    >
                      Season {s.season_number}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Episode 1 Parts Bar if available */}
            {data.parts && data.parts.length > 1 && (!data.episodesList || data.episodesList.length <= 1) && (
              <div className="mb-4 px-4 py-2.5 rounded-xl bg-[#12141c] border border-amber-400/20 flex items-center gap-2 overflow-x-auto no-scrollbar shadow-sm">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5 flex-none">
                  <Play className="w-3 h-3 fill-amber-400" />
                  <span>Episode 1 Tersedia Lengkap:</span>
                </span>
                <div className="flex items-center gap-2">
                  {data.parts.map((p) => (
                    <button
                      key={p.part}
                      onClick={() => handlePlayDirect(selectedSeason, 1)}
                      className="px-3 py-1 rounded-lg text-xs font-bold bg-zinc-900 hover:bg-amber-400 hover:text-black text-zinc-300 border border-white/10 transition-colors"
                    >
                      {p.name || `Part ${p.part}`}
                    </button>
                  ))}
                </div>
                <span className="ml-auto text-[11px] text-zinc-400 hidden sm:inline">
                  Episode Full HD
                </span>
              </div>
            )}

            {/* Episodes 3-Column Responsive Grid */}
            {loadingSeason ? (
              <div className="py-16 text-center text-xs text-zinc-400 animate-pulse flex flex-col items-center justify-center gap-2.5">
                <div className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" />
                <span>Memuat episode Season {selectedSeason}...</span>
              </div>
            ) : episodesList.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-400 bg-black/20 rounded-xl border border-white/5 p-4">
                Klik "Mulai Putar" di atas untuk menonton Season {selectedSeason}. Server akan otomatis memuat episode terbaru.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {episodesList.map((ep, idx) => {
                  const epNum = ep.episode_number || ep.episode || (idx + 1);
                  const epTitle = ep.name || ep.title || `Episode ${epNum}`;
                  const epThumb = ep.still_path
                    ? TmdbService.getImageUrl(ep.still_path, 'w500')
                    : (ep.thumbnail || posterUrl);

                  return (
                    <div
                      key={ep.id || epNum}
                      onClick={() => handlePlayDirect(selectedSeason, epNum)}
                      className="group relative flex gap-3 p-3 rounded-xl bg-[#13141b]/90 hover:bg-[#1a1b24] border border-white/[0.06] hover:border-white/20 cursor-pointer transition-all active:scale-[0.99] shadow-lg"
                    >
                      {/* Left: Thumbnail with EP X badge in bottom-right */}
                      <div className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden flex-none bg-zinc-900 border border-white/5">
                        <img
                          src={epThumb}
                          alt={epTitle}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = posterUrl;
                          }}
                        />
                        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors flex items-center justify-center">
                          <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center opacity-0 group-hover:opacity-100 group-hover:scale-110 transition-all shadow-md">
                            <Play className="w-3.5 h-3.5 fill-black translate-x-0.5" />
                          </div>
                        </div>
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-black/90 text-white border border-white/10">
                          EP {epNum}
                        </span>
                      </div>

                      {/* Right: Title & 2-Line Synopsis */}
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <h4 className="text-xs sm:text-sm font-bold text-zinc-100 group-hover:text-white transition-colors line-clamp-1">
                          {epNum}. {epTitle}
                        </h4>
                        <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">
                          {(ep.overview || 'Tonton episode ini sekarang dalam kualitas HD.').replace(/\s*—\s*/g, ' - ')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Similar Recommendations */}
        {similar.length > 0 && (
          <div className="mt-14 border-t border-white/[0.08] pt-8">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white mb-4">
              Film Serupa yang Mungkin Anda Sukai
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
              {similar.map((sim) => (
                <MovieCard
                  key={sim.id}
                  item={sim}
                  variant="poster"
                  className="w-full"
                  onClick={(m) => {
                    const targetType = m.media_type === 'tv' ? 'tv' : 'movie';
                    navigate(`/${targetType}/${m.id}`);
                  }}
                  onPlay={(m) => {
                    const targetType = m.media_type === 'tv' ? 'tv' : 'movie';
                    navigate(`/watch/${targetType}/${m.id}`);
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
