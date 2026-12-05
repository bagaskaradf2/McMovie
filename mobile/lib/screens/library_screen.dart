import 'package:flutter/material.dart';
import '../core/services/storage_service.dart';
import '../core/theme/app_theme.dart';
import '../models/media_item.dart';
import '../widgets/media_card.dart';
import 'detail_screen.dart';
import 'player_screen.dart';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key});

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  List<MediaItem> _watchlist = [];
  List<WatchHistoryEntry> _history = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _loadData();
  }

  Future<void> _loadData() async {
    final res = await Future.wait([
      StorageService.getWatchlist(),
      StorageService.getHistory(),
    ]);
    if (mounted) {
      setState(() {
        _watchlist = res[0] as List<MediaItem>;
        _history = res[1] as List<WatchHistoryEntry>;
        _loading = false;
      });
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.bgObsidian,
      appBar: AppBar(
        backgroundColor: AppTheme.bgObsidian,
        title: const Text('Koleksi Saya'),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: Colors.white,
          labelColor: Colors.white,
          unselectedLabelColor: AppTheme.textSecondary,
          tabs: [
            Tab(text: 'Watchlist (${_watchlist.length})'),
            Tab(text: 'Riwayat (${_history.length})'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Colors.white))
          : TabBarView(
              controller: _tabController,
              children: [
                _watchlist.isEmpty
                    ? const Center(
                        child: Text(
                          'Watchlist masih kosong.',
                          style: TextStyle(color: AppTheme.textSecondary),
                        ),
                      )
                    : GridView.builder(
                        padding: const EdgeInsets.all(16),
                        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 155,
                          childAspectRatio: 0.54,
                          crossAxisSpacing: 12,
                          mainAxisSpacing: 16,
                        ),
                        itemCount: _watchlist.length,
                        itemBuilder: (_, idx) {
                          final item = _watchlist[idx];
                          return MediaCard(
                            item: item,
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => DetailScreen(item: item)),
                            ).then((_) => _loadData()),
                          );
                        },
                      ),
                _history.isEmpty
                    ? const Center(
                        child: Text(
                          'Belum ada riwayat tontonan.',
                          style: TextStyle(color: AppTheme.textSecondary),
                        ),
                      )
                    : GridView.builder(
                        padding: const EdgeInsets.all(16),
                        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 250,
                          childAspectRatio: 1.25,
                          crossAxisSpacing: 12,
                          mainAxisSpacing: 16,
                        ),
                        itemCount: _history.length,
                        itemBuilder: (_, idx) {
                          final entry = _history[idx];
                          return MediaCard(
                            item: entry.item,
                            landscape: true,
                            progress: entry.progress,
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => PlayerScreen(
                                  item: entry.item,
                                  season: entry.season,
                                  episode: entry.episode,
                                  startPositionSeconds: entry.positionSeconds,
                                ),
                              ),
                            ).then((_) => _loadData()),
                          );
                        },
                      ),
              ],
            ),
    );
  }
}
