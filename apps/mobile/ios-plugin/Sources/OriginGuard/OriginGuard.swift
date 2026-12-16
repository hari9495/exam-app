import Foundation

/// Answer 3347 (1): the DeviceKey plugin answers only a page of our own origin (or the app's bundled offline page).
public enum OriginGuard {
    static func origin(of url: URL?) -> String? {
        guard let url, let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let scheme = c.scheme?.lowercased(), let host = c.host?.lowercased(), !host.isEmpty,
              c.user == nil, c.password == nil else { return nil }
        let defaultPort = c.port == nil || (scheme == "https" && c.port == 443) || (scheme == "http" && c.port == 80)
        return "\(scheme)://\(host)" + (defaultPort ? "" : ":\(c.port!)")
    }

    public static func allowed(page: URL?, appOrigin: String, localOrigin: String) -> Bool {
        guard let p = origin(of: page) else { return false }
        if let app = origin(of: URL(string: appOrigin)), app.hasPrefix("https://"), p == app { return true }
        if let local = origin(of: URL(string: localOrigin)), p == local { return true }
        return false
    }
}
