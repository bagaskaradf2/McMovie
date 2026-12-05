import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../core/services/api_service.dart';
import '../core/services/storage_service.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';
import 'player_screen.dart';

class DetailScreen extends StatefulWidget {
  final MediaItem item;

  const DetailScreen({super.key, required this.item});

  @override
  State<DetailScreen> createState() => _DetailScreenState();
}

class _DetailScreenState extends State<DetailScreen> {
  late MediaItem _item;
  bool _isWatchlisted = false;
  int _selectedSeason = 1;
  List<EpisodeItem> _episodes = [];
  bool _loadingEpisodes = false;

  @override
  void initState() {
    super.initState();
    _item = widget.item;
    _loadWatchlistState();
    _loadFullDetails();
  }

  Future<void> _loadWatchlistState() async {
    final saved = await StorageService.isWatchlisted(_item.id);
    if (mounted) setState(() => _isWatchlisted = saved);
  }

  Future<void> _loadFullDetails() async {
    if (_item.isDubIndo && _item.dubEpisodes.isNotEmpty) {
      setState(() => _episodes = _item.dubEpisodes);
      return;
    }
    if (_item.tmdbId != null && RegExp(r'^\d+$').hasMatch(_item.tmdbId!)) {
      final detailed = await ApiService.getDetails(_item.tmdbId!, _item.mediaType);
      if (detailed != null && mounted) {
        setState(() {
          _item = MediaItem(
            id: _item.id,
            tmdbId: _item.tmdbId,
            title: detailed.title.isNotEmpty ? detailed.title : _item.title,
            originalTitle: detailed.originalTitle.isNotEmpty
                ? detailed.originalTitle
                : _item.originalTitle,
            mediaType: _item.mediaType,
            overview: detailed.overview.isNotEmpty ? detailed.overview : _item.overview,
            posterUrl: detailed.posterUrl.isNotEmpty ? detailed.posterUrl : _item.posterUrl,
            backdropUrl: detailed.backdropUrl.isNotEmpty ? detailed.backdropUrl : _item.backdropUrl,
            releaseDate: detailed.releaseDate.isNotEmpty ? detailed.releaseDate : _item.releaseDate,
            rating: detailed.rating > 0 ? detailed.rating : _item.rating,
            badge: _item.badge,
            provider: _item.provider,
            isDubIndo: _item.isDubIndo,
            streamUrl: _item.streamUrl,
            directWasabiUrl: _item.directWasabiUrl,
            streamBackupUrl: _item.streamBackupUrl,
            genres: detailed.genres,
            runtimeMinutes: detailed.runtimeMinutes,
            numberOfSeasons: detailed.numberOfSeasons,
          );
        });
      }
      if (_item.isSeries) {
        await _loadSeason(1);
      }
    }
  }

  Future<void> _loadSeason(int season) async {
    if (_item.tmdbId == null) return;
    setState(() {
      _selectedSeason = season;
      _loadingEpisodes = true;
    });
    final eps = await ApiService.getSeasonEpisodes(_item.tmdbId!, season);
    if (mounted) {
      setState(() {
        _episodes = eps;
        _loadingEpisodes = false;
      });
    }
  }

  void _openPlayer({int episode = 1}) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PlayerScreen(
          item: _item,
          season: _selectedSeason,
          episode: episode,
          episodes: _episodes,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bg = _item.backdropUrl.isNotEmpty ? _item.backdropUrl : _item.posterUrl;
    final seasonsCount = _item.numberOfSeasons > 0 ? _item.numberOfSeasons : 1;

    return Scaffold(
      backgroundColor: AppTheme.bgObsidian,
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            expandedHeight: 320,
            pinned: true,
            backgroundColor: AppTheme.bgObsidian,
            leading: IconButton(
              icon: Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.55),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.arrow_back_rounded, color: Colors.white),
              ),
              onPressed: () => Navigator.pop(context),
            ),
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  if (bg.isNotEmpty)
                    CachedNetworkImage(
                      imageUrl: bg,
                      fit: BoxFit.cover,
                      memCacheWidth: 960,
                      placeholder: (_, _) => Container(color: AppTheme.surfaceCard),
                      errorWidget: (_, _, _) => Container(color: AppTheme.surfaceCard),
                    ),
                  Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Colors.black.withValues(alpha: 0.3),
                          AppTheme.bgObsidian.withValues(alpha: 0.7),
                          AppTheme.bgObsidian,
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (_item.posterUrl.isNotEmpty)
                        ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: CachedNetworkImage(
                            imageUrl: _item.posterUrl,
                            width: 102,
                            height: 152,
                            fit: BoxFit.cover,
                            memCacheWidth: 260,
                          ),
                        ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: _item.isDubIndo
                                        ? AppTheme.accentEmerald
                                        : Colors.white.withValues(alpha: 0.12),
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    _item.isDubIndo
                                        ? 'DUBBING INDONESIA'
                                        : (_item.isSeries ? 'TV SERIES' : 'MOVIE'),
                                    style: TextStyle(
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                      color: _item.isDubIndo ? Colors.black : Colors.white,
                                    ),
                                  ),
                                ),
                                if (_item.rating > 0)
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: AppTheme.surfaceCard,
                                      borderRadius: BorderRadius.circular(6),
                                      border: Border.all(color: AppTheme.borderHairline),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        const Icon(Icons.star_rounded, size: 13, color: AppTheme.accentAmber),
                                        const SizedBox(width: 3),
                                        Text(
                                          _item.rating.toStringAsFixed(1),
                                          style: const TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: AppTheme.accentAmber,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _item.title,
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                height: 1.2,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              [
                                if (_item.year.isNotEmpty) _item.year,
                                if (_item.runtimeMinutes > 0) '${_item.runtimeMinutes} mnt',
                                if (_item.isSeries) '$seasonsCount Season',
                              ].join(' • '),
                              style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                            ),
                            if (_item.genres.isNotEmpty) ...[
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: _item.genres.take(3).map((g) {
                                  return Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: AppTheme.surfaceCard,
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(color: AppTheme.borderHairline),
                                    ),
                                    child: Text(
                                      g,
                                      style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                                    ),
                                  );
                                }).toList(),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => _openPlayer(episode: 1),
                          icon: const Icon(Icons.play_arrow_rounded, color: Colors.black, size: 24),
                          label: Text(
                            _item.isSeries ? 'Putar Episode 1' : 'Mulai Putar',
                            style: const TextStyle(
                              color: Colors.black,
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                            ),
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(26),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      IconButton(
                        onPressed: () async {
                          await StorageService.toggleWatchlist(_item);
                          if (mounted) setState(() => _isWatchlisted = !_isWatchlisted);
                        },
                        style: IconButton.styleFrom(
                          backgroundColor: AppTheme.surfaceCard,
                          padding: const EdgeInsets.all(13),
                          side: const BorderSide(color: AppTheme.borderHairline),
                        ),
                        icon: Icon(
                          _isWatchlisted ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
                          color: _isWatchlisted ? AppTheme.accentAmber : Colors.white,
                        ),
                      ),
                    ],
                  ),
                  if (_item.overview.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    const Text(
                      'Sinopsis',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _item.overview,
                      style: const TextStyle(
                        fontSize: 13.5,
                        color: AppTheme.textSecondary,
                        height: 1.5,
                      ),
                    ),
                  ],
                  if (_item.isSeries) ...[
                    const SizedBox(height: 24),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Daftar Episode',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                        ),
                        if (seasonsCount > 1 && !_item.isDubIndo)
                          DropdownButton<int>(
                            value: _selectedSeason,
                            dropdownColor: AppTheme.surfaceCard,
                            underline: const SizedBox.shrink(),
                            items: List.generate(seasonsCount, (i) => i + 1)
                                .map((s) => DropdownMenuItem(
                                      value: s,
                                      child: Text('Season $s', style: const TextStyle(fontSize: 13)),
                                    ))
                                .toList(),
                            onChanged: (val) {
                              if (val != null) _loadSeason(val);
                            },
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    if (_loadingEpisodes)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 24),
                        child: Center(child: CircularProgressIndicator(color: Colors.white)),
                      )
                    else
                      ListView.separated(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemCount: _episodes.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final ep = _episodes[idx];
                          return InkWell(
                            onTap: () => _openPlayer(episode: ep.episodeNumber),
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: AppTheme.surfaceCard,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: AppTheme.borderHairline),
                              ),
                              child: Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: ep.stillUrl.isNotEmpty
                                        ? CachedNetworkImage(
                                            imageUrl: ep.stillUrl,
                                            width: 104,
                                            height: 60,
                                            fit: BoxFit.cover,
                                            memCacheWidth: 260,
                                          )
                                        : Container(
                                            width: 104,
                                            height: 60,
                                            color: AppTheme.surfaceElevated,
                                            child: const Icon(Icons.play_arrow_rounded, color: Colors.white54),
                                          ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Episode ${ep.episodeNumber} • ${ep.name}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        if (ep.overview.isNotEmpty) ...[
                                          const SizedBox(height: 3),
                                          Text(
                                            ep.overview,
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 11.5,
                                              color: AppTheme.textSecondary,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  const Icon(Icons.play_circle_fill_rounded, color: Colors.white, size: 28),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
