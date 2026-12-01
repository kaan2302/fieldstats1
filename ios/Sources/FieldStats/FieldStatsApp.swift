// Die App lädt die gehostete Kader-App (GitHub Pages) in einer Web-Ansicht.
// Jede Änderung an der Website ist dadurch sofort auch in der App – ohne neue App-Version.
import SafariServices
import SwiftUI
import WebKit

/// Adresse der Website. Für ein anderes Team `?team=<id>` anpassen.
let startURL = URL(string: "https://kaan2302.github.io/fieldstats1/?team=sc-binningen")!
let appHost = "kaan2302.github.io"
let background = UIColor(red: 8 / 255, green: 12 / 255, blue: 24 / 255, alpha: 1) // #080c18 wie die Website

@main
struct FieldStatsApp: App {
    var body: some Scene {
        WindowGroup {
            WebView(url: startURL)
                .ignoresSafeArea()
                .background(Color(background))
                .preferredColorScheme(.dark)
        }
    }
}

struct WebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // Login und Einstellungen bleiben gespeichert
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = background
        web.scrollView.backgroundColor = background
        web.scrollView.contentInsetAdjustmentBehavior = .never // die Website berücksichtigt den Notch selbst
        // Nach unten ziehen = neu laden
        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addTarget(context.coordinator, action: #selector(Coordinator.reload(_:)), for: .valueChanged)
        web.scrollView.refreshControl = refresh
        context.coordinator.web = web
        web.load(URLRequest(url: url))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        weak var web: WKWebView?

        @objc func reload(_ sender: UIRefreshControl) {
            web?.reload()
            sender.endRefreshing()
        }

        /// Fremde Seiten (Stripe, E-Mail, Links in Texten) öffnen ausserhalb der App.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url else { return .cancel }
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "mailto" || scheme == "tel" {
                await UIApplication.shared.open(url)
                return .cancel
            }
            let isOwn = url.host == appHost || url.host?.hasSuffix(".supabase.co") == true
                || ["about", "blob", "data"].contains(scheme)
            if isOwn || action.targetFrame?.isMainFrame == false { return .allow }
            openOutside(url)
            return .cancel
        }

        /// target="_blank" (z. B. Stripe-Zahlung) → ausserhalb der App öffnen
        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for action: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = action.request.url { openOutside(url) }
            return nil
        }

        /// Bestätigungsdialoge der Website (confirm/alert) als iOS-Dialog
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
            await withCheckedContinuation { done in
                let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
                alert.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in done.resume(returning: false) })
                alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume(returning: true) })
                if let top = topController() { top.present(alert, animated: true) } else { done.resume(returning: false) }
            }
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
            await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
                let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
                alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume() })
                if let top = topController() { top.present(alert, animated: true) } else { done.resume() }
            }
        }

        /// Ohne Internet: kurze Meldung statt weisser Seite
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            let html = """
            <html><body style="background:#080c18;color:#fff;font:17px -apple-system;display:grid;place-items:center;height:100vh;margin:0;text-align:center">
            <div><p style="font-size:40px;margin:0">⚽</p><p>Keine Verbindung zum Internet.</p><p style="opacity:.6">Nach unten ziehen, um neu zu laden.</p></div></body></html>
            """
            webView.loadHTMLString(html, baseURL: startURL)
        }

        private func openOutside(_ url: URL) {
            guard ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { return UIApplication.shared.open(url) }
            topController()?.present(SFSafariViewController(url: url), animated: true)
        }

        private func topController() -> UIViewController? {
            let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene
            var top = scene?.keyWindow?.rootViewController
            while let next = top?.presentedViewController { top = next }
            return top
        }
    }
}
