import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppTheme {
  static const Color bgBlack = Color(0xFF000000);
  static const Color bgObsidian = Color(0xFF0A0A0C);
  static const Color surfaceCard = Color(0xFF141418);
  static const Color surfaceElevated = Color(0xFF1C1C22);
  static const Color borderHairline = Color(0x1AFFFFFF);
  static const Color textPrimary = Color(0xFFFFFFFF);
  static const Color textSecondary = Color(0xFFA1A1AA);
  static const Color textMuted = Color(0xFF71717A);
  static const Color accentAmber = Color(0xFFFBBF24);
  static const Color accentEmerald = Color(0xFF10B981);
  static const Color accentRed = Color(0xFFEF4444);

  static ThemeData get darkTheme {
    final base = ThemeData.dark(useMaterial3: true);
    final poppinsText = GoogleFonts.poppinsTextTheme(base.textTheme).apply(
      bodyColor: textPrimary,
      displayColor: textPrimary,
    );

    return base.copyWith(
      scaffoldBackgroundColor: bgObsidian,
      canvasColor: bgObsidian,
      colorScheme: const ColorScheme.dark(
        primary: textPrimary,
        onPrimary: bgBlack,
        secondary: accentEmerald,
        surface: surfaceCard,
        onSurface: textPrimary,
      ),
      textTheme: poppinsText,
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        titleTextStyle: GoogleFonts.poppins(
          color: textPrimary,
          fontSize: 18,
          fontWeight: FontWeight.w700,
        ),
        iconTheme: const IconThemeData(color: textPrimary),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: surfaceElevated,
        contentTextStyle: GoogleFonts.poppins(
          color: textPrimary,
          fontSize: 13,
          fontWeight: FontWeight.w500,
        ),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: borderHairline),
        ),
      ),
    );
  }
}
