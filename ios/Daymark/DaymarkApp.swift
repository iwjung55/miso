import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var browser: DaymarkBrowser? { window?.rootViewController as? DaymarkBrowser }
    private let privacyCover = UIView()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        // A forced quit during a share can leave an unclaimed temporary file.
        try? FileManager.default.removeItem(at: SharedFile.container)
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web"),
           let site = DaymarkSite(url) {
            window.rootViewController = DaymarkBrowser(site: site)
        } else {
            let label = UILabel()
            label.numberOfLines = 0
            label.font = .preferredFont(forTextStyle: .body)
            label.adjustsFontForContentSizeCategory = true
            label.textAlignment = .center
            label.backgroundColor = .systemBackground
            label.text = "Demi couldn’t open its app files.\nCheck for an update and try again."
            let controller = UIViewController()
            controller.view = label
            window.rootViewController = controller
        }
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        privacyCover.removeFromSuperview()
        browser?.active = true
    }

    func sceneWillResignActive(_ scene: UIScene) {
        browser?.active = false
        guard let window else { return }
        // Don't display the diary or a sleep reading in the app switcher.
        privacyCover.accessibilityViewIsModal = true
        privacyCover.isAccessibilityElement = true
        privacyCover.accessibilityLabel = "Demi is hidden"
        privacyCover.backgroundColor = UIColor(named: "LaunchBackground") ?? .systemBackground
        privacyCover.frame = window.bounds
        privacyCover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(privacyCover)
    }
}

final class DaymarkBrowser: UIViewController, WKNavigationDelegate, BridgeHost {
    private let site: DaymarkSite
    private let bridge: HealthBridge
    private let daymark: WKWebView
    private let support: String?
    private var sharing = false
    private var needsReload = false
    private var bootCheck: Task<Void, Never>?
    private var retryButton: UIButton?
    var active = false {
        didSet {
            bridge.sleep.visible = active
            guard active else {
                bootCheck?.cancel()
                return
            }
            if needsReload { loadHome() }
            else {
                bridge.refresh()
                verifyInterface()
            }
        }
    }

    init(site: DaymarkSite) {
        self.site = site
        bridge = HealthBridge(site: site, sleep: SleepConnection(), storage: DiaryStorage())
        support = site.supportAddress()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.allowsInlineMediaPlayback = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        daymark = WKWebView(frame: .zero, configuration: config)
        super.init(nibName: nil, bundle: nil)
        bridge.attach(to: daymark, host: self)
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

    override func loadView() {
        let container = UIView()
        container.backgroundColor = UIColor(named: "LaunchBackground") ?? .white
        view = container
        daymark.frame = container.bounds
        daymark.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(daymark)
        // The full-bleed page scrolls under the status bar. Keep the time
        // readable over both the night illustration and the light diary.
        let status = UIView()
        status.backgroundColor = container.backgroundColor
        status.isUserInteractionEnabled = false
        status.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(status)
        NSLayoutConstraint.activate([
            status.topAnchor.constraint(equalTo: container.topAnchor),
            status.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            status.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            status.bottomAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor)
        ])
        daymark.isOpaque = false
        daymark.allowsLinkPreview = false
        daymark.backgroundColor = container.backgroundColor
        daymark.scrollView.contentInsetAdjustmentBehavior = .never
        daymark.scrollView.keyboardDismissMode = .interactive
        daymark.navigationDelegate = self
        loadHome()
    }

    @objc private func loadHome() {
        needsReload = false
        retryButton?.removeFromSuperview()
        retryButton = nil
        daymark.accessibilityElementsHidden = false
        daymark.loadFileURL(site.home, allowingReadAccessTo: site.home)
    }

    func confirmSleep(_ reply: @escaping (Bool) -> Void) {
        guard active, presentedViewController == nil else { return reply(false) }
        // iOS can remember an earlier authorization. Require a fresh user
        // action even when reconnecting would not show a Health sheet.
        let alert = UIAlertController(title: "Connect Apple Health?",
            message: "Demi reads Sleep to compare the last 14 nights with your caffeine timing and update Miso. Duration and wake times stay on this iPhone. Disconnect anytime in Sleep & recovery.",
            preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in reply(false) })
        alert.addAction(UIAlertAction(title: "Connect", style: .default) { _ in reply(true) })
        present(alert, animated: true)
    }

    func share(_ file: URL, reply: @escaping (Any?, String?) -> Void) {
        guard active, !sharing, presentedViewController == nil else {
            return reply(nil, "Close the open sheet and try again.")
        }
        sharing = true
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        sheet.completionWithItemsHandler = { [weak self] _, completed, _, error in
            self?.sharing = false
            if error != nil { reply(nil, "Couldn’t share this file.") }
            else { reply(completed, nil) }
        }
        present(sheet, animated: true)
    }

    private func showLicenses() {
        guard presentedViewController == nil,
              let file = Bundle.main.url(forResource: "Notices", withExtension: "txt"),
              let text = try? String(contentsOf: file, encoding: .utf8) else { return }
        let controller = UIViewController()
        let body = UITextView()
        body.isEditable = false
        body.adjustsFontForContentSizeCategory = true
        body.font = .preferredFont(forTextStyle: .body)
        body.textContainerInset = UIEdgeInsets(top: 20, left: 16, bottom: 32, right: 16)
        body.text = text
        controller.view = body
        controller.title = "Open-source licenses"
        controller.navigationItem.rightBarButtonItem = UIBarButtonItem(
            barButtonSystemItem: .done, target: self, action: #selector(closeLicenses))
        present(UINavigationController(rootViewController: controller), animated: true)
    }

    @objc private func closeLicenses() { dismiss(animated: true) }

    private func openExternal(_ url: URL) {
        UIApplication.shared.open(url) { [weak self] opened in
            guard !opened, let self, self.presentedViewController == nil else { return }
            let email = url.scheme == "mailto" ? self.support : nil
            let alert = UIAlertController(title: email == nil ? "Couldn’t open the link" : "Contact support",
                message: email ?? "Check your browser settings and try again.", preferredStyle: .alert)
            if let email {
                alert.addAction(UIAlertAction(title: "Copy address", style: .default) { _ in
                    UIPasteboard.general.string = email
                })
            }
            alert.addAction(UIAlertAction(title: "Close", style: .cancel))
            self.present(alert, animated: true)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard webView === daymark, let url = action.request.url else { return decisionHandler(.cancel) }
        if action.targetFrame?.isMainFrame == true && site.contains(url) {
            return decisionHandler(.allow)
        }
        decisionHandler(.cancel)
        guard active, action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
              site.contains(daymark.url), site.contains(action.sourceFrame.request.url) else { return }
        if url.absoluteString == "demi://licenses" {
            showLicenses()
        } else if DaymarkSite.externalLink(url, support: support) {
            openExternal(url)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void) {
        let local = webView === daymark && response.isForMainFrame && site.contains(response.response.url)
        decisionHandler(local ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        bridge.refresh()
        verifyInterface()
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        bootCheck?.cancel()
        bridge.suspend()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        bootCheck?.cancel()
        bridge.suspend()
        // A pressure eviction while locked must not attempt a protected read.
        needsReload = true
        if active { loadHome() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) { showLoadError(error) }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!,
                 withError error: Error) { showLoadError(error) }

    // A successful file navigation can still leave a blank page if the
    // packaged script fails before mounting. Never time out a slow diary read.
    private func verifyInterface() {
        bootCheck?.cancel()
        guard active, retryButton == nil, !daymark.isLoading, site.contains(daymark.url) else { return }
        bootCheck = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            guard !Task.isCancelled, let self else { return }
            let mounted = try? await self.daymark.evaluateJavaScript(
                "Boolean(document.querySelector('#root > *'))")
            guard !Task.isCancelled, self.active, mounted as? Bool == false else { return }
            self.showLoadError()
        }
    }

    private func showLoadError(_ error: Error? = nil) {
        if let error, (error as NSError).code == NSURLErrorCancelled { return }
        guard retryButton == nil else { return }
        bootCheck?.cancel()
        bridge.suspend()
        // Unlike an alert, this can be installed before the first appearance
        // or behind a share sheet. Keep the retry reachable with VoiceOver.
        var appearance = UIButton.Configuration.filled()
        appearance.title = "Couldn’t open Demi"
        appearance.subtitle = "Tap to try again"
        appearance.titleAlignment = .center
        appearance.baseBackgroundColor = .systemBackground
        appearance.baseForegroundColor = .label
        appearance.titlePadding = 12
        let retry = UIButton(configuration: appearance)
        retry.addTarget(self, action: #selector(loadHome), for: .touchUpInside)
        retry.frame = view.bounds
        retry.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        retry.backgroundColor = .systemBackground
        daymark.accessibilityElementsHidden = true
        view.addSubview(retry)
        retry.accessibilityViewIsModal = true
        retryButton = retry
        UIAccessibility.post(notification: .screenChanged, argument: retry)
    }
}
