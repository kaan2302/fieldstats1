# iPhone-App (xtool)

Eine schlanke iOS-App, die die gehostete Website lädt (`startURL` in `Sources/FieldStats/FieldStatsApp.swift`).
Änderungen an der Website brauchen keine neue App-Version.

## Einmalig einrichten (MacBook)

1. Xcode aus dem App Store installieren und einmal öffnen (xtool nutzt dessen iOS-SDK).
2. xtool installieren: siehe https://github.com/xtool-org/xtool → «Installation (macOS)».
3. `xtool setup` – mit der Apple-ID anmelden.
4. iPhone per Kabel anschliessen, «Diesem Computer vertrauen» tippen und unter
   Einstellungen → Datenschutz & Sicherheit → **Entwicklermodus** einschalten.

## App aufs iPhone bringen

```bash
cd ios
xtool dev
```

Beim ersten Start auf dem iPhone: Einstellungen → Allgemein → VPN & Geräteverwaltung → Entwickler-App vertrauen.

Mit einer **kostenlosen Apple-ID** läuft die App 7 Tage, danach `xtool dev` erneut ausführen.
Mit dem **Apple Developer Program** (USD 99/Jahr) läuft sie ein Jahr; für TestFlight und den App Store braucht es dieses Konto.

## Anpassen

- Team / Adresse: `startURL` und `appHost` in `FieldStatsApp.swift`
- Name auf dem Home-Bildschirm: `CFBundleDisplayName` in `Info.plist`
- App-Symbol: `Resources/AppIcon.png` (1024 × 1024)
- Bundle-ID: `bundleID` in `xtool.yml`
