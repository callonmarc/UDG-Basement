import UIKit
import UserNotifications
import WebKit

/// The few things the site can ask the phone to do. Matches src/lib/native.ts.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "udg"
    private let tap = UIImpactFeedbackGenerator(style: .light)
    private let thud = UIImpactFeedbackGenerator(style: .heavy)
    private let done = UINotificationFeedbackGenerator()

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Only the site itself, never a YouTube player or anything else inside a page.
        guard message.frameInfo.isMainFrame, let page = message.frameInfo.request.url, Site.owns(page) else { return (nil, "not allowed") }
        guard let ask = message.body as? [String: Any], let what = ask["do"] as? String else { return (nil, "no such thing") }
        switch what {
        case "push": return (await Push.shared.state(ask: false), nil)
        case "push-on": return (await Push.shared.state(ask: true), nil)
        case "badge":
            try? await UNUserNotificationCenter.current().setBadgeCount(max(0, ask["count"] as? Int ?? 0))
            return (true, nil)
        case "buzz":
            switch ask["how"] as? String {
            case "thud": thud.impactOccurred()
            case "done": done.notificationOccurred(.success)
            default: tap.impactOccurred()
            }
            return (true, nil)
        default: return (nil, "no such thing")
        }
    }
}
