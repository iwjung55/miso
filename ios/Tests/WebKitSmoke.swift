// Local, headless macOS WKWebView integration check for the signed bundle's
// document and message protocol. Uses a fresh scratch diary and simulated
// sleep availability. No window, user storage, HealthKit, or outbound links.
import AppKit
import WebKit

private func freeSpaceMiB() -> String {
    let files = FileManager.default
    guard let attributes = try? files.attributesOfFileSystem(forPath: files.temporaryDirectory.path),
          let bytes = attributes[.systemFreeSize] as? NSNumber else { return "unknown" }
    return String(bytes.int64Value / 1_048_576)
}

// Observe the production registration, including its original name and world.
// Never retain message bodies, diary values or arbitrary error text in the trace.
@MainActor
private final class TestContentController: WKUserContentController {
    private(set) var diary: DiaryTrace?

    override func addScriptMessageHandler(_ handler: WKScriptMessageHandlerWithReply,
                                          contentWorld: WKContentWorld, name: String) {
        guard name == "demiDiary" else {
            return super.addScriptMessageHandler(handler, contentWorld: contentWorld, name: name)
        }
        let trace = DiaryTrace(handler)
        diary = trace
        super.addScriptMessageHandler(trace, contentWorld: contentWorld, name: name)
    }
}

@MainActor
private final class DiaryTrace: NSObject, WKScriptMessageHandlerWithReply {
    private let handler: WKScriptMessageHandlerWithReply
    private var requests = [String: Int]()
    private var successes = [String: Int]()
    private var lastFailure = "none"

    init(_ handler: WKScriptMessageHandlerWithReply) { self.handler = handler }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        let action: String
        switch (message.body as? NSDictionary)?["action"] as? String {
        case "read": action = "read"
        case "write": action = "write"
        default: action = "unknown"
        }
        requests[action, default: 0] += 1
        handler.userContentController(controller, didReceive: message) { [self] value, error in
            if error == nil {
                successes[action, default: 0] += 1
            } else {
                let reason: String
                switch error {
                case "Untrusted message": reason = "untrusted"
                case "Page changed": reason = "page changed"
                case "Unlock your iPhone and check available space.": reason = "storage"
                default: reason = "other"
                }
                lastFailure = "\(action) / \(reason) / free MiB at rejection: \(freeSpaceMiB())"
            }
            replyHandler(value, error)
        }
    }

    func report() {
        print("Synthetic diary requests:", requests, "successful replies:", successes, "last rejection:", lastFailure)
    }
}

@MainActor
private final class SyntheticSleep: SleepSource {
    var authorizations = 0
    var queries = 0
    var changed: (() -> Void)?
    var minutes = 0
    var interruptQuery: (() -> Void)?

    func authorize() async throws { authorizations += 1 }
    func observe(_ changed: @escaping @MainActor @Sendable () -> Void) { self.changed = changed }
    func stopObserving() { changed = nil }
    func nights() async throws -> [SleepNight] {
        queries += 1
        interruptQuery?()
        if minutes == 0 { return [] }
        let wakeAt = Int64(Date().addingTimeInterval(-3600).timeIntervalSince1970 * 1000)
        return [SleepNight(id: "private-sample", wakeAt: wakeAt, asleepMin: minutes)]
    }
}

@main @MainActor
final class WebKitSmoke: NSObject, BridgeHost, WKNavigationDelegate {
    private let scratch = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    private let site: DaymarkSite
    private var web: WKWebView!
    private let suite = "DemiWebKitTests." + UUID().uuidString
    private let source = SyntheticSleep()
    private var bridge: HealthBridge!
    var active = true
    private var approve = false
    private var confirmations = 0
    private var completeShare = true
    private var shared: [URL] = []
    private var navigations = 0
    private var checkpoint = "initial launch"
    private var error: String?

    init(site: DaymarkSite) {
        self.site = site
        super.init()
    }

    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let file = URL(fileURLWithPath: CommandLine.arguments[1])
        guard FileManager.default.fileExists(atPath: file.path), let site = DaymarkSite(file) else {
            print("Missing Web/index.html. Build the iPhone frontend first.")
            exit(1)
        }
        let test = WebKitSmoke(site: site)
        Task {
            do {
                try await test.run()
                print("WKWebView production bridge passed onboarding, log, relaunch, opt-in, sleep refresh, protected shares, cancellation and erase.")
                test.finish(0)
            } catch {
                print("WKWebView smoke failed:", error)
                test.reportState()
                test.finish(1)
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
            print("WKWebView smoke timed out.")
            test.reportState()
            test.finish(1)
        }
        app.run()
    }

    // For a synthetic run, distinguish a canceled request, an interrupted commit,
    // missing native pairing and a failed query without logging record values.
    private func reportState() {
        print("Synthetic checkpoint:", checkpoint, "navigations:", navigations,
              "active:", active, "shares:", shared.count)
        print("Synthetic Health confirmations:", confirmations, "authorizations:", source.authorizations,
              "queries:", source.queries, "observing:", source.changed != nil,
              "paired:", bridge?.sleep.connected == true)
        (web?.configuration.userContentController as? TestContentController)?.diary?.report()
        let folder = scratch.appendingPathComponent("Demi", isDirectory: true)
        let exists = FileManager.default.fileExists(atPath: folder.path)
        let excluded = exists ? try? folder.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup : nil
        print("Synthetic diary folder present:", exists,
              "excluded from backup:", excluded.map(String.init) ?? "unknown", "free MiB:", freeSpaceMiB())
        do {
            let value = try DiaryFile(root: scratch).read()
            let marker = try DiaryFile.sleepMarker(in: value)
            print("Synthetic diary present:", !value.isEmpty, "session saved:", marker.session != nil,
                  "unlink pending:", marker.unlinking)
        } catch {
            print("Synthetic diary unreadable:", (error as NSError).domain, (error as NSError).code)
        }
    }

    func finish(_ code: Int32) -> Never {
        try? FileManager.default.removeItem(at: scratch)
        UserDefaults(suiteName: suite)?.removePersistentDomain(forName: suite)
        exit(code)
    }

    private func launch() {
        bridge?.suspend()
        let consent = SleepConsent(defaults: UserDefaults(suiteName: suite)!)
        let sleep = SleepConnection(source: source, consent: consent)
        sleep.visible = active
        bridge = HealthBridge(site: site, sleep: sleep, storage: DiaryStorage(root: scratch))
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController = TestContentController()
        config.userContentController.addUserScript(WKUserScript(source: """
        window.__errors = [];
        window.addEventListener('error', e => window.__errors.push(String(e.message)));
        window.addEventListener('unhandledrejection', e => window.__errors.push(String(e.reason)));
        window.addEventListener('securitypolicyviolation', e => window.__errors.push(e.violatedDirective));
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844), configuration: config)
        bridge.attach(to: web, host: self)
        web.navigationDelegate = self
        web.loadFileURL(site.home, allowingReadAccessTo: site.home)
    }

    enum Failed: Error { case check(String) }

    private func waitFor(_ condition: String) async throws {
        for _ in 0..<80 {
            if let error { throw Failed.check(error) }
            if navigations > 0, (try await web.evaluateJavaScript("!!(\(condition))")) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 60_000_000)
        }
        let context = try await web.evaluateJavaScript("""
        ({welcome: !!document.querySelector('.intro'), alert: !!document.querySelector('[role=alert]'),
          pageErrors: window.__errors?.length ?? -1})
        """)
        print("Synthetic page context:", context ?? "")
        throw Failed.check(condition)
    }

    private func click(_ selector: String) async throws {
        try await waitFor("document.querySelector('\(selector)')")
        _ = try await web.evaluateJavaScript("document.querySelector('\(selector)').click()")
    }

    private func run() async throws {
        launch()
        try await click(".intro .begin")
        checkpoint = "first onboarding save"
        try await click(".cup-actions .try-first")
        checkpoint = "first drink save"
        try await click(".try-cup .btn--key")
        try await waitFor("document.body.innerText.includes('mg logged')")
        try await waitFor("window.__errors.length === 0")
        let file = try DiaryFile(root: scratch).read()
        guard file.contains("caffeine") else { throw Failed.check("Save failed") }
        checkpoint = "saved diary relaunch"
        web.navigationDelegate = nil
        web = nil
        navigations = 0
        launch()
        try await waitFor("document.body.innerText.includes('mg logged')")
        guard source.authorizations == 0, source.queries == 0 else { throw Failed.check("Unexpected Health access") }
        _ = try await web.evaluateJavaScript("window.location.hash = '/health'")
        try await waitFor("document.querySelector('[aria-label=\"Connect Apple Health\"]')")
        try await waitFor("window.__errors.length === 0")
        checkpoint = "cancel native consent"
        try await click("[aria-label=\"Connect Apple Health\"]")
        try await waitFor("document.body.innerText.includes('Connection canceled')")
        guard confirmations == 1, source.authorizations == 0, source.queries == 0 else {
            throw Failed.check("Canceled Health request started a query")
        }
        checkpoint = "approve, save connection and read empty history"
        approve = true
        try await click("[aria-label=\"Reconnect Apple Health\"]")
        try await waitFor("document.body.innerText.includes('No sleep to show')")
        guard source.authorizations == 1, source.queries >= 1, source.changed != nil else {
            throw Failed.check("Missing Health observer or query")
        }
        checkpoint = "observer refresh"
        source.minutes = 387
        source.changed?()
        try await waitFor("document.querySelector('.recent-rest')?.innerText.includes('6h 27m')")
        let afterSync = try DiaryFile(root: scratch).read()
        guard bridge.sleep.connected, afterSync.contains("apple"), !afterSync.contains("wakeAt"),
              !afterSync.contains("asleepMin"), !afterSync.contains("private-sample") else {
            throw Failed.check("Sleep leaked into storage")
        }
        checkpoint = "query interruption and foreground refresh"
        source.interruptQuery = { [weak self] in
            self?.bridge.sleep.visible = false
            self?.bridge.sleep.visible = true
        }
        do {
            _ = try await bridge.sleep.sync()
            throw Failed.check("Old query survived a lock and unlock")
        } catch is CancellationError {}
        source.interruptQuery = nil
        active = false
        bridge.sleep.visible = false
        guard source.changed == nil else { throw Failed.check("Background observer still running") }
        source.minutes = 420
        active = true
        bridge.sleep.visible = true
        bridge.refresh()
        try await waitFor("document.querySelector('.recent-rest')?.innerText.includes('7h')")
        checkpoint = "saved connection relaunch"
        web.navigationDelegate = nil
        web = nil
        navigations = 0
        launch()
        try await waitFor("document.body.innerText.includes('mg logged')")
        _ = try await web.evaluateJavaScript("window.location.hash = '/health'")
        try await waitFor("document.querySelector('.recent-rest')?.innerText.includes('7h')")
        guard source.authorizations == 1 else { throw Failed.check("Unexpected Health prompt on relaunch") }
        _ = try await web.evaluateJavaScript("window.location.hash = '/friends'")
        checkpoint = "visit share"
        try await click(".visit .btn--key")
        try await click(".visit .visit-number + p + .btn--key:not(:disabled)")
        try await waitFor("document.body.innerText.includes('Visit shared.')")
        guard shared.map(\.lastPathComponent) == ["miso-visit.png"] else { throw Failed.check("Visit file missing") }
        _ = try await web.evaluateJavaScript("window.location.hash = '/calibrate/data'")
        checkpoint = "backup cancellation"
        completeShare = false
        let export = "[aria-labelledby=cal-data] .cal-actions > button:first-child"
        try await click(export)
        for _ in 0..<50 where shared.count < 2 { try await Task.sleep(nanoseconds: 50_000_000) }
        // Round-trip through the web process after the sheet's reply, then
        // inspect the next backup's snapshot as well as the on-disk diary.
        _ = try await web.evaluateJavaScript("document.readyState")
        let afterCancel = try DiaryFile(root: scratch).read()
        guard shared.count == 2, !afterCancel.contains("lastExportAt") else { throw Failed.check("Canceled backup recorded") }
        checkpoint = "backup completion"
        completeShare = true
        try await click(export)
        try await waitFor("document.body.innerText.includes('Backup shared')")
        let afterSave = try DiaryFile(root: scratch).read()
        guard afterSave.contains("lastExportAt") else { throw Failed.check("Successful backup not recorded") }
        guard shared.count == 3, shared.last?.pathExtension == "json",
              shared.allSatisfy({ !FileManager.default.fileExists(atPath: $0.deletingLastPathComponent().path) }) else {
            throw Failed.check("Backup missing or share file not removed")
        }
        checkpoint = "erase"
        try await click("[aria-labelledby=cal-data] .btn--danger")
        try await click("[aria-describedby=erase-warning]")
        try await waitFor("document.body.innerText.includes('erased from this iPhone')")
        guard source.changed == nil, !bridge.sleep.connected else { throw Failed.check("Sleep sync survived erase") }
        let empty = try DiaryFile(root: scratch).read()
        guard !empty.contains("caffeine") && !empty.contains("acknowledgedAt") else {
            throw Failed.check("Entries or preferences survived erase")
        }
        try await waitFor("window.__errors.length === 0")
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        let trusted = action.targetFrame?.isMainFrame == true && site.contains(action.request.url)
        if !trusted { error = "Unexpected navigation" }
        decisionHandler(trusted ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        navigations += 1
    }

    func confirmSleep(_ reply: @escaping (Bool) -> Void) {
        confirmations += 1
        reply(approve)
    }

    func share(_ file: URL, reply: @escaping (Any?, String?) -> Void) {
        do {
            let data = try Data(contentsOf: file)
            guard !data.isEmpty else { throw Failed.check("Empty staged file") }
            if file.pathExtension == "json" {
                let backup = String(decoding: data, as: UTF8.self)
                guard !backup.contains("asleepMin"), !backup.contains("wakeAt"),
                      !backup.contains("\"health\""), !backup.contains("private-sample") else {
                    throw Failed.check("Health in backup")
                }
                guard !backup.contains("lastExportAt") else { throw Failed.check("Canceled export altered the next backup") }
                guard !backup.contains("\n") else { throw Failed.check("Expected compact native backup") }
            }
            shared.append(file)
            reply(completeShare, nil)
        } catch {
            self.error = "Synthetic share failed: \(error)"
            reply(nil, self.error)
        }
    }
}
