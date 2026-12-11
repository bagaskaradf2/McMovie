import '../core/constants/app_constants.dart';

class EpisodeItem {
  final int episodeNumber;
  final int seasonNumber;
  final String name;
  final String overview;
  final String stillUrl;
  final String? streamUrl;
  final String? directId;

  const EpisodeItem({
    required this.episodeNumber,
    this.seasonNumber = 1,
    required this.name,
    this.overview = '',
    this.stillUrl = '',
    this.streamUrl,
    this.directId,
  });

  factory EpisodeItem.fromTmdbJson(Map<String, dynamic> json, int seasonNum) {
    final still = json['still_path'] as String?;
    return EpisodeItem(
      episodeNumber: (json['episode_number'] as num?)?.toInt() ?? 1,
      seasonNumber: seasonNum,
      name: (json['name'] as String?)?.trim().isNotEmpty == true
          ? (json['name'] as String).trim()
          : 'Episode ${json['episode_number'] ?? 1}',
      overview: (json['overview'] as String?) ?? '',
      stillUrl: still != null && still.isNotEmpty
          ? '${AppConstants.tmdbImageBase}/w500$still'
          : '',
    );
  }
}

class StreamSource {
  final String id;
  final String label;
  final String url;
  final String type; // 'hls' | 'mp4'
  final String provider;
  final String? quality;
  final Map<String, String>? headers;

  const StreamSource({
    required this.id,
    required this.label,
    required this.url,
    required this.type,
    required this.provider,
    this.quality,
    this.headers,
  });
}

class SubtitleItem {
  final String label;
  final String url;
  final String lang;
  final double autoOffsetSec;

  const SubtitleItem({
    required this.label,
    required this.url,
    required this.lang,
    this.autoOffsetSec = 0.0,
  });
}

class IntroWindow {
  final int startSec;
  final int endSec;

  const IntroWindow({required this.startSec, required this.endSec});
}

class MediaItem {
  final String id;
  final String? tmdbId;
  final String? subTmdbId;
  final String title;
  final String originalTitle;
  final String mediaType; // 'movie' | 'tv'
  final String overview;
  final String posterUrl;
  final String backdropUrl;
  final String releaseDate;
  final double rating;
  final double popularity;
  final int voteCount;
  final String badge;
  final String provider;
  final bool isDubIndo;
  final String? streamUrl;
  final String? directWasabiUrl;
  final String? streamBackupUrl;
  final List<String> genres;
  final int runtimeMinutes;
  final int numberOfSeasons;
  final List<EpisodeItem> dubEpisodes;

  const MediaItem({
    required this.id,
    this.tmdbId,
    this.subTmdbId,
    required this.title,
    this.originalTitle = '',
    this.mediaType = 'movie',
    this.overview = '',
    this.posterUrl = '',
    this.backdropUrl = '',
    this.releaseDate = '',
    this.rating = 0.0,
    this.popularity = 0.0,
    this.voteCount = 0,
    this.badge = '',
    this.provider = 'tmdb',
    this.isDubIndo = false,
    this.streamUrl,
    this.directWasabiUrl,
    this.streamBackupUrl,
    this.genres = const [],
    this.runtimeMinutes = 0,
    this.numberOfSeasons = 1,
    this.dubEpisodes = const [],
  });

  bool get isSeries => mediaType == 'tv' || dubEpisodes.length > 1;
  String get year => releaseDate.length >= 4 ? releaseDate.substring(0, 4) : '';

  factory MediaItem.fromTmdbJson(
    Map<String, dynamic> json, {
    String? forcedType,
    String? badge,
    String? provider,
  }) {
    final mType = forcedType ??
        (json['media_type'] as String?) ??
        (json['first_air_date'] != null ? 'tv' : 'movie');
    final poster = (json['poster_path'] as String?) ?? '';
    final backdrop = (json['backdrop_path'] as String?) ?? '';
    final title =
        ((json['title'] ?? json['name'] ?? json['original_title'] ?? '') as String)
            .trim();
    final orig =
        ((json['original_title'] ?? json['original_name'] ?? title) as String).trim();
    final relDate =
        ((json['release_date'] ?? json['first_air_date'] ?? '') as String).trim();

    final genreList = <String>[];
    if (json['genres'] is List) {
      for (final g in json['genres'] as List) {
        if (g is Map && g['name'] != null) {
          genreList.add(g['name'].toString());
        }
      }
    }

    return MediaItem(
      id: (json['id'] ?? '').toString(),
      tmdbId: (json['id'] ?? '').toString(),
      title: title,
      originalTitle: orig,
      mediaType: mType == 'tv' ? 'tv' : 'movie',
      overview: ((json['overview'] ?? '') as String).trim(),
      posterUrl: poster.isNotEmpty
          ? (poster.startsWith('http')
              ? poster
              : '${AppConstants.tmdbImageBase}/w500$poster')
          : '',
      backdropUrl: backdrop.isNotEmpty
          ? (backdrop.startsWith('http')
              ? backdrop
              : '${AppConstants.tmdbImageBase}/w1280$backdrop')
          : (poster.isNotEmpty ? '${AppConstants.tmdbImageBase}/w780$poster' : ''),
      releaseDate: relDate,
      rating: (json['vote_average'] as num?)?.toDouble() ?? 0.0,
      popularity: (json['popularity'] as num?)?.toDouble() ?? 0.0,
      voteCount: (json['vote_count'] as num?)?.toInt() ?? 0,
      badge: badge ?? (mType == 'tv' ? 'Series' : 'Movie'),
      provider: provider ?? 'tmdb',
      genres: genreList,
      runtimeMinutes: (json['runtime'] as num?)?.toInt() ?? 0,
      numberOfSeasons: (json['number_of_seasons'] as num?)?.toInt() ?? 1,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'tmdbId': tmdbId,
        'title': title,
        'originalTitle': originalTitle,
        'mediaType': mediaType,
        'overview': overview,
        'posterUrl': posterUrl,
        'backdropUrl': backdropUrl,
        'releaseDate': releaseDate,
        'rating': rating,
        'badge': badge,
        'provider': provider,
        'isDubIndo': isDubIndo,
        'streamUrl': streamUrl,
        'directWasabiUrl': directWasabiUrl,
        'streamBackupUrl': streamBackupUrl,
      };

  factory MediaItem.fromStorageJson(Map<String, dynamic> json) {
    return MediaItem(
      id: (json['id'] ?? '').toString(),
      tmdbId: json['tmdbId']?.toString(),
      title: (json['title'] ?? '').toString(),
      originalTitle: (json['originalTitle'] ?? '').toString(),
      mediaType: (json['mediaType'] ?? 'movie').toString(),
      overview: (json['overview'] ?? '').toString(),
      posterUrl: (json['posterUrl'] ?? '').toString(),
      backdropUrl: (json['backdropUrl'] ?? '').toString(),
      releaseDate: (json['releaseDate'] ?? '').toString(),
      rating: (json['rating'] as num?)?.toDouble() ?? 0.0,
      badge: (json['badge'] ?? '').toString(),
      provider: (json['provider'] ?? 'tmdb').toString(),
      isDubIndo: json['isDubIndo'] == true,
      streamUrl: json['streamUrl']?.toString(),
      directWasabiUrl: json['directWasabiUrl']?.toString(),
      streamBackupUrl: json['streamBackupUrl']?.toString(),
    );
  }
}

class WatchHistoryEntry {
  final MediaItem item;
  final int positionSeconds;
  final int durationSeconds;
  final int season;
  final int episode;
  final String episodeTitle;
  final int updatedAtMs;

  const WatchHistoryEntry({
    required this.item,
    required this.positionSeconds,
    required this.durationSeconds,
    this.season = 1,
    this.episode = 1,
    this.episodeTitle = '',
    required this.updatedAtMs,
  });

  double get progress =>
      durationSeconds > 0 ? (positionSeconds / durationSeconds).clamp(0.0, 1.0) : 0.0;

  Map<String, dynamic> toJson() => {
        'item': item.toJson(),
        'positionSeconds': positionSeconds,
        'durationSeconds': durationSeconds,
        'season': season,
        'episode': episode,
        'episodeTitle': episodeTitle,
        'updatedAtMs': updatedAtMs,
      };

  factory WatchHistoryEntry.fromJson(Map<String, dynamic> json) {
    return WatchHistoryEntry(
      item: MediaItem.fromStorageJson(
        Map<String, dynamic>.from(json['item'] as Map),
      ),
      positionSeconds: (json['positionSeconds'] as num?)?.toInt() ?? 0,
      durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
      season: (json['season'] as num?)?.toInt() ?? 1,
      episode: (json['episode'] as num?)?.toInt() ?? 1,
      episodeTitle: (json['episodeTitle'] ?? '').toString(),
      updatedAtMs: (json['updatedAtMs'] as num?)?.toInt() ?? 0,
    );
  }
}
