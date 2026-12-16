import UIKit

/// Answer 3347 (MASVS-PLATFORM): the app-switcher snapshot never shows the screen; a blur covers the window while the
/// app is not active. Installed once from AppDelegate: `PrivacySnapshot.install(on: window)`.
enum PrivacySnapshot {
    private static let tag = 0x5958 // "YX"

    static func install(on window: UIWindow?) {
        let center = NotificationCenter.default
        center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in
            guard let window, window.viewWithTag(tag) == nil else { return }
            let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
            blur.frame = window.bounds
            blur.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            blur.tag = tag
            window.addSubview(blur)
        }
        center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            window?.viewWithTag(tag)?.removeFromSuperview()
        }
    }
}
