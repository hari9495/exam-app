// swift-tools-version:5.9
// Answer 3347 (1): the origin check of the iOS DeviceKey plugin, testable with `swift test` on the macOS runner.
import PackageDescription

let package = Package(
    name: "OriginGuard",
    products: [.library(name: "OriginGuard", targets: ["OriginGuard"])],
    targets: [
        .target(name: "OriginGuard"),
        .testTarget(name: "OriginGuardTests", dependencies: ["OriginGuard"]),
    ]
)
