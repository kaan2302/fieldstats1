// swift-tools-version: 6.0
// iPhone-App für die Kader-App. Gebaut mit xtool (https://github.com/xtool-org/xtool), ohne Xcode-Projekt.
import PackageDescription

let package = Package(
    name: "FieldStats",
    platforms: [.iOS(.v17)],
    products: [
        // xtool bündelt eine Library zur App
        .library(name: "FieldStats", targets: ["FieldStats"]),
    ],
    targets: [
        .target(name: "FieldStats"),
    ],
    swiftLanguageModes: [.v5]
)
