import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/media_item.dart';

class SubtitlePrefs {
  final String fontId;
  final double fontSize;
  final int colorValue;
  final bool hasBackground;
  final bool hasStroke;
  final double posX;
  final double posY;
  final double offsetSec;

  const SubtitlePrefs({
    this.fontId = 'poppins',
    this.fontSize = 15.5,
    this.colorValue = 0xFFFFFFFF,
    this.hasBackground = true,
    this.hasStroke = true,
    this.posX = 0.5,
    this.posY = 0.84,
    this.offsetSec = 0.0,
  });

  SubtitlePrefs copyWith({
    String? fontId,
    double? fontSize,
    int? colorValue,
    bool? hasBackground,
    bool? hasStroke,
    double? posX,
    double? posY,
    double? offsetSec,
  }) {
    return SubtitlePrefs(
      fontId: fontId ?? this.fontId,
      fontSize: fontSize ?? this.fontSize,
      colorValue: colorValue ?? this.colorValue,
      hasBackground: hasBackground ?? this.hasBackground,
      hasStroke: hasStroke ?? this.hasStroke,
      posX: posX ?? this.posX,
      posY: posY ?? this.posY,
      offsetSec: offsetSec ?? this.offsetSec,
    );
  }

  Map<String, dynamic> toJson() => {
        'fontId': fontId,
        'fontSize': fontSize,
        'colorValue': colorValue,
        'hasBackground': hasBackground,
        'hasStroke': hasStroke,
        'posX': posX,
        'posY': posY,
        'offsetSec': offsetSec,
      };

  factory SubtitlePrefs.fromJson(Map<String, dynamic> json) {
    final fontRaw = (json['fontId'] ?? 'poppins').toString();
    final fontId = ['poppins', 'sans', 'serif', 'mono'].contains(fontRaw)
        ? fontRaw
        : 'poppins';
    final size = ((json['fontSize'] as num?)?.toDouble() ?? 15.5).clamp(11.0, 26.0);
    final colorVal = (json['colorValue'] as num?)?.toInt() ?? 0xFFFFFFFF;
    final hasBg = json['hasBackground'] != false;
    final hasStroke = json['hasStroke'] != false;
    final px = ((json['posX'] as num?)?.toDouble() ?? 0.5).clamp(0.15, 0.85);
    final py = ((json['posY'] as num?)?.toDouble() ?? 0.84).clamp(0.10, 0.90);
    final off = ((json['offsetSec'] as num?)?.toDouble() ?? 0.0).clamp(-15.0, 15.0);
    return SubtitlePrefs(
      fontId: fontId,
      fontSize: size,
      colorValue: colorVal,
      hasBackground: hasBg,
      hasStroke: hasStroke,
      posX: px,
      posY: py,
      offsetSec: (off * 10).roundToDouble() / 10.0,
    );
  }
}

class StorageService {
  static const String _watchlistKey = 'mcmovies_watchlist_v1';
  static const String _historyKey = 'mcmovies_history_v1';
  static const String _subPrefsKey = 'mcmovies_sub_prefs_v1';

  static Future<SubtitlePrefs> getSubtitlePrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_subPrefsKey);
    if (raw == null || raw.isEmpty) return const SubtitlePrefs();
    try {
      return SubtitlePrefs.fromJson(
        Map<String, dynamic>.from(jsonDecode(raw) as Map),
      );
    } catch (_) {
      return const SubtitlePrefs();
    }
  }

  static Future<void> saveSubtitlePrefs(SubtitlePrefs subPrefs) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_subPrefsKey, jsonEncode(subPrefs.toJson()));
  }

  static Future<List<MediaItem>> getWatchlist() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_watchlistKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .map((e) => MediaItem.fromStorageJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<bool> isWatchlisted(String id) async {
    final list = await getWatchlist();
    return list.any((e) => e.id == id);
  }

  static Future<List<MediaItem>> toggleWatchlist(MediaItem item) async {
    final prefs = await SharedPreferences.getInstance();
    final list = await getWatchlist();
    final idx = list.indexWhere((e) => e.id == item.id);
    if (idx >= 0) {
      list.removeAt(idx);
    } else {
      list.insert(0, item);
    }
    await prefs.setString(
      _watchlistKey,
      jsonEncode(list.map((e) => e.toJson()).toList()),
    );
    return list;
  }

  static Future<List<WatchHistoryEntry>> getHistory() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_historyKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .map((e) => WatchHistoryEntry.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> saveWatchProgress(WatchHistoryEntry entry) async {
    final prefs = await SharedPreferences.getInstance();
    final list = await getHistory();
    list.removeWhere((e) => e.item.id == entry.item.id);
    list.insert(0, entry);
    if (list.length > 30) {
      list.removeRange(30, list.length);
    }
    await prefs.setString(
      _historyKey,
      jsonEncode(list.map((e) => e.toJson()).toList()),
    );
  }

  static Future<void> removeHistoryItem(String id) async {
    final prefs = await SharedPreferences.getInstance();
    final list = await getHistory();
    list.removeWhere((e) => e.item.id == id);
    await prefs.setString(
      _historyKey,
      jsonEncode(list.map((e) => e.toJson()).toList()),
    );
  }
}
