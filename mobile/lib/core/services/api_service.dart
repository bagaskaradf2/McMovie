import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:pointycastle/export.dart' as pc;
import '../../models/media_item.dart';
import '../constants/app_constants.dart';

class ApiService {
  static int _tmdbKeyIndex = 0;
  static List<MediaItem>? _cachedDubIndo;

  static final RegExp _spamRegex = RegExp(
    r'\+?\d[\d\-\s]{7,}|1-888|1-800|ticket\s*\+|call\s*now|celebrity roast',
    caseSensitive: false,
  );

  static const List<String> _indoMonths = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];

  static String _todayIso() => DateTime.now().toIso8601String().substring(0, 10);

  static String _pastIso(int daysAgo) =>
      DateTime.now().subtract(Duration(days: daysAgo)).toIso8601String().substring(0, 10);

  static String formatIndoMonthBadge(String dateStr, {String fallback = 'ID'}) {
    if (dateStr.length < 7) return fallback;
    final year = dateStr.substring(0, 4);
    final monthIdx = int.tryParse(dateStr.substring(5, 7)) ?? 0;
    if (monthIdx < 1 || monthIdx > 12) return year.isNotEmpty ? year : fallback;
    return '${_indoMonths[monthIdx - 1]} $year';
  }

  static bool isBrokenHost(String? url) {
    if (url == null || url.isEmpty) return true;
    final lower = url.toLowerCase();
    return lower.contains('cdnsync.cloud') ||
        lower.contains('uvideoweb') ||
        lower.contains('hakunaymatata');
  }

  static bool _isCleanTmdbItem(Map<String, dynamic> raw, {bool allowUnreleased = false}) {
    final poster = (raw['poster_path'] as String?) ?? '';
    if (poster.isEmpty) return false;
    final title = ((raw['title'] ?? raw['name'] ?? '') as String).trim();
    if (title.isEmpty || _spamRegex.hasMatch(title)) return false;
    if (!allowUnreleased) {
      final rel = ((raw['release_date'] ?? raw['first_air_date'] ?? '') as String).trim();
      if (rel.isNotEmpty && rel.compareTo(_todayIso()) > 0) return false;
    }
    return true;
  }

  static Future<Map<String, dynamic>?> _tmdbGet(
    String endpoint, [
    Map<String, String>? params,
  ]) async {
    for (int attempt = 0; attempt < AppConstants.tmdbApiKeys.length; attempt++) {
      final key = AppConstants.tmdbApiKeys[
          (_tmdbKeyIndex + attempt) % AppConstants.tmdbApiKeys.length];
      final query = <String, String>{'api_key': key, ...?params};
      final uri = Uri.parse('${AppConstants.tmdbBaseUrl}$endpoint')
          .replace(queryParameters: query);
      try {
        final res = await http.get(uri).timeout(const Duration(seconds: 7));
        if (res.statusCode == 200) {
          return jsonDecode(res.body) as Map<String, dynamic>;
        }
        if (res.statusCode == 401 || res.statusCode == 429) {
          _tmdbKeyIndex++;
          continue;
        }
      } catch (e) {
        debugPrint('TMDB error $endpoint: $e');
      }
    }
    return null;
  }

  static Future<List<MediaItem>> getTrending({String timeWindow = 'week'}) async {
    final data = await _tmdbGet('/trending/all/$timeWindow', {'language': 'en-US'});
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => (r['media_type'] == 'movie' || r['media_type'] == 'tv') && _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, badge: 'Trending'))
        .toList();
  }

  static Future<List<MediaItem>> getNowPlaying2026({int page = 1}) async {
    final today = _todayIso();
    final year = DateTime.now().year;
    final data = await _tmdbGet('/discover/movie', {
      'primary_release_date.gte': '$year-01-01',
      'primary_release_date.lte': today,
      'sort_by': 'popularity.desc',
      'language': 'en-US',
      'page': '$page',
    });
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'movie', badge: 'Bioskop $year'))
        .toList();
  }

  static Future<List<MediaItem>> getPopularMovies({int page = 1}) async {
    final data = await _tmdbGet('/movie/popular', {'language': 'en-US', 'page': '$page'});
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'movie', badge: 'Populer'))
        .toList();
  }

  static Future<List<MediaItem>> getTopRatedMovies({int page = 1}) async {
    final data = await _tmdbGet('/movie/top_rated', {'language': 'en-US', 'page': '$page'});
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'movie', badge: 'Top Rated'))
        .toList();
  }

  static Future<List<MediaItem>> getMoviesByGenre(int genreId, {int page = 1}) async {
    final data = await _tmdbGet('/discover/movie', {
      'with_genres': '$genreId',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
      'page': '$page',
    });
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'movie'))
        .toList();
  }

  static Future<List<MediaItem>> getNetflixGlobalSeries({int page = 1}) async {
    final data = await _tmdbGet('/discover/tv', {
      'with_networks': '213',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
      'page': '$page',
    });
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'Netflix'))
        .toList();
  }

  static Future<List<MediaItem>> getPopularTV({int page = 1}) async {
    final data = await _tmdbGet('/tv/popular', {'language': 'en-US', 'page': '$page'});
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'Series'))
        .toList();
  }

  static Future<List<MediaItem>> getTopRatedTV({int page = 1}) async {
    final data = await _tmdbGet('/tv/top_rated', {'language': 'en-US', 'page': '$page'});
    final results = (data?['results'] as List?) ?? [];
    return results
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'Top Series'))
        .toList();
  }

  static Future<List<MediaItem>> getIndoNetflixLatest() async {
    final today = _todayIso();
    final minYear = '${DateTime.now().year - 1}';

    final curatedFutures = AppConstants.curatedNetflixIndoMonthly.map((entry) async {
      final d = await _tmdbGet('/${entry['media_type']}/${entry['id']}', {'language': 'id-ID'});
      if (d == null || d['id'] == null) return null;
      return {...d, '_curated': entry};
    });

    final results = await Future.wait([
      _tmdbGet('/discover/movie', {
        'with_origin_country': 'ID',
        'with_watch_providers': '8',
        'watch_region': 'ID',
        'primary_release_date.gte': '$minYear-01-01',
        'primary_release_date.lte': today,
        'sort_by': 'popularity.desc',
        'language': 'id-ID',
      }),
      _tmdbGet('/discover/movie', {
        'with_origin_country': 'ID',
        'with_watch_providers': '8',
        'watch_region': 'ID',
        'primary_release_date.gte': '$minYear-01-01',
        'primary_release_date.lte': today,
        'sort_by': 'primary_release_date.desc',
        'language': 'id-ID',
      }),
      _tmdbGet('/discover/tv', {
        'with_origin_country': 'ID',
        'with_watch_providers': '8',
        'watch_region': 'ID',
        'first_air_date.gte': '$minYear-01-01',
        'first_air_date.lte': today,
        'sort_by': 'first_air_date.desc',
        'language': 'id-ID',
      }),
      ...curatedFutures,
    ]);

    final seen = <String>{};
    final items = <Map<String, dynamic>>[];

    for (final raw in results.skip(3)) {
      if (raw == null || !_isCleanTmdbItem(raw)) continue;
      final meta = raw['_curated'] as Map<String, dynamic>;
      final mType = meta['media_type'] as String;
      final key = '${mType}_${raw['id']}';
      if (seen.contains(key)) continue;
      seen.add(key);
      items.add({
        'item': MediaItem.fromTmdbJson(
          raw,
          forcedType: mType,
          badge: meta['badge'] as String,
          provider: 'netflix',
        ),
        'month': meta['month'] as String,
      });
    }

    final discoverPairs = [
      (results[0]?['results'] as List?, 'movie'),
      (results[1]?['results'] as List?, 'movie'),
      (results[2]?['results'] as List?, 'tv'),
    ];
    for (final (list, mType) in discoverPairs) {
      for (final raw in (list ?? []).whereType<Map<String, dynamic>>()) {
        final id = (raw['id'] as num?)?.toInt() ?? 0;
        if (AppConstants.excludedIndoIds.contains(id)) continue;
        if (!_isCleanTmdbItem(raw)) continue;
        final vc = (raw['vote_count'] as num?)?.toInt() ?? 0;
        final pop = (raw['popularity'] as num?)?.toDouble() ?? 0.0;
        if (vc < 1 && pop < 1.5) continue;
        final key = '${mType}_$id';
        if (seen.contains(key)) continue;
        seen.add(key);
        final rel = ((raw['release_date'] ?? raw['first_air_date'] ?? '') as String);
        items.add({
          'item': MediaItem.fromTmdbJson(
            raw,
            forcedType: mType,
            badge: 'Netflix ${formatIndoMonthBadge(rel)}',
            provider: 'netflix',
          ),
          'month': rel.length >= 7 ? rel.substring(0, 7) : '2025-01',
        });
      }
    }

    items.sort((a, b) {
      final ma = a['month'] as String;
      final mb = b['month'] as String;
      if (mb != ma) return mb.compareTo(ma);
      return (b['item'] as MediaItem).popularity.compareTo((a['item'] as MediaItem).popularity);
    });

    return items.map((e) => e['item'] as MediaItem).toList();
  }

  static Future<List<MediaItem>> getIndoBioskopLatest() async {
    final today = _todayIso();
    final minYear = '${DateTime.now().year - 1}';
    final res = await Future.wait([
      _tmdbGet('/discover/movie', {
        'with_origin_country': 'ID',
        'primary_release_date.gte': _pastIso(240),
        'primary_release_date.lte': today,
        'sort_by': 'popularity.desc',
        'language': 'id-ID',
      }),
      _tmdbGet('/discover/movie', {
        'with_origin_country': 'ID',
        'primary_release_date.gte': '$minYear-01-01',
        'primary_release_date.lte': today,
        'sort_by': 'popularity.desc',
        'language': 'id-ID',
      }),
    ]);

    final seen = <int>{};
    final out = <MediaItem>[];
    for (final data in res) {
      for (final raw in ((data?['results'] as List?) ?? []).whereType<Map<String, dynamic>>()) {
        final id = (raw['id'] as num?)?.toInt() ?? 0;
        if (seen.contains(id) || AppConstants.excludedIndoIds.contains(id)) continue;
        if (!_isCleanTmdbItem(raw)) continue;
        if (((raw['vote_count'] as num?)?.toInt() ?? 0) < 1) continue;
        seen.add(id);
        final rel = (raw['release_date'] as String?) ?? '';
        out.add(MediaItem.fromTmdbJson(
          raw,
          forcedType: 'movie',
          badge: 'Bioskop ${formatIndoMonthBadge(rel)}',
        ));
      }
    }
    out.sort((a, b) {
      final ma = a.releaseDate.length >= 7 ? a.releaseDate.substring(0, 7) : '2025-01';
      final mb = b.releaseDate.length >= 7 ? b.releaseDate.substring(0, 7) : '2025-01';
      if (mb != ma) return mb.compareTo(ma);
      return b.popularity.compareTo(a.popularity);
    });
    return out;
  }

  static Future<List<MediaItem>> getIndoSeriesLatest() async {
    final today = _todayIso();
    final year = DateTime.now().year;
    final res = await Future.wait([
      _tmdbGet('/discover/tv', {
        'with_origin_country': 'ID',
        'first_air_date.gte': '$year-01-01',
        'first_air_date.lte': today,
        'sort_by': 'popularity.desc',
        'language': 'id-ID',
      }),
      _tmdbGet('/discover/tv', {
        'with_origin_country': 'ID',
        'first_air_date.gte': '${year - 1}-01-01',
        'first_air_date.lte': today,
        'sort_by': 'popularity.desc',
        'language': 'id-ID',
      }),
    ]);

    final seen = <int>{};
    final out = <MediaItem>[];
    for (final data in res) {
      for (final raw in ((data?['results'] as List?) ?? []).whereType<Map<String, dynamic>>()) {
        final id = (raw['id'] as num?)?.toInt() ?? 0;
        if (seen.contains(id) || AppConstants.excludedIndoIds.contains(id)) continue;
        if (!_isCleanTmdbItem(raw)) continue;
        if (((raw['vote_count'] as num?)?.toInt() ?? 0) < 1) continue;
        seen.add(id);
        final rel = (raw['first_air_date'] as String?) ?? '';
        out.add(MediaItem.fromTmdbJson(
          raw,
          forcedType: 'tv',
          badge: 'Series ${formatIndoMonthBadge(rel)}',
        ));
      }
    }
    out.sort((a, b) {
      final ma = a.releaseDate.length >= 7 ? a.releaseDate.substring(0, 7) : '2024-01';
      final mb = b.releaseDate.length >= 7 ? b.releaseDate.substring(0, 7) : '2024-01';
      if (mb != ma) return mb.compareTo(ma);
      return b.popularity.compareTo(a.popularity);
    });
    return out;
  }

  static Future<List<MediaItem>> getAnimeSeries() async {
    final data = await _tmdbGet('/discover/tv', {
      'with_genres': '16',
      'with_original_language': 'ja',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
    });
    return ((data?['results'] as List?) ?? [])
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'Anime'))
        .toList();
  }

  static Future<List<MediaItem>> getAnimeMovies() async {
    final data = await _tmdbGet('/discover/movie', {
      'with_genres': '16',
      'with_original_language': 'ja',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
    });
    return ((data?['results'] as List?) ?? [])
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'movie', badge: 'Anime Movie'))
        .toList();
  }

  static Future<List<MediaItem>> getKDrama() async {
    final data = await _tmdbGet('/discover/tv', {
      'with_origin_country': 'KR',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
    });
    return ((data?['results'] as List?) ?? [])
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'K-Drama'))
        .toList();
  }

  static Future<List<MediaItem>> getCDrama() async {
    final data = await _tmdbGet('/discover/tv', {
      'with_origin_country': 'CN',
      'sort_by': 'popularity.desc',
      'language': 'en-US',
    });
    return ((data?['results'] as List?) ?? [])
        .whereType<Map<String, dynamic>>()
        .where((r) => _isCleanTmdbItem(r))
        .map((r) => MediaItem.fromTmdbJson(r, forcedType: 'tv', badge: 'C-Drama'))
        .toList();
  }

  static Future<List<MediaItem>> getMarvelCollection() async {
    final futures = AppConstants.mcuMovieIds.map((id) async {
      final d = await _tmdbGet('/movie/$id', {'language': 'en-US'});
      if (d == null || d['id'] == null || !_isCleanTmdbItem(d)) return null;
      return MediaItem.fromTmdbJson(d, forcedType: 'movie', badge: 'Marvel');
    });
    final res = await Future.wait(futures);
    final list = res.whereType<MediaItem>().toList();
    list.sort((a, b) => b.releaseDate.compareTo(a.releaseDate));
    const endgameEncore = MediaItem(
      id: 'cx_indomax_2026_avengers-endgame-encore',
      tmdbId: null,
      subTmdbId: '299534',
      title: 'Avengers: Endgame Encore',
      originalTitle: 'Avengers: Endgame Encore',
      mediaType: 'movie',
      overview:
          'Avengers: Endgame Encore (2026) — Edisi rilis ulang bioskop September 2026 berdurasi 185 menit dengan tambahan adegan eksklusif menuju Avengers: Doomsday.',
      posterUrl: '${AppConstants.tmdbImageBase}/w500/jtDv3lCnST0fZRvdYFwR5CVwK2x.jpg',
      backdropUrl: '${AppConstants.tmdbImageBase}/w1280/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg',
      releaseDate: '2026-09-23',
      rating: 8.4,
      badge: 'Encore 2026',
      provider: 'indomax',
      runtimeMinutes: 185,
      genres: ['Action', 'Adventure', 'Sci-Fi'],
    );
    return [endgameEncore, ...list];
  }

  static Future<MediaItem?> getDetails(String id, String mediaType) async {
    final type = mediaType == 'tv' ? 'tv' : 'movie';
    final d = await _tmdbGet('/$type/$id', {'language': 'en-US'});
    if (d == null || d['id'] == null) return null;
    return MediaItem.fromTmdbJson(d, forcedType: type);
  }

  static Future<List<EpisodeItem>> getSeasonEpisodes(String tvId, int seasonNumber) async {
    final d = await _tmdbGet('/tv/$tvId/season/$seasonNumber', {'language': 'en-US'});
    final eps = (d?['episodes'] as List?) ?? [];
    return eps
        .whereType<Map<String, dynamic>>()
        .map((e) => EpisodeItem.fromTmdbJson(e, seasonNumber))
        .toList();
  }

  static Future<dynamic> _fetchStaticJson(String filename) async {
    try {
      final uri = Uri.parse('${AppConstants.baseApiUrl}/data/$filename');
      final res = await http.get(uri, headers: AppConstants.apiHeaders).timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        return jsonDecode(res.body);
      }
    } catch (e) {
      debugPrint('Static JSON error $filename: $e');
    }
    return null;
  }

  static String _cleanDubTitle(String raw) {
    var c = raw.replaceAll(RegExp(r'[\u200B-\u200D\uFEFF\u2060]'), '');
    c = c.replaceAll(
      RegExp(r'\b(dub\s*indo(?:nesia)?|dubbing\s*indo+nesia|indo+\s*dub|sub\s*indo|bahasa\s*indo+nesia|dubb\s*indo+nesia|by\s*@\S+)\b', caseSensitive: false),
      '',
    );
    c = c.replaceAll(RegExp(r'\[\s*(1080p|720p|480p|hd|web-dl|blu\s*ray|remastered)\s*\]', caseSensitive: false), '');
    c = c.replaceAll(RegExp(r'\b(1080p|720p|480p|hd|web-dl|blu\s*ray|remastered|full\s*movie)\b', caseSensitive: false), '');
    c = c.replaceAll(RegExp(r'^[\-_–—:.,\s]+|[\-_–—:.,\s]+$'), '');
    c = c.replaceAll(RegExp(r'\s+'), ' ').trim();
    return c.isNotEmpty ? c : raw;
  }

  static String _extractDubSeriesBase(String raw) {
    var s = raw.replaceAll(RegExp(r'[\u200B-\u200D\uFEFF\u2060]'), '');
    s = s.replaceAll(RegExp(r'\[[^\]]*\]'), ' ');
    s = s.replaceAll(RegExp(r'\(\s*(?:s\d{1,2}|season\s*\d+|musim\s*\d+|book[^)]*|dub[^)]*|bahasa[^)]*|\d{4}|\s*)\)', caseSensitive: false), ' ');
    s = s.replaceAll(RegExp(r'\s*[-–—|:]?\s*\b(?:s\d{1,2}\s*[-.]?\s*e\d{1,3}|s\d{1,2}\b|season\s*\d+|musim\s*\d+|episode\b|eps\.?\b|ep\.?\s*\d+|bagian\s*\d+|part\s*\d+|vol\.?\s*\d+)[\s\S]*$', caseSensitive: false), '');
    s = s.replaceAll(RegExp(r'\s*[-–—|:]?\s*\b(?:dub\s*indo(?:nesia)?|dubbing\s*(?:bahasa\s*)?indo(?:nesia)?|dubb\s*indo(?:nesia)?|indo+\s*dub|bahasa\s*indo(?:nesia)?|dub\s*malay|sub\s*indo|jalur\s*audio)\b[\s\S]*$', caseSensitive: false), '');
    s = s.replaceAll(RegExp(r'\s*[-–—#]\s*\d{1,3}\s*$'), '');
    s = s.replaceAll(RegExp(r'\b(1080p|720p|480p|hd|web-dl|bluray|blu\s*ray|remastered|tamat|end|complete[d]?|full\s*movie|pilot|rtv)\b', caseSensitive: false), ' ');
    s = s.replaceAll(RegExp(r'''^['"`\-_–—:.,|/\s]+|['"`\-_–—:.,|/\s]+$'''), '').replaceAll(RegExp(r'\s+'), ' ').trim();
    final lower = s.toLowerCase();
    if (lower.startsWith('spongebob')) return 'SpongeBob SquarePants';
    if (lower.startsWith('avatar the legend of aang')) return 'Avatar: The Last Airbender';
    if (lower.startsWith('the legend of korra')) return 'The Legend of Korra';
    if (lower.startsWith('courage')) return 'Courage the Cowardly Dog';
    if (lower.startsWith('we bare bears')) return 'We Bare Bears';
    if (lower.startsWith('cars toon')) return "Cars Toon: Mater's Tall Tales";
    if (lower.startsWith('kera sakti')) return 'Journey to the West';
    if (lower.startsWith('ksatria baja hitam rx')) return 'Kamen Rider Black RX';
    if (lower.startsWith('omar')) return 'Omar';
    if (lower.startsWith('squid game, the challenge') || lower.startsWith('squid game the challenge')) {
      return 'Squid Game: The Challenge';
    }
    if (lower.startsWith('marvel ultimate spider')) return 'Ultimate Spider-Man';
    if (lower.startsWith('transformers prime')) return 'Transformers: Prime';
    return s;
  }

  static Future<String?> _resolveDubPlayableUrl(String rawUrl) async {
    if (isBrokenHost(rawUrl)) return null;
    if (rawUrl.contains('files.indodub.my.id/redirect.php')) {
      try {
        final req = http.Request('GET', Uri.parse(rawUrl));
        req.headers['Range'] = 'bytes=0-10';
        req.headers['User-Agent'] = AppConstants.apiHeaders['User-Agent']!;
        final streamed = await req.send().timeout(const Duration(seconds: 7));
        final ct = (streamed.headers['content-type'] ?? '').toLowerCase();
        final finalUrl = streamed.request?.url.toString() ?? '';
        await streamed.stream.drain<void>().catchError((_) {});
        if (streamed.statusCode >= 200 &&
            streamed.statusCode < 400 &&
            finalUrl.isNotEmpty &&
            !isBrokenHost(finalUrl) &&
            (ct.contains('video') ||
                finalUrl.contains('wasabisys.com') ||
                finalUrl.contains('workers.dev'))) {
          return finalUrl;
        }
        return null;
      } catch (_) {
        return null;
      }
    }
    return rawUrl;
  }

  /// Fast static JSON Dub Indo loader (identical to Web dubIndoService.js!)
  static Future<List<MediaItem>> getDubIndoList({bool forceRefresh = false}) async {
    if (!forceRefresh && _cachedDubIndo != null && _cachedDubIndo!.isNotEmpty) {
      return _cachedDubIndo!;
    }
    try {
      final fetched = await Future.wait([
        _fetchStaticJson('top.json'),
        _fetchStaticJson('netflix.json'),
        _fetchStaticJson('disney.json'),
        _fetchStaticJson('series.json'),
        _fetchStaticJson('stream_sources.json'),
        _fetchStaticJson('dub_tmdb_map.json'),
        _fetchStaticJson('dub_series_tmdb_map.json'),
      ]);

      final sources = (fetched[4] is Map)
          ? Map<String, dynamic>.from(fetched[4] as Map)
          : <String, dynamic>{};
      final tmdbMap = (fetched[5] is Map)
          ? Map<String, dynamic>.from(fetched[5] as Map)
          : <String, dynamic>{};
      final seriesTmdbMap = (fetched[6] is Map)
          ? Map<String, dynamic>.from(fetched[6] as Map)
          : <String, dynamic>{};

      final moviesOut = <MediaItem>[];
      final seenMovieKeys = <String>{};

      for (final rawArr in [fetched[0], fetched[1], fetched[2]]) {
        if (rawArr is! List) continue;
        for (final item in rawArr.whereType<Map<String, dynamic>>()) {
          final rawId = (item['id'] ?? item['url'] ?? '').toString();
          if (rawId.isEmpty) continue;
          final rawStream = (sources[rawId] ?? sources[item['url']?.toString() ?? ''])?.toString();
          if (rawStream == null || isBrokenHost(rawStream)) continue;

          final mapEntry = tmdbMap[rawId] is Map
              ? Map<String, dynamic>.from(tmdbMap[rawId] as Map)
              : null;
          final posterPath = mapEntry?['poster_path']?.toString() ?? '';
          if (posterPath.isEmpty) continue;

          final title = (mapEntry?['title']?.toString().isNotEmpty == true)
              ? mapEntry!['title'].toString()
              : _cleanDubTitle((item['title'] ?? '').toString());
          final key = title.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
          if (key.isEmpty || seenMovieKeys.contains(key)) continue;
          seenMovieKeys.add(key);

          final fullPoster = posterPath.startsWith('http')
              ? posterPath
              : '${AppConstants.tmdbImageBase}/w342$posterPath';
          final backdropPath = mapEntry?['backdrop_path']?.toString() ?? '';
          final fullBackdrop = backdropPath.isNotEmpty
              ? (backdropPath.startsWith('http')
                  ? backdropPath
                  : '${AppConstants.tmdbImageBase}/w780$backdropPath')
              : fullPoster;

          moviesOut.add(MediaItem(
            id: 'dub_$rawId',
            tmdbId: mapEntry?['tmdbId']?.toString(),
            title: title,
            originalTitle: title,
            mediaType: 'movie',
            overview: (mapEntry?['overview'] ?? 'Film audio dubbing Bahasa Indonesia kualitas HD.').toString(),
            posterUrl: fullPoster,
            backdropUrl: fullBackdrop,
            releaseDate: (mapEntry?['year'] ?? '2024').toString(),
            rating: double.tryParse((mapEntry?['vote_average'] ?? '8.4').toString()) ?? 8.4,
            badge: 'Dub Indo',
            provider: 'dubindo',
            isDubIndo: true,
            streamUrl: rawStream,
          ));
        }
      }

      final seriesGroups = <String, List<Map<String, dynamic>>>{};
      if (fetched[3] is List) {
        for (final item in (fetched[3] as List).whereType<Map<String, dynamic>>()) {
          final rawId = (item['id'] ?? item['url'] ?? '').toString();
          if (rawId.isEmpty) continue;
          final rawStream = (sources[rawId] ?? sources[item['url']?.toString() ?? ''])?.toString();
          if (rawStream == null || isBrokenHost(rawStream)) continue;
          final rawTitle = (item['title'] ?? '').toString();
          final base = _extractDubSeriesBase(rawTitle);
          if (base.length < 2) continue;
          final key = base.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
          if (key.isEmpty) continue;
          seriesGroups.putIfAbsent(key, () => []).add({
            ...item,
            '_base': base,
            '_stream': rawStream,
            '_rawId': rawId,
          });
        }
      }

      final seriesOut = <MediaItem>[];
      seriesGroups.forEach((normKey, list) {
        final first = list.first;
        final baseTitle = first['_base'] as String;
        final sMap = (seriesTmdbMap[normKey] ??
                seriesTmdbMap[baseTitle] ??
                seriesTmdbMap[baseTitle.toLowerCase()]) as Map?;
        final posterPath = sMap?['poster_path']?.toString() ?? '';
        final fallbackThumb = (first['thumbnail'] ?? '')
            .toString()
            .replaceAll('https://stream.dubbindo.site/', 'https://ik.imagekit.io/uvideo/')
            .replaceAll('http://stream.dubbindo.site/', 'https://ik.imagekit.io/uvideo/');
        final fullPoster = posterPath.isNotEmpty
            ? (posterPath.startsWith('http')
                ? posterPath
                : '${AppConstants.tmdbImageBase}/w342$posterPath')
            : fallbackThumb;
        if (fullPoster.isEmpty) return;

        final backdropPath = sMap?['backdrop_path']?.toString() ?? '';
        final fullBackdrop = backdropPath.isNotEmpty
            ? (backdropPath.startsWith('http')
                ? backdropPath
                : '${AppConstants.tmdbImageBase}/w780$backdropPath')
            : fullPoster;

        final eps = <EpisodeItem>[];
        for (int i = 0; i < list.length; i++) {
          final e = list[i];
          eps.add(EpisodeItem(
            episodeNumber: i + 1,
            name: _cleanDubTitle((e['title'] ?? 'Episode ${i + 1}').toString()),
            stillUrl: fullPoster,
            streamUrl: e['_stream'] as String,
            directId: e['_rawId'] as String,
          ));
        }

        seriesOut.add(MediaItem(
          id: 'dub_series_${first['_rawId']}',
          tmdbId: sMap?['tmdbId']?.toString(),
          title: (sMap?['title']?.toString().isNotEmpty == true)
              ? sMap!['title'].toString()
              : baseTitle,
          originalTitle: baseTitle,
          mediaType: 'tv',
          overview: (sMap?['overview'] ?? 'Serial audio dubbing Bahasa Indonesia (${eps.length} episode).').toString(),
          posterUrl: fullPoster,
          backdropUrl: fullBackdrop,
          releaseDate: (sMap?['year'] ?? '2024').toString(),
          rating: double.tryParse((sMap?['vote_average'] ?? '8.5').toString()) ?? 8.5,
          badge: 'Dub Indo • ${eps.length} Eps',
          provider: 'dubindo',
          isDubIndo: true,
          streamUrl: eps.first.streamUrl,
          dubEpisodes: eps,
        ));
      });

      final combined = [...moviesOut, ...seriesOut];
      _cachedDubIndo = combined;
      return combined;
    } catch (e) {
      debugPrint('getDubIndoList error: $e');
      return [];
    }
  }

  static Future<List<MediaItem>> getLatestUpdates() async {
    try {
      final uri = Uri.parse('${AppConstants.baseApiUrl}/api/cloudx-feed');
      final res = await http.get(uri, headers: AppConstants.apiHeaders).timeout(const Duration(seconds: 10));
      if (res.statusCode != 200) return [];
      final data = jsonDecode(res.body);
      final list = (data is Map ? (data['items'] ?? []) : data) as List;
      return list.whereType<Map<String, dynamic>>().map((raw) {
        final poster = (raw['poster'] ?? raw['poster_path'] ?? '').toString();
        final fullPoster = poster.startsWith('http')
            ? poster
            : (poster.startsWith('/') ? '${AppConstants.tmdbImageBase}/w500$poster' : '');
        return MediaItem(
          id: (raw['tmdbId'] ?? raw['id'] ?? raw['title']).toString(),
          tmdbId: raw['tmdbId']?.toString(),
          title: (raw['title'] ?? '').toString(),
          mediaType: raw['type'] == 'tv' ? 'tv' : 'movie',
          posterUrl: fullPoster,
          backdropUrl: fullPoster,
          releaseDate: (raw['year'] ?? '').toString(),
          rating: double.tryParse((raw['rating'] ?? '0').toString()) ?? 0.0,
          badge: (raw['providerLabel'] ?? raw['provider'] ?? 'Update').toString(),
          provider: (raw['provider'] ?? 'cloudx').toString(),
        );
      }).where((m) => m.title.isNotEmpty && m.posterUrl.isNotEmpty).toList();
    } catch (e) {
      debugPrint('CloudX feed error: $e');
      return [];
    }
  }

  static bool _editDistLeq1(String a, String b) {
    if (a == b) return true;
    if ((a.length - b.length).abs() > 1) return false;
    int i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a.codeUnitAt(i) == b.codeUnitAt(j)) {
        i++;
        j++;
      } else {
        edits++;
        if (edits > 1) return false;
        if (a.length > b.length) {
          i++;
        } else if (b.length > a.length) {
          j++;
        } else {
          i++;
          j++;
        }
      }
    }
    if (i < a.length || j < b.length) edits++;
    return edits <= 1;
  }

  static bool _fuzzyMatches(String title, String query) {
    final hay = title.toLowerCase();
    final q = query
        .toLowerCase()
        .replaceAll(
          RegExp(r'\b(encore|extended|imax|remastered|sub\s*indo|dub\s*indo)\b'),
          ' ',
        )
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (q.isEmpty) return false;
    if (hay.contains(q)) return true;
    final qTokens = q
        .replaceAll(RegExp(r'[^a-z0-9\s]'), ' ')
        .split(RegExp(r'\s+'))
        .where((s) => s.isNotEmpty)
        .toList();
    final tTokens = hay
        .replaceAll(RegExp(r'[^a-z0-9\s]'), ' ')
        .split(RegExp(r'\s+'))
        .where((s) => s.isNotEmpty)
        .toList();
    if (qTokens.isEmpty || tTokens.isEmpty) return false;
    int hits = 0;
    for (final qt in qTokens) {
      if (tTokens.any(
        (tt) => tt.contains(qt) || (qt.length >= 5 && tt.length >= 5 && _editDistLeq1(qt, tt)),
      )) {
        hits++;
      }
    }
    return hits == qTokens.length;
  }

  static Future<List<MediaItem>> _searchLiveCloudX(String query) async {
    try {
      final uri = Uri.parse('${AppConstants.baseApiUrl}/api/cloudx-search')
          .replace(queryParameters: {'q': query});
      final res = await http
          .get(uri, headers: AppConstants.apiHeaders)
          .timeout(const Duration(seconds: 7));
      if (res.statusCode != 200) return [];
      final data = jsonDecode(res.body);
      final items = (data is Map ? (data['items'] ?? []) : []) as List;
      return items.whereType<Map<String, dynamic>>().map((raw) {
        final poster = (raw['poster_path'] ?? raw['poster'] ?? '').toString();
        final backdrop = (raw['backdrop_path'] ?? poster).toString();
        final fullPoster = poster.startsWith('http')
            ? poster
            : (poster.startsWith('/') ? '${AppConstants.tmdbImageBase}/w500$poster' : '');
        final fullBackdrop = backdrop.startsWith('http')
            ? backdrop
            : (backdrop.startsWith('/') ? '${AppConstants.tmdbImageBase}/w1280$backdrop' : fullPoster);
        final isCustom = raw['isCustomEdition'] == true;
        return MediaItem(
          id: (raw['id'] ?? raw['title']).toString(),
          tmdbId: isCustom ? null : raw['tmdbId']?.toString(),
          subTmdbId: raw['baseTmdbId']?.toString(),
          title: (raw['title'] ?? '').toString(),
          originalTitle: (raw['original_title'] ?? raw['title'] ?? '').toString(),
          mediaType: raw['media_type'] == 'tv' ? 'tv' : 'movie',
          overview: (raw['overview'] ?? '').toString(),
          posterUrl: fullPoster,
          backdropUrl: fullBackdrop,
          releaseDate: (raw['release_date'] ?? raw['year'] ?? '').toString(),
          rating: double.tryParse((raw['vote_average'] ?? '8.0').toString()) ?? 8.0,
          badge: (raw['badge'] ?? 'Sub Indo').toString(),
          provider: (raw['provider'] ?? 'indomax').toString(),
        );
      }).where((m) => m.title.isNotEmpty && m.posterUrl.isNotEmpty).toList();
    } catch (_) {
      return [];
    }
  }

  static Future<List<MediaItem>> searchAll(String query) async {
    final q = query.trim();
    if (q.isEmpty) return [];
    final results = await Future.wait([
      _tmdbGet('/search/multi', {'query': q, 'language': 'en-US'}),
      getDubIndoList(),
      _searchLiveCloudX(q),
    ]);

    var tmdbData = results[0] as Map<String, dynamic>?;
    final dubAll = results[1] as List<MediaItem>;
    final liveCx = results[2] as List<MediaItem>;

    List<MediaItem> parseTmdb(Map<String, dynamic>? d) {
      return ((d?['results'] as List?) ?? [])
          .whereType<Map<String, dynamic>>()
          .where((r) =>
              (r['media_type'] == 'movie' || r['media_type'] == 'tv') &&
              _isCleanTmdbItem(r, allowUnreleased: true))
          .map((r) => MediaItem.fromTmdbJson(r))
          .toList();
    }

    var tmdbItems = parseTmdb(tmdbData);
    if (tmdbItems.isEmpty) {
      final stripped = q
          .replaceAll(
            RegExp(r'\b(encore|extended|imax|remastered|sub\s*indo|dub\s*indo)\b', caseSensitive: false),
            ' ',
          )
          .replaceAll(RegExp(r'\s+'), ' ')
          .trim();
      final firstWord = stripped.split(' ').first;
      final fbQuery = stripped.isNotEmpty && stripped.toLowerCase() != q.toLowerCase()
          ? stripped
          : (firstWord.length >= 3 ? firstWord : '');
      if (fbQuery.isNotEmpty) {
        final fbData = await _tmdbGet('/search/multi', {'query': fbQuery, 'language': 'en-US'});
        tmdbItems = parseTmdb(fbData);
      }
    }

    final dubMatches = dubAll.where((d) => _fuzzyMatches(d.title, q)).take(16).toList();

    final seenSub = <String>{};
    final subOut = <MediaItem>[];
    for (final item in [...liveCx, ...tmdbItems]) {
      final key =
          '${item.title.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '')}_${item.year}';
      if (seenSub.add(key)) {
        subOut.add(item);
      }
    }

    return [...dubMatches, ...subOut];
  }

  static String _decryptVidrockToken(String rawB64Url) {
    var normalized = rawB64Url.replaceAll('-', '+').replaceAll('_', '/');
    while (normalized.length % 4 != 0) {
      normalized += '=';
    }
    final bytes = base64Decode(normalized);
    if (bytes.length < 28) {
      throw const FormatException('Vidrock ciphertext too short');
    }
    const hexKey =
        '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f';
    final keyBytes = Uint8List(hexKey.length ~/ 2);
    for (int i = 0; i < keyBytes.length; i++) {
      keyBytes[i] = int.parse(hexKey.substring(i * 2, i * 2 + 2), radix: 16);
    }
    final iv = bytes.sublist(0, 12);
    final payload = bytes.sublist(12);
    final cipher = pc.GCMBlockCipher(pc.AESEngine())
      ..init(
        false,
        pc.AEADParameters(
          pc.KeyParameter(keyBytes),
          128,
          iv,
          Uint8List(0),
        ),
      );
    final plain = cipher.process(payload);
    return utf8.decode(plain);
  }

  static Future<List<StreamSource>> _extractFromVidrock(
    String? tmdbId, {
    required bool isSeries,
    int season = 1,
    int episode = 1,
  }) async {
    if (tmdbId == null || !RegExp(r'^\d+$').hasMatch(tmdbId)) return [];
    const ua =
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
    try {
      final apiUrl = isSeries
          ? 'https://vidrock.net/api/tv/$tmdbId/$season/$episode'
          : 'https://vidrock.net/api/movie/$tmdbId';
      final res = await http
          .get(
            Uri.parse(apiUrl),
            headers: {'User-Agent': ua, 'Referer': 'https://vidrock.net/'},
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode != 200) return [];
      final decodedJson = jsonDecode(res.body);
      if (decodedJson is! Map) return [];

      final candidates = <({
        String srv,
        String url,
        String type,
        String lang,
        bool isRegionalDub,
        int rank,
      })>[];
      const rankMap = {'Astra': 5, 'Nova': 4, 'Lyra': 3, 'Elara': 2, 'Vega': 1};

      for (final entry in decodedJson.entries) {
        final srv = entry.key.toString();
        final val = entry.value;
        if (val is! Map || val['url'] is! String) continue;
        String decUrl;
        try {
          decUrl = _decryptVidrockToken(val['url'] as String);
        } catch (_) {
          continue;
        }
        if (!decUrl.startsWith('http') || decUrl.contains('cdn2.ngcloud.app')) {
          continue;
        }
        final lang = (val['language'] ?? 'Original').toString().trim();
        final isRegional = RegExp(
          r'\b(hindi|tamil|telugu|malayalam|kannada|bengali|punjabi|marathi)\b',
          caseSensitive: false,
        ).hasMatch(lang);
        final rawType = (val['type'] ?? 'hls').toString().toLowerCase();
        candidates.add((
          srv: srv,
          url: decUrl,
          type: (rawType == 'mp4' && !decUrl.contains('.m3u8')) ? 'mp4' : 'hls',
          lang: lang,
          isRegionalDub: isRegional,
          rank: rankMap[srv] ?? 0,
        ));
      }

      candidates.sort((a, b) {
        if (a.isRegionalDub != b.isRegionalDub) return a.isRegionalDub ? 1 : -1;
        return b.rank.compareTo(a.rank);
      });

      final results = <StreamSource>[];
      for (final c in candidates.take(4)) {
        try {
          final check = await http
              .get(
                Uri.parse(c.url),
                headers: {
                  'User-Agent': ua,
                  'Referer': 'https://vidrock.net/',
                  'Origin': 'https://vidrock.net',
                },
              )
              .timeout(const Duration(seconds: 3));
          if (check.statusCode != 200) continue;
          if (c.type == 'hls' && !check.body.trimLeft().startsWith('#EXTM3U')) {
            continue;
          }
          results.add(StreamSource(
            id: 'vidrock_client_${c.srv.toLowerCase()}',
            label: 'Global ${c.srv} (${c.lang})',
            url: c.url,
            type: c.type,
            provider: 'vidrock',
            quality: 'HD',
            headers: const {
              'User-Agent': ua,
              'Referer': 'https://vidrock.net/',
              'Origin': 'https://vidrock.net',
            },
          ));
        } catch (_) {
          // Skip failing mirror
        }
      }
      return results;
    } catch (e) {
      debugPrint('vidrock extract error: $e');
      return [];
    }
  }

  static Future<StreamSource?> _extractFromVixSrc(
    String? tmdbId, {
    required bool isSeries,
    int season = 1,
    int episode = 1,
  }) async {
    if (tmdbId == null || !RegExp(r'^\d+$').hasMatch(tmdbId)) return null;
    const ua =
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
    try {
      final apiUrl = isSeries
          ? 'https://vixsrc.to/api/tv/$tmdbId/$season/$episode?lang=en'
          : 'https://vixsrc.to/api/movie/$tmdbId?lang=en';
      final res = await http
          .get(
            Uri.parse(apiUrl),
            headers: {'User-Agent': ua, 'Referer': 'https://vixsrc.to/'},
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode != 200) return null;
      final data = jsonDecode(res.body);
      if (data is! Map || data['src'] is! String) return null;

      final rawSrc = data['src'] as String;
      final embedUrl =
          rawSrc.startsWith('http') ? rawSrc : 'https://vixsrc.to$rawSrc';
      final embedRes = await http
          .get(
            Uri.parse(embedUrl),
            headers: {'User-Agent': ua, 'Referer': 'https://vixsrc.to/'},
          )
          .timeout(const Duration(seconds: 5));
      if (embedRes.statusCode != 200) return null;

      final html = embedRes.body;
      final idx = html.indexOf('window.masterPlaylist');
      if (idx == -1) return null;

      final end = (idx + 700) <= html.length ? idx + 700 : html.length;
      final blk = html.substring(idx, end);
      final urlMatch =
          RegExp(r'''url:\s*['"]([^'"]+)['"]''').firstMatch(blk);
      final tokMatch =
          RegExp(r'''['"]token['"]:\s*['"]([^'"]+)['"]''').firstMatch(blk);
      final expMatch =
          RegExp(r'''['"]expires['"]:\s*['"]([^'"]+)['"]''').firstMatch(blk);
      if (urlMatch == null || tokMatch == null || expMatch == null) {
        return null;
      }

      final canFhd = RegExp(
        r'window\.canPlayFHD\s*=\s*true',
        caseSensitive: false,
      ).hasMatch(blk);
      final baseUri = Uri.parse(urlMatch.group(1)!);
      final qp = Map<String, String>.from(baseUri.queryParameters);
      qp['token'] = tokMatch.group(1)!;
      qp['expires'] = expMatch.group(1)!;
      if (canFhd) {
        qp['h'] = '1';
      }
      final masterUri = baseUri.replace(queryParameters: qp);

      return StreamSource(
        id: 'vixsrc_global',
        label: 'Global HD (Native)',
        url: masterUri.toString(),
        type: 'hls',
        provider: 'vixsrc',
        quality: canFhd ? '1080p' : '720p',
        headers: {
          'User-Agent': ua,
          'Referer': embedUrl,
        },
      );
    } catch (e) {
      debugPrint('vixsrc extract error: $e');
      return null;
    }
  }

  static Future<({List<StreamSource> streams, List<SubtitleItem> subtitles})> extractStreams(
    MediaItem item, {
    int season = 1,
    int episode = 1,
    String? episodeStreamUrl,
  }) async {
    final sources = <StreamSource>[];
    final subtitles = <SubtitleItem>[];

    final Future<StreamSource?> vixFuture = !item.isDubIndo
        ? _extractFromVixSrc(
            item.tmdbId,
            isSeries: item.isSeries,
            season: season,
            episode: episode,
          )
        : Future<StreamSource?>.value(null);

    final Future<List<StreamSource>> vidrockFuture = !item.isDubIndo
        ? _extractFromVidrock(
            item.tmdbId,
            isSeries: item.isSeries,
            season: season,
            episode: episode,
          )
        : Future<List<StreamSource>>.value(const []);

    // Resolve Dub Indo direct URLs (validating 302 redirects on files.indodub.my.id)
    final directCandidates = [
      if (episodeStreamUrl != null) ('dub_ep_$episode', 'Dub Indo Direct (HD)', episodeStreamUrl),
      if (item.directWasabiUrl != null) ('dub_wasabi', 'Dub Indo Direct (HD)', item.directWasabiUrl!),
      if (item.streamUrl != null)
        ('direct_stream', item.isDubIndo ? 'Dub Indo Mirror' : 'Direct Stream HD', item.streamUrl!),
    ];
    for (final (sid, sLabel, rawUrl) in directCandidates) {
      final resolved = await _resolveDubPlayableUrl(rawUrl);
      if (resolved != null && !sources.any((s) => s.url == resolved)) {
        sources.add(StreamSource(
          id: sid,
          label: sLabel,
          url: resolved,
          type: resolved.contains('.m3u8') ? 'hls' : 'mp4',
          provider: item.isDubIndo ? 'dubindo' : item.provider,
          quality: 'HD',
        ));
      }
    }

    // Ensure English title when title has non-ASCII (Korean/Japanese/Chinese) so CloudX mirrors match!
    var searchTitle = item.title;
    var origTitle = item.originalTitle;
    if (RegExp(r'[^\x00-\x7F]').hasMatch(searchTitle) &&
        item.tmdbId != null &&
        RegExp(r'^\d+$').hasMatch(item.tmdbId!)) {
      final enDetails = await getDetails(item.tmdbId!, item.isSeries ? 'tv' : 'movie');
      if (enDetails != null && enDetails.title.isNotEmpty) {
        searchTitle = enDetails.title;
        if (enDetails.originalTitle.isNotEmpty) origTitle = enDetails.originalTitle;
      }
    }

    try {
      final qp = <String, String>{
        'title': searchTitle,
        if (origTitle.isNotEmpty) 'originalTitle': origTitle,
        if (item.year.isNotEmpty) 'year': item.year,
        'type': item.isSeries ? 'tv' : 'movie',
        if (item.tmdbId != null && RegExp(r'^\d+$').hasMatch(item.tmdbId!)) 'tmdbId': item.tmdbId!,
        if (item.subTmdbId != null && RegExp(r'^\d+$').hasMatch(item.subTmdbId!))
          'subTmdbId': item.subTmdbId!,
        if (item.isSeries) ...{'season': '$season', 'episode': '$episode'},
        if (item.provider.isNotEmpty && item.provider != 'tmdb') 'provider': item.provider,
      };
      final uri = Uri.parse('${AppConstants.baseApiUrl}/api/extract').replace(queryParameters: qp);
      final res = await http.get(uri, headers: AppConstants.apiHeaders).timeout(const Duration(seconds: 15));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final rawStreams = (data['streams'] as List?) ?? [];
        for (int i = 0; i < rawStreams.length; i++) {
          final s = rawStreams[i];
          if (s is! Map) continue;
          var url = (s['url'] ?? '').toString().trim();
          if (url.isEmpty || isBrokenHost(url)) continue;
          if (url.startsWith('/')) {
            url = '${AppConstants.baseApiUrl}$url';
          }
          final prov = (s['providerLabel'] ?? s['provider'] ?? 'Server ${i + 1}').toString();
          final quality = (s['quality'] ?? 'HD').toString();
          sources.add(StreamSource(
            id: 'ext_$i',
            label: '$prov ($quality)',
            url: url,
            type: (s['type'] == 'mp4' && !url.contains('.m3u8')) ? 'mp4' : 'hls',
            provider: (s['provider'] ?? 'cloudx').toString(),
            quality: quality,
          ));
        }

        final rawSubs = (data['subtitles'] as List?) ?? [];
        for (final sub in rawSubs) {
          if (sub is! Map) continue;
          var subUrl = (sub['url'] ?? '').toString().trim();
          if (subUrl.isEmpty) continue;
          if (subUrl.startsWith('/')) subUrl = '${AppConstants.baseApiUrl}$subUrl';
          subtitles.add(SubtitleItem(
            label: (sub['label'] ?? sub['lang'] ?? 'Indonesia').toString(),
            url: subUrl,
            lang: (sub['lang'] ?? 'id').toString(),
            autoOffsetSec: double.tryParse((sub['autoOffsetSec'] ?? '0').toString()) ?? 0.0,
          ));
        }
      }
    } catch (e) {
      debugPrint('extractStreams error: $e');
    }

    final vidrockSources = await vidrockFuture;
    for (final vs in vidrockSources) {
      if (!sources.any((s) => s.provider == 'vidrock' && s.label == vs.label) &&
          !sources.any((s) => s.url == vs.url)) {
        sources.add(vs);
      }
    }

    final vixSource = await vixFuture;
    if (vixSource != null && !sources.any((s) => s.provider == 'vixsrc')) {
      sources.add(vixSource);
    }

    return (streams: sources, subtitles: subtitles);
  }

  static Future<List<({String label, int height, int bandwidth, String url})>>
      fetchHlsQualityVariants(
    String masterUrl, {
    Map<String, String>? headers,
  }) async {
    try {
      final res = await http
          .get(Uri.parse(masterUrl), headers: headers ?? AppConstants.apiHeaders)
          .timeout(const Duration(seconds: 4));
      if (res.statusCode != 200) return [];
      final text = res.body;
      if (!text.trimLeft().startsWith('#EXTM3U') ||
          !text.contains('#EXT-X-STREAM-INF')) {
        return [];
      }
      // Separate audio-track playlists (e.g. VixSrc) should remain Auto so audio never drops
      if (text.contains('TYPE=AUDIO')) {
        return [];
      }

      final baseUri = res.request?.url ?? Uri.parse(masterUrl);
      final lines = text.split(RegExp(r'\r?\n'));
      final variants =
          <({String label, int height, int bandwidth, String url})>[];
      final seenLabels = <String>{};

      for (int i = 0; i < lines.length; i++) {
        final line = lines[i].trim();
        if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
        String? nextUrl;
        for (int j = i + 1; j < lines.length; j++) {
          final cand = lines[j].trim();
          if (cand.isEmpty) continue;
          if (!cand.startsWith('#')) {
            nextUrl = cand;
          }
          break;
        }
        if (nextUrl == null) continue;

        final resMatch =
            RegExp(r'RESOLUTION=(\d+)x(\d+)', caseSensitive: false)
                .firstMatch(line);
        final bwMatch =
            RegExp(r'BANDWIDTH=(\d+)', caseSensitive: false).firstMatch(line);
        final height =
            resMatch != null ? int.tryParse(resMatch.group(2)!) ?? 0 : 0;
        final bw = bwMatch != null ? int.tryParse(bwMatch.group(1)!) ?? 0 : 0;
        final label = height > 0
            ? '${height}p'
            : bw > 0
                ? '${(bw / 1000).round()} kbps'
                : 'HD';
        if (seenLabels.contains(label)) continue;
        seenLabels.add(label);

        final resolvedUrl = baseUri.resolve(nextUrl).toString();
        variants.add((
          label: label,
          height: height,
          bandwidth: bw,
          url: resolvedUrl,
        ));
      }

      variants.sort((a, b) {
        final cmpH = b.height.compareTo(a.height);
        return cmpH != 0 ? cmpH : b.bandwidth.compareTo(a.bandwidth);
      });
      return variants;
    } catch (_) {
      return [];
    }
  }

  static Future<String?> fetchVttText(String url) async {
    try {
      final res = await http
          .get(Uri.parse(url), headers: AppConstants.apiHeaders)
          .timeout(const Duration(seconds: 6));
      if (res.statusCode == 200 && res.body.trim().isNotEmpty) {
        return res.body;
      }
    } catch (_) {}
    return null;
  }

  static Future<IntroWindow?> getIntroWindow(
    String? tmdbId, {
    bool isSeries = false,
    int season = 1,
    int episode = 1,
  }) async {
    if (tmdbId == null || !RegExp(r'^\d+$').hasMatch(tmdbId)) return null;
    try {
      final qp = <String, String>{
        'tmdbId': tmdbId,
        'type': isSeries ? 'tv' : 'movie',
        if (isSeries) ...{'season': '$season', 'episode': '$episode'},
      };
      final uri = Uri.parse('${AppConstants.baseApiUrl}/api/intro').replace(queryParameters: qp);
      final res = await http.get(uri, headers: AppConstants.apiHeaders).timeout(const Duration(seconds: 5));
      if (res.statusCode != 200) return null;
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      final start = (data['start_sec'] as num?)?.toInt();
      final end = (data['end_sec'] as num?)?.toInt();
      if (start != null && end != null && end > start) {
        return IntroWindow(startSec: start, endSec: end);
      }
    } catch (_) {}
    return null;
  }
}
