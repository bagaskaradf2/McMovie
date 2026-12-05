import 'package:cached_network_image/cached_network_image.dart';
import 'package:carousel_slider/carousel_slider.dart';
import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';

class HeroCarousel extends StatefulWidget {
  final List<MediaItem> items;
  final void Function(MediaItem item) onPlay;
  final void Function(MediaItem item) onDetail;

  const HeroCarousel({
    super.key,
    required this.items,
    required this.onPlay,
    required this.onDetail,
  });

  @override
  State<HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<HeroCarousel> {
  int _activeIndex = 0;

  @override
  Widget build(BuildContext context) {
    final slides = widget.items.take(6).toList();
    final screenH = MediaQuery.sizeOf(context).height;
    final heroHeight = (screenH * 0.52).clamp(360.0, 520.0);
    if (slides.isEmpty) {
      return Container(
        height: heroHeight,
        color: AppTheme.surfaceCard,
      );
    }

    return Stack(
      children: [
        CarouselSlider.builder(
          itemCount: slides.length,
          options: CarouselOptions(
            height: heroHeight,
            viewportFraction: 1.0,
            autoPlay: slides.length > 1,
            autoPlayInterval: const Duration(seconds: 7),
            onPageChanged: (index, _) => setState(() => _activeIndex = index),
          ),
          itemBuilder: (context, index, _) {
            final item = slides[index];
            final bg = item.backdropUrl.isNotEmpty ? item.backdropUrl : item.posterUrl;
            return GestureDetector(
              onTap: () => widget.onDetail(item),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (bg.isNotEmpty)
                    CachedNetworkImage(
                      imageUrl: bg,
                      fit: BoxFit.cover,
                      filterQuality: FilterQuality.low,
                      memCacheWidth: 720,
                      placeholder: (_, _) => Container(color: AppTheme.surfaceCard),
                      errorWidget: (_, _, _) => Container(color: AppTheme.surfaceCard),
                    ),
                  Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Colors.black.withValues(alpha: 0.45),
                          Colors.black.withValues(alpha: 0.15),
                          AppTheme.bgObsidian.withValues(alpha: 0.85),
                          AppTheme.bgObsidian,
                        ],
                        stops: const [0.0, 0.35, 0.78, 1.0],
                      ),
                    ),
                  ),
                  Positioned(
                    left: 16,
                    right: 16,
                    bottom: 28,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(6),
                                border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
                              ),
                              child: Text(
                                item.isSeries ? 'SERIES' : 'MOVIE',
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 1.0,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            if (item.rating > 0) ...[
                              const Icon(Icons.star_rounded, size: 14, color: AppTheme.accentAmber),
                              const SizedBox(width: 3),
                              Text(
                                item.rating.toStringAsFixed(1),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.accentAmber,
                                ),
                              ),
                              const SizedBox(width: 8),
                            ],
                            if (item.year.isNotEmpty)
                              Text(
                                item.year,
                                style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          item.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                            height: 1.15,
                            color: Colors.white,
                          ),
                        ),
                        if (item.overview.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          Text(
                            item.overview,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppTheme.textSecondary,
                              height: 1.35,
                            ),
                          ),
                        ],
                        const SizedBox(height: 14),
                        Row(
                          children: [
                            ElevatedButton.icon(
                              onPressed: () => widget.onPlay(item),
                              icon: const Icon(Icons.play_arrow_rounded, color: Colors.black, size: 22),
                              label: const Text(
                                'Mulai Putar',
                                style: TextStyle(
                                  color: Colors.black,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13.5,
                                ),
                              ),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(24),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            OutlinedButton(
                              onPressed: () => widget.onDetail(item),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: Colors.white,
                                side: BorderSide(color: Colors.white.withValues(alpha: 0.25)),
                                backgroundColor: Colors.white.withValues(alpha: 0.08),
                                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(24),
                                ),
                              ),
                              child: const Text(
                                'Detail',
                                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
        Positioned(
          bottom: 10,
          left: 0,
          right: 0,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(slides.length, (i) {
              final active = i == _activeIndex;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: active ? 18 : 6,
                height: 6,
                decoration: BoxDecoration(
                  color: active ? Colors.white : Colors.white.withValues(alpha: 0.3),
                  borderRadius: BorderRadius.circular(3),
                ),
              );
            }),
          ),
        ),
      ],
    );
  }
}
