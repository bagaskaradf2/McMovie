import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class DeviceControlService {
  static const MethodChannel _channel = MethodChannel('com.mcmovies/device_control');

  static Future<void> setKeepScreenOn(bool enabled) async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('setKeepScreenOn', {'enabled': enabled});
    } catch (e) {
      debugPrint('DeviceControlService setKeepScreenOn error: $e');
    }
  }

  static Future<void> setBrightness(double brightness) async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('setBrightness', {
        'brightness': brightness.clamp(0.01, 1.0),
      });
    } catch (e) {
      debugPrint('DeviceControlService setBrightness error: $e');
    }
  }

  static Future<void> resetBrightness() async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('setBrightness', {'brightness': -1.0});
    } catch (e) {
      debugPrint('DeviceControlService resetBrightness error: $e');
    }
  }

  static Future<double> getBrightness() async {
    if (kIsWeb) return 0.5;
    try {
      final b = await _channel.invokeMethod<double>('getBrightness');
      return (b != null && b > 0) ? b.clamp(0.01, 1.0) : 0.5;
    } catch (_) {
      return 0.5;
    }
  }

  static Future<void> setVolume(double volume) async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('setVolume', {
        'volume': volume.clamp(0.0, 1.0),
      });
    } catch (e) {
      debugPrint('DeviceControlService setVolume error: $e');
    }
  }

  static Future<double> getVolume() async {
    if (kIsWeb) return 0.5;
    try {
      final v = await _channel.invokeMethod<double>('getVolume');
      return v?.clamp(0.0, 1.0) ?? 0.5;
    } catch (_) {
      return 0.5;
    }
  }
}
