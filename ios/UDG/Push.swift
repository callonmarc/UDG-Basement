import UIKit
import UserNotifications

/// Asks for notifications and gets this phone's address from Apple.
@MainActor
final class Push {
    static let shared = Push()
    private var waiting: [CheckedContinuation<String?, Never>] = []

    /// `ask` shows Apple's yes or no question. It only ever shows once.
    func state(ask: Bool) async -> [String: Any] {
        let center = UNUserNotificationCenter.current()
        if ask { _ = try? await center.requestAuthorization(options: [.alert, .badge, .sound]) }
        switch await center.notificationSettings().authorizationStatus {
        case .notDetermined: return ["state": "ask"]
        case .denied: return ["state": "blocked"]
        default:
            guard let token = await token() else { return ["state": "on"] }
            return ["state": "on", "token": token]
        }
    }

    private func token() async -> String? {
        await withCheckedContinuation { reply in
            waiting.append(reply)
            guard waiting.count == 1 else { return }
            UIApplication.shared.registerForRemoteNotifications()
            // With no signal Apple never answers.
            Task {
                try? await Task.sleep(for: .seconds(10))
                finish(nil)
            }
        }
    }

    func finish(_ token: String?) {
        let all = waiting
        waiting = []
        all.forEach { $0.resume(returning: token) }
    }
}
