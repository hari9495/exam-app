import Capacitor
import CryptoKit
import DeviceCheck
import Foundation
import OriginGuard
import WebKit

/// Answer 3347 (b): the phone's own key in the Secure Enclave (never exportable), attested with App Attest. Every
/// call first checks the page asking is ours (OriginGuard). Goes into the Xcode app target (with the OriginGuard package).
@objc(DeviceKeyPlugin)
public class DeviceKeyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceKeyPlugin"
    public let jsName = "DeviceKey"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "publicKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sign", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "refreshProof", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installId", returnType: CAPPluginReturnPromise),
    ]
    private let tag = "yx-device-key"

    private func fromOurPage(_ call: CAPPluginCall, then work: @escaping () -> Void) {
        DispatchQueue.main.async {
            let app = self.getConfig().getString("appOrigin") ?? ""
            guard OriginGuard.allowed(page: self.bridge?.webView?.url, appOrigin: app, localOrigin: "capacitor://localhost") else {
                call.reject("This page may not use the phone key.", "ORIGIN_REFUSED")
                return
            }
            work()
        }
    }

    /// The key's dataRepresentation is an opaque Secure Enclave handle (useless off this phone), kept in the Keychain.
    private func key() throws -> SecureEnclave.P256.Signing.PrivateKey {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: tag, kSecReturnData as String: true]
        var item: CFTypeRef?
        if SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let data = item as? Data {
            return try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: data)
        }
        let k = try SecureEnclave.P256.Signing.PrivateKey()
        let add: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: tag, kSecValueData as String: k.dataRepresentation, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        SecItemAdd(add as CFDictionary, nil)
        return k
    }

    private func signB64(_ message: String) throws -> String {
        try key().signature(for: Data(message.utf8)).derRepresentation.base64EncodedString()
    }

    @objc func publicKey(_ call: CAPPluginCall) {
        fromOurPage(call) {
            do {
                let k = try self.key()
                let spki = k.publicKey.derRepresentation.base64EncodedString()
                let challenge = call.getString("challenge") ?? ""
                #if DEBUG
                call.resolve(["publicKey": spki, "attestationKind": "dev", "attestation": "simulator"])
                #else
                let service = DCAppAttestService.shared
                guard service.isSupported else { call.reject("This phone cannot attest the app.", "ATTEST_UNSUPPORTED"); return }
                service.generateKey { keyId, err in
                    guard let keyId, err == nil else { call.reject("App Attest failed.", "ATTEST_FAILED"); return }
                    // The attestation binds this phone key: its hash with the server's challenge.
                    let clientData = Data(SHA256.hash(data: Data("\(challenge).\(spki)".utf8)))
                    service.attestKey(keyId, clientDataHash: clientData) { att, err in
                        guard let att, err == nil else { call.reject("App Attest failed.", "ATTEST_FAILED"); return }
                        call.resolve(["publicKey": spki, "attestationKind": "appattest", "attestation": "\(keyId).\(att.base64EncodedString())"])
                    }
                }
                #endif
            } catch { call.reject("The phone key could not be made.", "KEY_FAILED") }
        }
    }

    @objc func sign(_ call: CAPPluginCall) {
        fromOurPage(call) {
            do { call.resolve(["signature": try self.signB64(call.getString("message") ?? "")]) } catch { call.reject("The phone could not sign.", "SIGN_FAILED") }
        }
    }

    /// Signs the refresh cookie's hash and the time; the HttpOnly cookie never reaches the page.
    @objc func refreshProof(_ call: CAPPluginCall) {
        fromOurPage(call) {
            let api = URL(string: self.getConfig().getString("apiOrigin") ?? "")?.host ?? ""
            WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
                guard let c = cookies.first(where: { $0.name == "refresh_token" && (api == $0.domain || api.hasSuffix("." + $0.domain.trimmingCharacters(in: CharacterSet(charactersIn: ".")))) }) else {
                    call.resolve(["signature": NSNull()])
                    return
                }
                let token = c.value.removingPercentEncoding ?? c.value
                let hex = SHA256.hash(data: Data(token.utf8)).map { String(format: "%02x", $0) }.joined()
                let ts = Int(Date().timeIntervalSince1970)
                do { call.resolve(["signature": try self.signB64("yx-refresh-v1.\(hex).\(ts)"), "ts": ts]) } catch { call.reject("The phone could not sign.", "SIGN_FAILED") }
            }
        }
    }

    @objc func clock(_ call: CAPPluginCall) {
        fromOurPage(call) {
            var boot = timeval()
            var size = MemoryLayout<timeval>.stride
            sysctlbyname("kern.boottime", &boot, &size, nil, 0)
            call.resolve(["elapsedMs": Int(ProcessInfo.processInfo.systemUptime * 1000), "bootId": "\(boot.tv_sec).\(boot.tv_usec)"])
        }
    }

    @objc func installId(_ call: CAPPluginCall) {
        fromOurPage(call) {
            let d = UserDefaults.standard
            let id = d.string(forKey: "yx-install-id") ?? UUID().uuidString
            d.set(id, forKey: "yx-install-id")
            call.resolve(["installId": id])
        }
    }
}
