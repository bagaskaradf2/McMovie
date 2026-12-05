import 'dart:async';
import 'package:flutter/material.dart';
import '../core/services/api_service.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';
import '../widgets/media_card.dart';
import 'detail_screen.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final TextEditingController _controller = TextEditingController();
  Timer? _debounce;
  List<MediaItem> _results = [];
  bool _loading = false;
  bool _hasSearched = false;
  String _audioFilter = 'all'; // 'all' | 'dub' | 'sub'

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _onChanged(String val) {
    _debounce?.cancel();
    if (val.trim().isEmpty) {
      setState(() {
        _results = [];
        _hasSearched = false;
        _loading = false;
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 420), () => _performSearch(val));
  }

  Future<void> _performSearch(String query) async {
    setState(() => _loading = true);
    final res = await ApiService.searchAll(query);
    if (mounted) {
      setState(() {
        _results = res;
        _loading = false;
        _hasSearched = true;
      });
    }
  }

  Widget _buildFilterChip({
    required String id,
    required String label,
    required Color activeBg,
    required Color activeFg,
    Color? dotColor,
  }) {
    final active = _audioFilter == id;
    return GestureDetector(
      onTap: () => setState(() => _audioFilter = id),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: active ? activeBg : AppTheme.surfaceCard,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: active ? activeBg : AppTheme.borderHairline,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (dotColor != null) ...[
              Container(
                width: 6,
                height: 6,
                decoration: BoxDecoration(
                  color: active ? activeFg : dotColor,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 6),
            ],
            Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: active ? activeFg : AppTheme.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionHeader({
    required String badgeText,
    required String title,
    required int count,
    required bool isDub,
  }) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
            decoration: BoxDecoration(
              color: isDub ? AppTheme.accentEmerald : Colors.white.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              badgeText,
              style: TextStyle(
                fontSize: 9.5,
                fontWeight: FontWeight.w800,
                color: isDub ? Colors.black : Colors.white,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
          ),
          Text(
            '$count judul',
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: isDub ? AppTheme.accentEmerald : AppTheme.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildResultsGrid(List<MediaItem> items) {
    return SliverPadding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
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
              showAudioLabel: true,
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => DetailScreen(item: item)),
              ),
            );
          },
          childCount: items.length,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final dubItems = _results.where((e) => e.isDubIndo).toList();
    final subItems = _results.where((e) => !e.isDubIndo).toList();
    final showDub = (_audioFilter == 'all' || _audioFilter == 'dub') && dubItems.isNotEmpty;
    final showSub = (_audioFilter == 'all' || _audioFilter == 'sub') && subItems.isNotEmpty;

    return Scaffold(
      backgroundColor: AppTheme.bgObsidian,
      appBar: AppBar(
        backgroundColor: AppTheme.bgObsidian,
        titleSpacing: 0,
        title: Container(
          height: 42,
          margin: const EdgeInsets.only(right: 16),
          decoration: BoxDecoration(
            color: AppTheme.surfaceCard,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: AppTheme.borderHairline),
          ),
          child: TextField(
            controller: _controller,
            autofocus: true,
            onChanged: _onChanged,
            textInputAction: TextInputAction.search,
            onSubmitted: _performSearch,
            style: const TextStyle(fontSize: 13.5, color: Colors.white),
            decoration: InputDecoration(
              hintText: 'Cari film, series, anime, atau dub indo...',
              hintStyle: const TextStyle(fontSize: 13, color: AppTheme.textMuted),
              border: InputBorder.none,
              prefixIcon: const Icon(Icons.search_rounded, color: AppTheme.textSecondary, size: 20),
              suffixIcon: _controller.text.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.close_rounded, color: AppTheme.textSecondary, size: 18),
                      onPressed: () {
                        _controller.clear();
                        _onChanged('');
                      },
                    )
                  : null,
              contentPadding: const EdgeInsets.symmetric(vertical: 10),
            ),
          ),
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Colors.white))
          : !_hasSearched
              ? const Center(
                  child: Text(
                    'Ketik judul film atau series untuk mulai mencari.',
                    style: TextStyle(fontSize: 13.5, color: AppTheme.textSecondary),
                  ),
                )
              : _results.isEmpty
                  ? const Center(
                      child: Text(
                        'Tidak ada hasil yang cocok.',
                        style: TextStyle(fontSize: 13.5, color: AppTheme.textSecondary),
                      ),
                    )
                  : Column(
                      children: [
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                          child: Row(
                            children: [
                              _buildFilterChip(
                                id: 'all',
                                label: 'Semua (${_results.length})',
                                activeBg: Colors.white,
                                activeFg: Colors.black,
                              ),
                              const SizedBox(width: 8),
                              _buildFilterChip(
                                id: 'dub',
                                label: 'Dub Indo (${dubItems.length})',
                                activeBg: AppTheme.accentEmerald,
                                activeFg: Colors.black,
                                dotColor: AppTheme.accentEmerald,
                              ),
                              const SizedBox(width: 8),
                              _buildFilterChip(
                                id: 'sub',
                                label: 'Sub Indo / Original (${subItems.length})',
                                activeBg: Colors.lightBlueAccent,
                                activeFg: Colors.black,
                                dotColor: Colors.lightBlueAccent,
                              ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: (!showDub && !showSub)
                              ? Center(
                                  child: Column(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        _audioFilter == 'dub'
                                            ? 'Tidak ada hasil Dubbing Indonesia.'
                                            : 'Tidak ada hasil Sub Indo / Original.',
                                        style: const TextStyle(
                                          fontSize: 13.5,
                                          color: AppTheme.textSecondary,
                                        ),
                                      ),
                                      const SizedBox(height: 10),
                                      TextButton(
                                        onPressed: () => setState(() => _audioFilter = 'all'),
                                        child: Text(
                                          'Tampilkan Semua (${_results.length})',
                                          style: const TextStyle(color: Colors.white),
                                        ),
                                      ),
                                    ],
                                  ),
                                )
                              : CustomScrollView(
                                  slivers: [
                                    if (showDub) ...[
                                      SliverToBoxAdapter(
                                        child: _buildSectionHeader(
                                          badgeText: 'DUB INDO',
                                          title: 'Audio Dubbing Indonesia',
                                          count: dubItems.length,
                                          isDub: true,
                                        ),
                                      ),
                                      _buildResultsGrid(dubItems),
                                    ],
                                    if (showSub) ...[
                                      SliverToBoxAdapter(
                                        child: _buildSectionHeader(
                                          badgeText: 'SUB INDO',
                                          title: 'Film & Series (Sub Indo / Original)',
                                          count: subItems.length,
                                          isDub: false,
                                        ),
                                      ),
                                      _buildResultsGrid(subItems),
                                    ],
                                    const SliverToBoxAdapter(child: SizedBox(height: 24)),
                                  ],
                                ),
                        ),
                      ],
                    ),
    );
  }
}
