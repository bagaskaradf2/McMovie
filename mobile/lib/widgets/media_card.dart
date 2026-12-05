import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';

class MediaCard extends StatelessWidget {
  final MediaItem item;
  final VoidCallback onTap;
  final bool landscape;
  final double? width;
  final double? progress;
  final bool showAudioLabel;

  const MediaCard({
    super.key,
    required this.item,
    required this.onTap,
    this.landscape = false,
    this.width,
    this.progress,
    this.showAudioLabel = false,
  });

  @override
  Widget build(BuildContext context) {
    final cardW = width ?? (landscape ? 220.0 : 128.0);
    final imgUrl = landscape && item.backdropUrl.isNotEmpty
        ? item.backdropUrl
        : (item.posterUrl.isNotEmpty ? item.posterUrl : item.backdropUrl);

    return GestureDetector(
      onTap: onTap,
      child: SizedBox(
        width: cardW,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: landscape ? 16 / 9 : 2 / 3,
              child: Container(
                decoration: BoxDecoration(
                  color: AppTheme.surfaceCard,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.borderHairline),
                ),
                clipBehavior: Clip.antiAlias,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (imgUrl.isNotEmpty)
                      CachedNetworkImage(
                        imageUrl: imgUrl,
                        fit: BoxFit.cover,
                        filterQuality: FilterQuality.low,
                        memCacheWidth: landscape ? 360 : 240,
                        placeholder: (_, _) => Container(color: AppTheme.surfaceCard),
                        errorWidget: (_, _, _) => Container(
                          color: AppTheme.surfaceCard,
                          alignment: Alignment.center,
                          padding: const EdgeInsets.all(8),
                          child: Text(
                            item.title,
                            textAlign: TextAlign.center,
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                          ),
                        ),
                      )
                    else
                      Container(
                        color: AppTheme.surfaceCard,
                        alignment: Alignment.center,
                        padding: const EdgeInsets.all(8),
                        child: Text(
                          item.title,
                          textAlign: TextAlign.center,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                        ),
                      ),
                    if (showAudioLabel || item.badge.isNotEmpty)
                      Positioned(
                        top: 6,
                        left: 6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(
                            color: item.isDubIndo
                                ? AppTheme.accentEmerald
                                : Colors.black.withValues(alpha: 0.78),
                            borderRadius: BorderRadius.circular(6),
                            border: item.isDubIndo
                                ? null
                                : Border.all(color: Colors.white.withValues(alpha: 0.16)),
                          ),
                          child: Text(
                            showAudioLabel
                                ? (item.isDubIndo
                                    ? 'DUB INDO'
                                    : (item.isSeries ? 'SUB INDO • SERIES' : 'SUB INDO • FILM'))
                                : item.badge,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 9,
                              fontWeight: FontWeight.w700,
                              color: item.isDubIndo ? Colors.black : Colors.white,
                            ),
                          ),
                        ),
                      ),
                    if (progress != null && progress! > 0)
                      Positioned(
                        left: 0,
                        right: 0,
                        bottom: 0,
                        child: LinearProgressIndicator(
                          value: progress!.clamp(0.0, 1.0),
                          minHeight: 3,
                          backgroundColor: Colors.white.withValues(alpha: 0.2),
                          valueColor: const AlwaysStoppedAnimation<Color>(Colors.white),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              item.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppTheme.textPrimary,
              ),
            ),
            const SizedBox(height: 2),
            Row(
              children: [
                if (item.year.isNotEmpty)
                  Text(
                    item.year,
                    style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                  ),
                if (item.year.isNotEmpty && item.rating > 0)
                  const Text(
                    ' • ',
                    style: TextStyle(fontSize: 11, color: AppTheme.textMuted),
                  ),
                if (item.rating > 0) ...[
                  const Icon(Icons.star_rounded, size: 12, color: AppTheme.accentAmber),
                  const SizedBox(width: 2),
                  Text(
                    item.rating.toStringAsFixed(1),
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.textSecondary,
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}
