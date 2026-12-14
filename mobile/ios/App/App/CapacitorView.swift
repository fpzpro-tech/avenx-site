import SwiftUI
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AvenxBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Capacitor affiche la page « Pas de connexion » (server.errorPath) pour TOUT échec de chargement,
/// y compris une navigation simplement annulée ou remplacée par une autre (redirection, lien ouvert
/// dans Safari…), alors que le réseau marche. On intercale un délégué qui ignore ces faux échecs
/// et ne montre la page hors ligne que pour une vraie erreur, avec son code pour le diagnostic.
class AvenxBridgeViewController: CAPBridgeViewController {
    private var navigationFilter: NavigationErrorFilter?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView = webView, let original = webView.navigationDelegate else { return }
        let filter = NavigationErrorFilter(original: original, errorURL: bridge?.config.errorPathURL)
        navigationFilter = filter
        webView.navigationDelegate = filter
    }
}

final class NavigationErrorFilter: NSObject, WKNavigationDelegate {
    private weak var original: WKNavigationDelegate?
    private let errorURL: URL?

    init(original: WKNavigationDelegate, errorURL: URL?) {
        self.original = original
        self.errorURL = errorURL
        super.init()
    }

    // Tout le reste (autorisation des domaines, fin de chargement…) part tel quel chez Capacitor.
    override func responds(to aSelector: Selector!) -> Bool {
        super.responds(to: aSelector) || (original?.responds(to: aSelector) ?? false)
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if let original = original, original.responds(to: aSelector) { return original }
        return super.forwardingTarget(for: aSelector)
    }

    /// Annulation ou chargement interrompu par une autre navigation : pas une panne de réseau.
    private func isHarmless(_ error: Error) -> Bool {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return true }
        // WebKitErrorFrameLoadInterruptedByPolicyChange (102) : lien ouvert hors de l'app, téléchargement…
        if ns.domain == "WebKitErrorDomain" && ns.code == 102 { return true }
        return false
    }

    private func showOffline(_ webView: WKWebView, _ error: Error) {
        let ns = error as NSError
        CAPLog.print("⚡️  AVENX: échec de chargement \(ns.domain) \(ns.code) \(ns.localizedDescription)")
        guard let errorURL = errorURL,
              var parts = URLComponents(url: errorURL, resolvingAgainstBaseURL: false) else { return }
        parts.queryItems = [URLQueryItem(name: "code", value: "\(ns.domain) \(ns.code)")]
        webView.load(URLRequest(url: parts.url ?? errorURL))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if isHarmless(error) { return }
        showOffline(webView, error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if isHarmless(error) { return }
        showOffline(webView, error)
    }
}
