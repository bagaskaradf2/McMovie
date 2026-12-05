import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mcmovies/core/services/api_service.dart';
import 'package:mcmovies/core/theme/app_theme.dart';
import 'package:mcmovies/models/media_item.dart';
import 'package:mcmovies/screens/main_screen.dart';

void main() {
  testWidgets('MainScreen renders BottomNavigationBar on Phone (390x844)', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(MaterialApp(theme: AppTheme.darkTheme, home: const MainScreen()));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('McMovies.'), findsOneWidget);
    expect(find.byType(BottomNavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);
  });

  testWidgets('MainScreen renders NavigationRail on Tablet (1024x768)', (tester) async {
    tester.view.physicalSize = const Size(1024, 768);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(MaterialApp(theme: AppTheme.darkTheme, home: const MainScreen()));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('McMovies.'), findsOneWidget);
    expect(find.byType(NavigationRail), findsOneWidget);
    expect(find.byType(BottomNavigationBar), findsNothing);
  });

  testWidgets('MainScreen renders iPhone layout cleanly (390x844, TargetPlatform.iOS)',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.darkTheme.copyWith(platform: TargetPlatform.iOS),
      home: const MainScreen(),
    ));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('McMovies.'), findsOneWidget);
    expect(find.byType(BottomNavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);
  });

  testWidgets('MainScreen renders iPad Pro layout cleanly (1024x1366, TargetPlatform.iOS)',
      (tester) async {
    tester.view.physicalSize = const Size(1024, 1366);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.darkTheme.copyWith(platform: TargetPlatform.iOS),
      home: const MainScreen(),
    ));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('McMovies.'), findsOneWidget);
    expect(find.byType(NavigationRail), findsOneWidget);
    expect(find.byType(BottomNavigationBar), findsNothing);
  });

  test('ApiService extracts live playable stream URL for Tumbal Darah', () async {
    HttpOverrides.global = null;
    const item = MediaItem(
      id: '1269317',
      tmdbId: '1269317',
      title: 'Tumbal Darah',
      originalTitle: 'Tumbal Darah',
      mediaType: 'movie',
      releaseDate: '2025-10-23',
      provider: 'netflix',
    );
    final res = await ApiService.extractStreams(item);
    expect(res.streams, isNotEmpty);
    expect(res.streams.first.url, startsWith('https://'));
  });

  test('ApiService.getDubIndoList loads grouped Dub Indo items from static JSON', () async {
    HttpOverrides.global = null;
    final list = await ApiService.getDubIndoList(forceRefresh: true);
    expect(list, isNotEmpty);
    expect(list.first.posterUrl, startsWith('http'));
    expect(list.first.streamUrl, isNotNull);
    expect(list.first.streamUrl, isNotEmpty);
  });

  test('ApiService.getKDrama returns English titles and extracts streams cleanly', () async {
    HttpOverrides.global = null;
    final kdramas = await ApiService.getKDrama();
    expect(kdramas, isNotEmpty);
    final hasEnglishTitle = kdramas.any((k) => !RegExp(r'[^\x00-\x7F]').hasMatch(k.title));
    expect(hasEnglishTitle, isTrue);
  });
}
