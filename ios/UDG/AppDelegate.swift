import AVFoundation
import UIKit
import UserNotifications

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Music keeps playing with the phone locked or the side switch on silent.
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let setup = UISceneConfiguration(name: nil, sessionRole: session.role)
        setup.delegateClass = SceneDelegate.self
        return setup
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        Push.shared.finish(token.map { String(format: "%02x", $0) }.joined())
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Push.shared.finish(nil)
    }

    /// Shows it while the app is open too, unless that's the page you're already on.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let path = notification.request.content.userInfo["url"] as? String
        return await Router.shared.isShowing(path) ? [] : [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let path = response.notification.request.content.userInfo["url"] as? String
        await Router.shared.open(path ?? "/inbox")
    }
}

/// Where a notification, a link or an icon shortcut wants to go.
@MainActor
final class Router {
    static let shared = Router()
    private var waiting: String?

    weak var screen: WebScreen? {
        didSet {
            guard let screen, let path = waiting else { return }
            waiting = nil
            screen.go(to: path)
        }
    }

    func open(_ path: String) {
        guard let screen else {
            waiting = path
            return
        }
        screen.go(to: path)
    }

    func isShowing(_ path: String?) -> Bool {
        guard let path, let now = screen?.web.url, let next = Site.page(path) else { return false }
        return UIApplication.shared.applicationState == .active && now.path() == next.path() && now.path().hasPrefix("/messages/")
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        if let shortcut = options.shortcutItem { follow(shortcut) }
        options.userActivities.forEach { follow($0) }
        let screen = WebScreen()
        let window = UIWindow(windowScene: scene)
        window.overrideUserInterfaceStyle = .dark
        window.backgroundColor = .black
        window.rootViewController = screen
        window.makeKeyAndVisible()
        self.window = window
        screen.loadViewIfNeeded()
        Router.shared.screen = screen
    }

    func scene(_ scene: UIScene, continue activity: NSUserActivity) { follow(activity) }

    func windowScene(_ scene: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(follow(item))
    }

    private func follow(_ activity: NSUserActivity) {
        guard activity.activityType == NSUserActivityTypeBrowsingWeb, let url = activity.webpageURL, Site.owns(url) else { return }
        Router.shared.open(Site.path(of: url))
    }

    @discardableResult
    private func follow(_ item: UIApplicationShortcutItem) -> Bool {
        guard let path = item.userInfo?["path"] as? String else { return false }
        Router.shared.open(path)
        return true
    }
}
