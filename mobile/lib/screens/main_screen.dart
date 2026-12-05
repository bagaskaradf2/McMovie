import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../core/constants/app_constants.dart';
import '../core/services/api_service.dart';
import '../core/services/storage_service.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';
import '../widgets/content_rail.dart';
import '../widgets/hero_carousel.dart';
import '../widgets/media_card.dart';
import 'detail_screen.dart';
import 'library_screen.dart';
import 'player_screen.dart';
import 'search_screen.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  int _navIndex = 0;

  // Home + Catalog Data
  List<MediaItem> _trending = [];
  List<MediaItem> _nowPlaying = [];
  List<MediaItem> _popularMovies = [];
  List<MediaItem> _topRatedMovies = [];
  List<MediaItem> _netflixSeries = [];
  List<MediaItem> _popularTV = [];
  List<MediaItem> _topRatedTV = [];
  List<MediaItem> _indoNetflix = [];
  List<MediaItem> _indoBioskop = [];
  List<MediaItem> _indoSeries = [];
  List<MediaItem> _dubIndo = [];
  List<MediaItem> _animeSeries = [];
  List<MediaItem> _animeMovies = [];
  List<MediaItem> _kdrama = [];
  List<MediaItem> _cdrama = [];
  List<MediaItem> _mcu = [];
  List<MediaItem> _updates = [];
  List<WatchHistoryEntry> _history = [];

  bool _loadingPrimary = true;
  bool _loadingSecondary = true;

  // Sub-filters
  String _movieFilter = 'latest';
  int? _selectedGenreId;
  List<MediaItem> _genreMovies = [];
  String _seriesFilter = 'netflix';
  String _indoFilter = 'netflix';
  String _asiaDubFilter = 'dubindo';

  @override
  void initState() {
    super.initState();
    _loadAllData();
  }

  Future<void> _loadAllData() async {
    setState(() {
      _loadingPrimary = true;
      _loadingSecondary = true;
    });

    final wave1 = await Future.wait([
      ApiService.getTrending(),
      ApiService.getNowPlaying2026(),
      ApiService.getIndoNetflixLatest(),
      ApiService.getPopularMovies(),
      StorageService.getHistory(),
    ]);

    if (!mounted) return;
    setState(() {
      _trending = wave1[0] as List<MediaItem>;
      _nowPlaying = wave1[1] as List<MediaItem>;
      _indoNetflix = wave1[2] as List<MediaItem>;
      _popularMovies = wave1[3] as List<MediaItem>;
      _history = wave1[4] as List<WatchHistoryEntry>;
      _loadingPrimary = false;
    });

    // Wave 2a: Indonesia, Dub Indo, Series & Updates
    final wave2a = await Future.wait([
      ApiService.getIndoBioskopLatest(),
      ApiService.getIndoSeriesLatest(),
      ApiService.getDubIndoList(),
      ApiService.getNetflixGlobalSeries(),
      ApiService.getPopularTV(),
      ApiService.getLatestUpdates(),
    ]);

    if (!mounted) return;
    setState(() {
      _indoBioskop = wave2a[0];
      _indoSeries = wave2a[1];
      _dubIndo = wave2a[2];
      _netflixSeries = wave2a[3];
      _popularTV = wave2a[4];
      _updates = wave2a[5];
      _loadingSecondary = false;
    });

    // Wave 2b: Brief breather for low-spec CPUs before secondary rails
    await Future.delayed(const Duration(milliseconds: 150));
    if (!mounted) return;

    final wave2b = await Future.wait([
      ApiService.getTopRatedMovies(),
      ApiService.getTopRatedTV(),
      ApiService.getAnimeSeries(),
      ApiService.getAnimeMovies(),
      ApiService.getKDrama(),
      ApiService.getCDrama(),
      ApiService.getMarvelCollection(),
    ]);

    if (!mounted) return;
    setState(() {
      _topRatedMovies = wave2b[0];
      _topRatedTV = wave2b[1];
      _animeSeries = wave2b[2];
      _animeMovies = wave2b[3];
      _kdrama = wave2b[4];
      _cdrama = wave2b[5];
      _mcu = wave2b[6];
    });
  }

  void _openDetail(MediaItem item) {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => DetailScreen(item: item)),
    ).then((_) async {
      final hist = await StorageService.getHistory();
      if (mounted) setState(() => _history = hist);
    });
  }

  void _openPlayer(MediaItem item, {int? startPos, int season = 1, int episode = 1}) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PlayerScreen(
          item: item,
          season: season,
          episode: episode,
          episodes: item.dubEpisodes,
          startPositionSeconds: startPos,
        ),
      ),
    ).then((_) async {
      final hist = await StorageService.getHistory();
      if (mounted) setState(() => _history = hist);
    });
  }

  Future<void> _selectGenre(int? genreId) async {
    setState(() => _selectedGenreId = genreId);
    if (genreId != null) {
      final res = await ApiService.getMoviesByGenre(genreId);
      if (mounted) setState(() => _genreMovies = res);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.sizeOf(context).width >= 680;
    final pages = [
      _buildHomeTab(),
      _buildMoviesTab(),
      _buildSeriesTab(),
      _buildIndonesiaTab(),
      _buildDubAsiaTab(),
    ];

    return Scaffold(
      backgroundColor: AppTheme.bgObsidian,
      appBar: AppBar(
        backgroundColor: AppTheme.bgObsidian.withValues(alpha: 0.92),
        elevation: 0,
        title: const Text(
          'McMovies.',
          style: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.5,
            color: Colors.white,
          ),
        ),
        actions: [
          IconButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const LibraryScreen()),
            ).then((_) async {
              final hist = await StorageService.getHistory();
              if (mounted) setState(() => _history = hist);
            }),
            icon: const Icon(Icons.bookmark_outline_rounded, color: Colors.white),
            tooltip: 'Koleksi Saya',
          ),
          IconButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const SearchScreen()),
            ),
            icon: const Icon(Icons.search_rounded, color: Colors.white),
            tooltip: 'Cari',
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: isWide
          ? Row(
              children: [
                NavigationRail(
                  selectedIndex: _navIndex,
                  onDestinationSelected: (idx) => setState(() => _navIndex = idx),
                  backgroundColor: AppTheme.bgBlack,
                  indicatorColor: Colors.white.withValues(alpha: 0.14),
                  selectedIconTheme: const IconThemeData(color: Colors.white),
                  unselectedIconTheme: const IconThemeData(color: AppTheme.textMuted),
                  selectedLabelTextStyle: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                  unselectedLabelTextStyle: const TextStyle(
                    color: AppTheme.textMuted,
                    fontSize: 11,
                  ),
                  labelType: NavigationRailLabelType.all,
                  destinations: const [
                    NavigationRailDestination(icon: Icon(Icons.home_rounded), label: Text('Beranda')),
                    NavigationRailDestination(icon: Icon(Icons.movie_outlined), label: Text('Film')),
                    NavigationRailDestination(icon: Icon(Icons.tv_rounded), label: Text('Series')),
                    NavigationRailDestination(icon: Icon(Icons.local_fire_department_rounded), label: Text('Indonesia')),
                    NavigationRailDestination(icon: Icon(Icons.translate_rounded), label: Text('Dub & Asia')),
                  ],
                ),
                const VerticalDivider(width: 1, color: AppTheme.borderHairline),
                Expanded(
                  child: IndexedStack(index: _navIndex, children: pages),
                ),
              ],
            )
          : IndexedStack(index: _navIndex, children: pages),
      bottomNavigationBar: isWide
          ? null
          : Container(
              decoration: const BoxDecoration(
                color: AppTheme.bgBlack,
                border: Border(top: BorderSide(color: AppTheme.borderHairline)),
              ),
              child: BottomNavigationBar(
                currentIndex: _navIndex,
                onTap: (idx) => setState(() => _navIndex = idx),
                backgroundColor: AppTheme.bgBlack,
                type: BottomNavigationBarType.fixed,
                selectedItemColor: Colors.white,
                unselectedItemColor: AppTheme.textMuted,
                selectedFontSize: 11,
                unselectedFontSize: 11,
                selectedLabelStyle: const TextStyle(fontWeight: FontWeight.w700),
                items: const [
                  BottomNavigationBarItem(icon: Icon(Icons.home_rounded), label: 'Beranda'),
                  BottomNavigationBarItem(icon: Icon(Icons.movie_outlined), label: 'Film'),
                  BottomNavigationBarItem(icon: Icon(Icons.tv_rounded), label: 'Series'),
                  BottomNavigationBarItem(icon: Icon(Icons.local_fire_department_rounded), label: 'Indonesia'),
                  BottomNavigationBarItem(icon: Icon(Icons.translate_rounded), label: 'Dub & Asia'),
                ],
              ),
            ),
    );
  }

  Widget _buildHomeTab() {
    if (_loadingPrimary && _trending.isEmpty) {
      return const Center(child: CircularProgressIndicator(color: Colors.white));
    }
    return RefreshIndicator(
      color: Colors.white,
      backgroundColor: AppTheme.surfaceCard,
      onRefresh: _loadAllData,
      child: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          HeroCarousel(
            items: _trending.isNotEmpty ? _trending : _nowPlaying,
            onPlay: (item) => _openPlayer(item),
            onDetail: _openDetail,
          ),
          const SizedBox(height: 18),
          if (_history.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16),
              child: Text(
                'Lanjutkan Menonton',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
            ),
            const SizedBox(height: 10),
            SizedBox(
              height: 172,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                itemCount: _history.length,
                separatorBuilder: (_, _) => const SizedBox(width: 12),
                itemBuilder: (_, idx) {
                  final entry = _history[idx];
                  return MediaCard(
                    item: entry.item,
                    landscape: true,
                    progress: entry.progress,
                    onTap: () => _openPlayer(
                      entry.item,
                      startPos: entry.positionSeconds,
                      season: entry.season,
                      episode: entry.episode,
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 20),
          ],
          ContentRail(
            eyebrow: 'TRENDING MINGGU INI',
            title: 'Sedang Ramai Ditonton',
            items: _trending,
            onItemTap: _openDetail,
            onExploreMore: () => setState(() => _navIndex = 1),
          ),
          ContentRail(
            eyebrow: 'NETFLIX INDONESIA',
            title: 'Film & Series Indonesia Terbaru di Netflix',
            landscape: true,
            items: _indoNetflix,
            onItemTap: _openDetail,
            onExploreMore: () => setState(() => _navIndex = 3),
          ),
          if (_updates.isNotEmpty)
            ContentRail(
              eyebrow: 'UPDATE TERBARU',
              title: 'Baru Diunggah',
              items: _updates,
              onItemTap: _openDetail,
            ),
          ContentRail(
            eyebrow: 'BIOSKOP TERBARU',
            title: 'Film Bioskop ${DateTime.now().year}',
            items: _nowPlaying,
            onItemTap: _openDetail,
            onExploreMore: () => setState(() => _navIndex = 1),
          ),
          if (_mcu.isNotEmpty)
            ContentRail(
              eyebrow: 'MARVEL STUDIOS',
              title: 'Marvel Cinematic Universe',
              items: _mcu,
              onItemTap: _openDetail,
            ),
          ContentRail(
            eyebrow: 'DUBBING INDONESIA',
            title: 'Audio Bahasa Indonesia',
            items: _dubIndo,
            onItemTap: _openDetail,
            onExploreMore: () {
              setState(() {
                _asiaDubFilter = 'dubindo';
                _navIndex = 4;
              });
            },
          ),
          ContentRail(
            eyebrow: 'SERIAL POPULER',
            title: 'Series Netflix & Global',
            items: _netflixSeries.isNotEmpty ? _netflixSeries : _popularTV,
            onItemTap: _openDetail,
            onExploreMore: () => setState(() => _navIndex = 2),
          ),
          ContentRail(
            eyebrow: 'ANIME & K-DRAMA',
            title: 'Pilihan Asia Terbaik',
            items: [..._animeSeries.take(10), ..._kdrama.take(10)],
            onItemTap: _openDetail,
            onExploreMore: () {
              setState(() {
                _asiaDubFilter = 'anime_tv';
                _navIndex = 4;
              });
            },
          ),
        ],
      ),
    );
  }

  Widget _buildMoviesTab() {
    final list = _selectedGenreId != null
        ? _genreMovies
        : (_movieFilter == 'latest'
            ? _nowPlaying
            : (_movieFilter == 'popular' ? _popularMovies : _topRatedMovies));

    return _GridPageScaffold(
      title: 'Koleksi Film Bioskop',
      subtitle: 'Rilisan ${DateTime.now().year} terbaru, box office populer, dan rating tertinggi.',
      count: list.length,
      filterChips: [
        _FilterChipData('latest', 'Terbaru ${DateTime.now().year}'),
        const _FilterChipData('popular', 'Paling Populer'),
        const _FilterChipData('toprated', 'Rating Tertinggi'),
      ],
      activeFilter: _selectedGenreId == null ? _movieFilter : '',
      onFilterSelected: (id) {
        setState(() {
          _selectedGenreId = null;
          _movieFilter = id;
        });
      },
      extraRow: SizedBox(
        height: 36,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: AppConstants.genres.length + 1,
          separatorBuilder: (_, _) => const SizedBox(width: 8),
          itemBuilder: (_, idx) {
            if (idx == 0) {
              final active = _selectedGenreId == null;
              return ChoiceChip(
                label: const Text('Semua Genre'),
                selected: active,
                selectedColor: Colors.white,
                labelStyle: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: active ? Colors.black : Colors.white,
                ),
                onSelected: (_) => _selectGenre(null),
              );
            }
            final g = AppConstants.genres[idx - 1];
            final gId = g['id'] as int;
            final active = _selectedGenreId == gId;
            return ChoiceChip(
              label: Text(g['name'] as String),
              selected: active,
              selectedColor: Colors.white,
              labelStyle: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: active ? Colors.black : Colors.white,
              ),
              onSelected: (_) => _selectGenre(gId),
            );
          },
        ),
      ),
      items: list,
      isLoading: _loadingPrimary,
      onRetry: _loadAllData,
      onItemTap: _openDetail,
    );
  }

  Widget _buildSeriesTab() {
    final list = _seriesFilter == 'netflix'
        ? _netflixSeries
        : (_seriesFilter == 'popular' ? _popularTV : _topRatedTV);

    return _GridPageScaffold(
      title: 'Serial TV & Streaming',
      subtitle: 'Serial Netflix, HBO, Apple TV+, dan drama pilihan.',
      count: list.length,
      filterChips: const [
        _FilterChipData('netflix', 'Netflix Global'),
        _FilterChipData('popular', 'Paling Populer'),
        _FilterChipData('toprated', 'Rating Tertinggi'),
      ],
      activeFilter: _seriesFilter,
      onFilterSelected: (id) => setState(() => _seriesFilter = id),
      items: list,
      isLoading: _loadingSecondary,
      onRetry: _loadAllData,
      onItemTap: _openDetail,
    );
  }

  Widget _buildIndonesiaTab() {
    final list = _indoFilter == 'netflix'
        ? _indoNetflix
        : (_indoFilter == 'bioskop' ? _indoBioskop : _indoSeries);
    final monthLabel = DateFormat('MMMM yyyy').format(DateTime.now());

    return _GridPageScaffold(
      eyebrow: 'Update Bulanan • $monthLabel',
      title: 'Film & Series Indonesia Terbaru di Netflix',
      subtitle: 'Koleksi rilis terbaru Indonesia tiap bulan yang terverifikasi bisa diputar.',
      count: list.length,
      filterChips: [
        _FilterChipData('netflix', 'Terbaru di Netflix ${DateTime.now().year}'),
        const _FilterChipData('bioskop', 'Bioskop Indonesia'),
        const _FilterChipData('series', 'Series Indonesia'),
      ],
      activeFilter: _indoFilter,
      onFilterSelected: (id) => setState(() => _indoFilter = id),
      items: list,
      isLoading: _indoFilter == 'netflix' ? _loadingPrimary : _loadingSecondary,
      onRetry: _loadAllData,
      onItemTap: _openDetail,
    );
  }

  Widget _buildDubAsiaTab() {
    final list = switch (_asiaDubFilter) {
      'dubindo' => _dubIndo,
      'anime_tv' => _animeSeries,
      'anime_movie' => _animeMovies,
      'kdrama' => _kdrama,
      'cdrama' => _cdrama,
      _ => _dubIndo,
    };

    return _GridPageScaffold(
      title: 'Dub Indo & Asia',
      subtitle: 'Audio Bahasa Indonesia, anime Jepang, K-Drama, dan C-Drama.',
      count: list.length,
      filterChips: const [
        _FilterChipData('dubindo', 'Dub Indo'),
        _FilterChipData('anime_tv', 'Anime Series'),
        _FilterChipData('anime_movie', 'Anime Movie'),
        _FilterChipData('kdrama', 'K-Drama'),
        _FilterChipData('cdrama', 'C-Drama'),
      ],
      activeFilter: _asiaDubFilter,
      onFilterSelected: (id) => setState(() => _asiaDubFilter = id),
      items: list,
      isLoading: _loadingSecondary,
      onRetry: _loadAllData,
      onItemTap: _openDetail,
    );
  }
}

class _FilterChipData {
  final String id;
  final String label;
  const _FilterChipData(this.id, this.label);
}

class _GridPageScaffold extends StatelessWidget {
  final String? eyebrow;
  final String title;
  final String subtitle;
  final int count;
  final List<_FilterChipData> filterChips;
  final String activeFilter;
  final void Function(String id) onFilterSelected;
  final Widget? extraRow;
  final List<MediaItem> items;
  final bool isLoading;
  final VoidCallback? onRetry;
  final void Function(MediaItem item) onItemTap;

  const _GridPageScaffold({
    this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.count,
    required this.filterChips,
    required this.activeFilter,
    required this.onFilterSelected,
    this.extraRow,
    required this.items,
    this.isLoading = false,
    this.onRetry,
    required this.onItemTap,
  });

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (eyebrow != null) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppTheme.accentRed.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppTheme.accentRed.withValues(alpha: 0.3)),
                    ),
                    child: Text(
                      eyebrow!,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFFFCA5A5),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
                      ),
                    ),
                    if (count > 0)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: AppTheme.surfaceCard,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppTheme.borderHairline),
                        ),
                        child: Text(
                          '$count Judul',
                          style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: const TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
                ),
              ],
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: SizedBox(
            height: 42,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: filterChips.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final chip = filterChips[idx];
                final active = activeFilter == chip.id;
                return ChoiceChip(
                  label: Text(chip.label),
                  selected: active,
                  selectedColor: Colors.white,
                  backgroundColor: AppTheme.surfaceCard,
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: active ? Colors.black : Colors.white,
                  ),
                  onSelected: (_) => onFilterSelected(chip.id),
                );
              },
            ),
          ),
        ),
        if (extraRow != null)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(top: 8),
              child: extraRow!,
            ),
          ),
        if (items.isEmpty && isLoading)
          const SliverFillRemaining(
            child: Center(child: CircularProgressIndicator(color: Colors.white)),
          )
        else if (items.isEmpty)
          SliverFillRemaining(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text(
                      'Belum ada data untuk kategori ini.',
                      style: TextStyle(fontSize: 13.5, color: AppTheme.textSecondary),
                    ),
                    if (onRetry != null) ...[
                      const SizedBox(height: 12),
                      ElevatedButton(
                        onPressed: onRetry,
                        style: ElevatedButton.styleFrom(backgroundColor: Colors.white),
                        child: const Text(
                          'Muat Ulang',
                          style: TextStyle(color: Colors.black, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          )
        else
          SliverPadding(
            padding: const EdgeInsets.all(16),
            sliver: SliverGrid(
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 155,
                childAspectRatio: 0.54,
                crossAxisSpacing: 12,
                mainAxisSpacing: 16,
              ),
              delegate: SliverChildBuilderDelegate(
                (context, idx) {
                  final item = items[idx];
                  return MediaCard(
                    item: item,
                    onTap: () => onItemTap(item),
                  );
                },
                childCount: items.length,
              ),
            ),
          ),
      ],
    );
  }
}
