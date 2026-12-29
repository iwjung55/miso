import WebKit
import UIKit

@MainActor
final class HealthBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var browser: DaymarkBrowser?
    let sleep: SleepConnection

    init(site: DaymarkSite) {
        sleep = SleepConnection(site: site)
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let browser, browser.trusts(message),
              let action = (message.body as? [String: String])?["action"] else {
            return replyHandler(nil, "Untrusted message")
        }
        switch action {
        case "status":
            replyHandler(sleep.status, nil)
        case "disconnect":
            sleep.disconnect()
            replyHandler(sleep.status, nil)
        case "connect":
            guard sleep.available, !sleep.connected else { return replyHandler(sleep.status, nil) }
            guard browser.active, browser.presentedViewController == nil else {
                return replyHandler(nil, "Demi needs to be visible")
            }
            // iOS may remember earlier authorization. Require a native user
            // action even when reconnecting would not show a Health sheet.
            let alert = UIAlertController(title: "Connect Apple Health?",
                message: "Demi will read Sleep and show Miso your nightly duration and wake time for the last 14 days. Disconnect anytime in Demi.",
                preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in
                replyHandler(self.sleep.status, nil)
            })
            alert.addAction(UIAlertAction(title: "Connect", style: .default) { _ in
                Task {
                    guard browser.trusts(message) else { return replyHandler(nil, "Page changed") }
                    do {
                        try await self.sleep.connect()
                        replyHandler(self.sleep.status, nil)
                    } catch {
                        replyHandler(nil, "Couldn’t connect to Apple Health")
                    }
                }
            })
            browser.present(alert, animated: true)
        case "sync":
            Task {
                do {
                    let nights = try await sleep.sync()
                    guard browser.trusts(message) else { return replyHandler(nil, "Page changed") }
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
