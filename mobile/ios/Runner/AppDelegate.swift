import AVFoundation
import Flutter
import MediaPlayer
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate {
  private var initialBrightness: CGFloat?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)

    if let controller = window?.rootViewController as? FlutterViewController {
      let channel = FlutterMethodChannel(
        name: "com.mcmovies/device_control",
        binaryMessenger: controller.binaryMessenger
      )
      channel.setMethodCallHandler { [weak self] call, result in
        switch call.method {
        case "setKeepScreenOn":
          let args = call.arguments as? [String: Any]
          let enabled = (args?["enabled"] as? Bool) ?? false
          DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = enabled
          }
          result(nil)

        case "getBrightness":
          result(Double(UIScreen.main.brightness))

        case "setBrightness":
          let args = call.arguments as? [String: Any]
          let value = (args?["brightness"] as? Double) ?? -1.0
          DispatchQueue.main.async {
            if value < 0 {
              if let saved = self?.initialBrightness {
                UIScreen.main.brightness = saved
                self?.initialBrightness = nil
              }
            } else {
              if self?.initialBrightness == nil {
                self?.initialBrightness = UIScreen.main.brightness
              }
              UIScreen.main.brightness = CGFloat(min(max(value, 0.01), 1.0))
            }
          }
          result(nil)

        case "getVolume":
          let session = AVAudioSession.sharedInstance()
          try? session.setActive(true)
          result(Double(session.outputVolume))

        case "setVolume":
          let args = call.arguments as? [String: Any]
          let volume = Float(min(max((args?["volume"] as? Double) ?? 0.5, 0.0), 1.0))
          DispatchQueue.main.async {
            let volumeView = MPVolumeView(frame: .zero)
            if let slider = volumeView.subviews.first(where: { $0 is UISlider }) as? UISlider {
              DispatchQueue.main.asyncAfter(deadline: .now() + 0.01) {
                slider.value = volume
              }
            }
          }
          result(nil)

        default:
          result(FlutterMethodNotImplemented)
        }
      }
    }

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
