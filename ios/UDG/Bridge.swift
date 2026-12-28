import UIKit
import UserNotifications
import WebKit

/// The few things the site can ask the phone to do. Matches src/lib/native.ts.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "udg"
    weak var screen: WebScreen?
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
        default: return await camera(what, ask)
        }
    }

    /// Filming. Matches src/lib/camera.ts.
    private func camera(_ what: String, _ ask: [String: Any]) async -> (Any?, String?) {
        guard let screen, Site.isStudio(screen.web.url) else { return (nil, "no such thing") }
        let camera = screen.camera
        do {
            switch what {
            case "cam-on":
                let box = (ask["box"] as? [Double]).flatMap { $0.count == 4 ? CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) : nil }
                screen.film(in: box)
                let most = try await camera.open(front: ask["front"] as? Bool ?? true, sound: ask["sound"] as? Bool ?? false)
                // They can leave while the phone is still asking if it's okay to use the camera.
                guard screen.filming else {
                    camera.close()
                    return (nil, "closed")
                }
                return (["zoom": most], nil)
            case "cam-rest": camera.rest()
            case "cam-off": screen.stopFilming()
            case "cam-zoom": camera.zoom(to: ask["to"] as? Double ?? 1)
            case "cam-light": return (await camera.light(ask["on"] as? Bool ?? false), nil)
            case "cam-look": camera.look(fx: ask["fx"] as? Int ?? 0, amount: ask["amount"] as? Double ?? 0, vignette: ask["vignette"] as? Double ?? 0)
            case "cam-peek": return (await camera.peek() ?? "", nil)
            case "cam-rec": try await camera.record(at: ask["at"] as? Double ?? 0)
            case "cam-stop": return (try await camera.stop(), nil)
            case "cam-read":
                let id = ask["id"] as? String ?? "", from = ask["from"] as? Int ?? 0, count = ask["count"] as? Int ?? 0
                let piece = await Task.detached { camera.read(id, from: from, count: count) }.value
                guard let piece else { return (nil, "gone") }
                return (piece, nil)
            case "cam-drop": camera.drop(ask["id"] as? String ?? "")
            default: return (nil, "no such thing")
            }
            return (true, nil)
        } catch { return (nil, (error as? Camera.Trouble)?.words ?? "couldn't do that") }
    }
}
