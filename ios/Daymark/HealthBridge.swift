import WebKit

@MainActor
protocol BridgeHost: AnyObject {
    var active: Bool { get }
    func confirmSleep(_ reply: @escaping (Bool) -> Void)
    func share(_ file: URL, reply: @escaping (Any?, String?) -> Void)
}

@MainActor
final class HealthBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var browser: BridgeHost?
    private weak var webView: WKWebView?
    private let site: DaymarkSite
    let sleep: SleepConnection
    private let storage: DiaryStorage
    private var generation = 0

    init(site: DaymarkSite, sleep: SleepConnection, storage: DiaryStorage) {
        self.site = site
        self.sleep = sleep
        self.storage = storage
        super.init()
        sleep.onChange = { [weak self] in self?.refresh() }
    }

    func attach(to webView: WKWebView, host: BridgeHost) {
        browser = host
        self.webView = webView
        let controller = webView.configuration.userContentController
        for name in ["daymarkHealth", "demiDiary", "demiShare"] {
            controller.addScriptMessageHandler(self, contentWorld: .page, name: name)
        }
    }

    func refresh() {
        guard browser?.active == true, sleep.connected, let webView, site.contains(webView.url) else { return }
        webView.evaluateJavaScript("window.dispatchEvent(new Event('daymark-health-changed'))")
    }

    // A reload can have exactly the same URL and web view as its predecessor.
    // Invalidate outstanding prompts and replies before the next page starts.
    func suspend() {
        generation += 1
        sleep.suspend()
    }

    private func trusts(_ message: WKScriptMessage, page: Int) -> Bool {
        guard generation == page, let webView else { return false }
        return message.webView === webView && message.frameInfo.isMainFrame &&
            site.contains(webView.url) && site.contains(message.frameInfo.request.url)
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        let page = generation
        guard let browser, trusts(message, page: page), let body = message.body as? [String: String] else {
            return replyHandler(nil, "Untrusted message")
        }
        if message.name == "demiDiary" {
            Task {
                guard trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                do {
                    switch body["action"] {
                    case "read":
                        let (value, marker) = try await storage.read()
                        guard trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                        sleep.reconcile(marker, committedEdit: false)
                        replyHandler(value, nil)
                    case "write":
                        guard let value = body["value"] else { throw DiaryFile.Failure.invalidDocument }
                        let marker = try await storage.write(value)
                        guard trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                        sleep.reconcile(marker, committedEdit: true)
                        replyHandler(true, nil)
                    default:
                        replyHandler(nil, "Unknown diary action")
                    }
                } catch {
                    guard generation == page else { return replyHandler(nil, "Page changed") }
                    if body["action"] == "write" { sleep.cancelApproval() }
                    else { sleep.suspend() }
                    replyHandler(nil, "Unlock your iPhone and check available space.")
                }
            }
            return
        }
        if message.name == "demiShare" {
            guard browser.active, let name = body["name"], let data = body["data"] else {
                return replyHandler(nil, "Share unavailable")
            }
            Task {
                do {
                    let file = try await storage.stage(name, data)
                    guard trusts(message, page: page), browser.active else {
                        SharedFile.remove(file)
                        return replyHandler(nil, "Page changed")
                    }
                    browser.share(file) { completed, error in
                        SharedFile.remove(file)
                        replyHandler(completed, error)
                    }
                } catch {
                    replyHandler(nil, "Couldn’t prepare this file.")
                }
            }
            return
        }
        guard message.name == "daymarkHealth", let action = body["action"] else {
            return replyHandler(nil, "Unknown action")
        }
        switch action {
        case "status":
            replyHandler(sleep.status, nil)
        case "disconnect":
            sleep.disconnect()
            replyHandler(sleep.status, nil)
        case "connect":
            guard sleep.available, !sleep.connected else { return replyHandler(sleep.status, nil) }
            guard browser.active else { return replyHandler(nil, "Demi needs to be visible") }
            let request = sleep.beginConfirmation()
            browser.confirmSleep { [weak self] confirmed in
                guard let self, self.trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                guard confirmed else { return replyHandler(self.sleep.status, nil) }
                Task {
                    do {
                        try await self.sleep.connect(request: request)
                        // Only this reply acknowledges the pending request. Public
                        // status and sync remain off until the diary write succeeds.
                        replyHandler(["available": true, "connected": true], nil)
                    } catch {
                        replyHandler(nil, "Couldn’t connect to Apple Health")
                    }
                }
            }
        case "sync":
            Task {
                do {
                    guard trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                    let nights = try await sleep.sync()
                    guard trusts(message, page: page) else { return replyHandler(nil, "Page changed") }
                    replyHandler(["nights": nights.map(\.message)], nil)
                } catch {
                    replyHandler(nil, "Couldn’t read sleep. Unlock your phone and try again.")
                }
            }
        default:
            replyHandler(nil, "Unknown action")
        }
    }
}
