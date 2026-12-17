import XCTest
@testable import OriginGuard

/// Answer 3347 (1): a page from another origin cannot call the DeviceKey plugin.
final class OriginGuardTests: XCTestCase {
    private func ok(_ s: String?) -> Bool {
        OriginGuard.allowed(page: s.flatMap(URL.init(string:)), appOrigin: "https://app.example.test", localOrigin: "capacitor://localhost")
    }

    func testOurPagesOnly() {
        XCTAssertTrue(ok("https://app.example.test/yx/home"))
        XCTAssertTrue(ok("https://APP.example.test:443/yx"))
        XCTAssertTrue(ok("capacitor://localhost/offline.html"))
        XCTAssertFalse(ok("https://evil.example.test/yx"))
        XCTAssertFalse(ok("https://app.example.test.evil.test/yx"))
        XCTAssertFalse(ok("http://app.example.test/yx"))
        XCTAssertFalse(ok("https://app.example.test:8443/yx"))
        XCTAssertFalse(ok("https://user@app.example.test/yx"))
        XCTAssertFalse(ok("about:blank"))
        XCTAssertFalse(ok(nil))
        XCTAssertFalse(OriginGuard.allowed(page: URL(string: "http://app.example.test/"), appOrigin: "http://app.example.test", localOrigin: "capacitor://localhost"))
    }
}
