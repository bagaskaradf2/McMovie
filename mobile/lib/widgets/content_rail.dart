import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';
import 'media_card.dart';

class ContentRail extends StatelessWidget {
  final String title;
  final String? eyebrow;
  final List<MediaItem> items;
  final bool landscape;
  final VoidCallback? onExploreMore;
  final void Function(MediaItem item) onItemTap;

  const ContentRail({
    super.key,
    required this.title,
    this.eyebrow,
    required this.items,
    this.landscape = false,
    this.onExploreMore,
    required this.onItemTap,
  });

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (eyebrow != null && eyebrow!.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: Text(
                          eyebrow!,
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.4,
                            color: AppTheme.textSecondary,
                          ),
                        ),
                      ),
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
              if (onExploreMore != null)
                TextButton(
                  onPressed: onExploreMore,
                  style: TextButton.styleFrom(
                    foregroundColor: AppTheme.textSecondary,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('Lihat Semua', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                      SizedBox(width: 2),
                      Icon(Icons.chevron_right_rounded, size: 16),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        SizedBox(
          height: landscape ? 172 : 242,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            cacheExtent: 260,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: items.length > 20 ? 20 : items.length,
            separatorBuilder: (_, _) => const SizedBox(width: 12),
            itemBuilder: (context, index) {
              final item = items[index];
              return MediaCard(
                item: item,
                landscape: landscape,
                onTap: () => onItemTap(item),
              );
            },
          ),
        ),
        const SizedBox(height: 20),
      ],
    );
  }
}
