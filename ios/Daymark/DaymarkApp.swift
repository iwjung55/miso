import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var browser: DaymarkBrowser? { window?.rootViewController as? DaymarkBrowser }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        let base = Bundle.main.object(forInfoDictionaryKey: "DaymarkURL") as? String ?? ""
        if let site = DaymarkSite(base) {
            window.rootViewController = DaymarkBrowser(site: site)
        } else {
            let label = UILabel()
            label.numberOfLines = 0
            label.textAlignment = .center
            label.backgroundColor = .systemBackground
            label.text = "Set DaymarkURL in Info.plist to your\ntrusted HTTPS address ending in /."
            let controller = UIViewController()
            controller.view = label
            window.rootViewController = controller
        }
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneDidBecomeActive(_ scene: UIScene) { browser?.active = true }
    func sceneWillResignActive(_ scene: UIScene) { browser?.active = false }
}

final class DaymarkBrowser: UIViewController, WKNavigationDelegate {
    private let site: DaymarkSite
    private let bridge: HealthBridge
    private let daymark = WKWebView()
    private weak var login: WKWebView?
    var active = false {
        didSet {
            bridge.sleep.visible = active
            if active { refresh() }
        }
    }

    init(site: DaymarkSite) {
        self.site = site
        bridge = HealthBridge(site: site)
        super.init(nibName: nil, bundle: nil)
        bridge.browser = self
        bridge.sleep.onChange = { [weak self] in self?.refresh() }
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override func loadView() {
        view = daymark
        daymark.scrollView.contentInsetAdjustmentBehavior = .never
        daymark.navigationDelegate = self
        daymark.configuration.userContentController.addScriptMessageHandler(
            bridge, contentWorld: .page, name: "daymarkHealth"
        )
        daymark.load(URLRequest(url: site.home))
    }

    func trusts(_ message: WKScriptMessage) -> Bool {
        let frame = message.frameInfo
        let origin = frame.securityOrigin
        return message.webView === daymark && frame.isMainFrame &&
            site.matches(scheme: origin.protocol, host: origin.host, port: origin.port) &&
            site.contains(daymark.url) && site.contains(frame.request.url)
    }

    private func refresh() {
        guard active, bridge.sleep.connected, site.contains(daymark.url) else { return }
        daymark.evaluateJavaScript("window.dispatchEvent(new Event('daymark-health-changed'))")
    }

    // Use a separate view with the same persistent cookie store for the OAuth
    // state cookie. The provider never gets the script message handler.
    private func authorize(_ request: URLRequest) {
        guard presentedViewController == nil else { return }
        let page = WKWebView()
        login = page
        page.navigationDelegate = self
        let controller = UIViewController()
        controller.view = page
        controller.title = "Connect WHOOP"
        controller.navigationItem.leftBarButtonItem = UIBarButtonItem(
            barButtonSystemItem: .cancel, target: self, action: #selector(closeLogin)
        )
        present(UINavigationController(rootViewController: controller), animated: true)
        page.load(request)
    }

    @objc private func closeLogin() {
        login?.stopLoading()
        login = nil
        dismiss(animated: true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if webView === daymark, action.navigationType == .linkActivated,
           action.sourceFrame.isMainFrame, site.contains(daymark.url),
           site.contains(action.sourceFrame.request.url), let url = action.request.url,
           DaymarkSite.externalLink(url, support: Bundle.main.object(forInfoDictionaryKey: "SupportEmail") as? String) {
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
            return
        }
        guard action.targetFrame?.isMainFrame == true, let url = action.request.url else {
            return decisionHandler(.cancel)
        }
        if webView === daymark {
            if site.contains(url) { return decisionHandler(.allow) }
            decisionHandler(.cancel)
            if action.sourceFrame.isMainFrame, site.contains(daymark.url),
               DaymarkSite.startsAuthorization(url) {
                #if ENABLE_WHOOP
                authorize(action.request)
                #endif
            }
        } else if webView === login, DaymarkSite.isProvider(url) {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if webView === login, site.contains(url),
               url.path == site.home.appendingPathComponent("api/whoop/callback").path {
                closeLogin()
                daymark.load(URLRequest(url: url))
            }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        // Also check the destination of server-side redirects before committing.
        guard response.isForMainFrame, let url = response.response.url else {
            return decisionHandler(.cancel)
        }
        if webView === login, site.contains(url), url.path == site.home.path {
            decisionHandler(.cancel)
            closeLogin()
            daymark.load(URLRequest(url: url))
            return
        }
        let allowed = webView === daymark ? site.contains(url) :
            webView === login && DaymarkSite.isProvider(url)
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === daymark { refresh() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === daymark { daymark.load(URLRequest(url: site.home)) }
        else if webView === login { closeLogin() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let controller = webView === login ? presentedViewController : self
        let alert = UIAlertController(title: "Couldn’t load the page",
            message: "Check your connection and the site’s HTTPS certificate.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Return to Demi", style: .default) { [weak self] _ in
            guard let self else { return }
            if self.login != nil { self.closeLogin() }
            self.daymark.load(URLRequest(url: self.site.home))
        })
        controller?.present(alert, animated: true)
    }
}
