class AppConstants {
  static const String baseApiUrl = 'https://mc-movie-mu.vercel.app';
  static const String tmdbBaseUrl = 'https://api.themoviedb.org/3';
  static const String tmdbImageBase = 'https://image.tmdb.org/t/p';

  static const List<String> tmdbApiKeys = [
    '4e44d9029b1270a757cddc766a1bcb63',
    '2dca580c2a14b55200e784d157207b4d',
  ];

  static const Map<String, String> apiHeaders = {
    'Origin': baseApiUrl,
    'Referer': '$baseApiUrl/',
    'User-Agent': 'McMoviesAndroid/1.0',
  };

  static const List<Map<String, dynamic>> curatedNetflixIndoMonthly = [
    {'id': 1706004, 'media_type': 'movie', 'month': '2026-11', 'badge': 'Netflix Nov 2026'},
    {'id': 1415360, 'media_type': 'movie', 'month': '2026-11', 'badge': 'Netflix Nov 2026'},
    {'id': 1630865, 'media_type': 'movie', 'month': '2026-11', 'badge': 'Netflix Nov 2026'},
    {'id': 1269317, 'media_type': 'movie', 'month': '2026-11', 'badge': 'Netflix Nov 2026'},
    {'id': 811741, 'media_type': 'movie', 'month': '2026-10', 'badge': 'Netflix Okt 2026'},
    {'id': 1519340, 'media_type': 'movie', 'month': '2026-10', 'badge': 'Netflix Okt 2026'},
    {'id': 1574961, 'media_type': 'movie', 'month': '2026-10', 'badge': 'Netflix Okt 2026'},
    {'id': 1777082, 'media_type': 'movie', 'month': '2026-09', 'badge': 'Netflix Sep 2026'},
    {'id': 1773587, 'media_type': 'movie', 'month': '2026-09', 'badge': 'Netflix Sep 2026'},
    {'id': 1478484, 'media_type': 'movie', 'month': '2026-08', 'badge': 'Netflix Agu 2026'},
    {'id': 1616674, 'media_type': 'movie', 'month': '2026-07', 'badge': 'Netflix Jul 2026'},
    {'id': 1590613, 'media_type': 'movie', 'month': '2026-06', 'badge': 'Netflix Jun 2026'},
    {'id': 1571891, 'media_type': 'movie', 'month': '2026-06', 'badge': 'Netflix Jun 2026'},
    {'id': 1263904, 'media_type': 'movie', 'month': '2026-06', 'badge': 'Netflix Jun 2026'},
    {'id': 1589713, 'media_type': 'movie', 'month': '2026-05', 'badge': 'Netflix Mei 2026'},
    {'id': 1395111, 'media_type': 'movie', 'month': '2026-05', 'badge': 'Netflix Mei 2026'},
    {'id': 1393326, 'media_type': 'movie', 'month': '2026-04', 'badge': 'Netflix Apr 2026'},
  ];

  static const Set<int> excludedIndoIds = {
    338973,
    1616687,
    1475375,
    1523377,
    1306525,
    1698418,
  };

  static const List<Map<String, dynamic>> genres = [
    {'id': 28, 'name': 'Action'},
    {'id': 12, 'name': 'Adventure'},
    {'id': 16, 'name': 'Animation'},
    {'id': 35, 'name': 'Comedy'},
    {'id': 80, 'name': 'Crime'},
    {'id': 18, 'name': 'Drama'},
    {'id': 14, 'name': 'Fantasy'},
    {'id': 27, 'name': 'Horror'},
    {'id': 9648, 'name': 'Mystery'},
    {'id': 10749, 'name': 'Romance'},
    {'id': 878, 'name': 'Sci-Fi'},
    {'id': 53, 'name': 'Thriller'},
  ];

  static const List<int> mcuMovieIds = [
    1726, 1724, 10138, 10195, 1771, 24428, 68721, 76338, 100402, 118340,
    99861, 102899, 271110, 284052, 283995, 315635, 284053, 284054, 299536,
    363088, 299537, 299534, 429617, 497698, 566525, 524434, 634649, 453395,
    616037, 505642, 640146, 447365, 609681, 533535, 822119, 986056, 617126,
    969681,
  ];
}
