import Network
import SafariServices
import UIKit
import WebKit

/// Websites get a gray bar with arrows on top of the keyboard. Apps don't.
final class AppWebView: WKWebView {
    override var inputAccessoryView: UIView? { nil }
}

/// The whole app: the site edge to edge, with the phone's own menus, downloads and offline screen around it.
final class WebScreen: UIViewController {
    private(set) var web: WKWebView!
    private let bridge = Bridge()
    private var made: Camera?
    /// Not made until somebody films.
    var camera: Camera {
        if let made { return made }
        let camera = Camera()
        camera.onCut = { [weak self] in self?.web.evaluateJavaScript("window.dispatchEvent(new Event('udg-camera-cut'))") }
        made = camera
        return camera
    }
    private(set) var filming = false
    private let cover = CoverView()
    private let pill = PillView()
    private let pull = UIRefreshControl()
    private let signal = NWPathMonitor()
    private var watch: NSKeyValueObservation?
    /// The page that didn't load.
    private var missed: URL?
    private var files: [ObjectIdentifier: URL] = [:]
    /// What the page calls the file. The server only knows it by a long number.
    private var names: [ObjectIdentifier: String] = [:]

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        let setup = WKWebViewConfiguration()
        setup.applicationNameForUserAgent = "Mobile/15E148 UDGApp/\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0")"
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = .audio
        bridge.screen = self
        // Older apps don't have the camera or say yes to tilting, so the page has to be told.
        setup.userContentController.addUserScript(WKUserScript(source: "window.udgCamera = 1; window.udgTilt = 1", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        setup.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: Bridge.name)

        web = AppWebView(frame: view.bounds, configuration: setup)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .black
        web.underPageBackgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        web.allowsLinkPreview = false
        // Dragging down puts the keyboard away, like in Messages.
        web.scrollView.keyboardDismissMode = .interactive
        #if DEBUG
        web.isInspectable = true
        #endif

        pull.tintColor = .white
        pull.addTarget(self, action: #selector(refresh), for: .valueChanged)
        // Pages move without loading, so the address is what says which one this is.
        watch = web.observe(\.url, options: [.initial, .new]) { [weak self] web, _ in
            MainActor.assumeIsolated { self?.moved(to: web.url) }
        }

        cover.onRetry = { [weak self] in self?.retry() }
        for piece in [web!, cover] {
            piece.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(piece)
            NSLayoutConstraint.activate([
                piece.topAnchor.constraint(equalTo: view.topAnchor),
                piece.bottomAnchor.constraint(equalTo: view.bottomAnchor),
                piece.leadingAnchor.constraint(equalTo: view.leadingAnchor),
                piece.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            ])
        }
        pill.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(pill)
        NSLayoutConstraint.activate([
            pill.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            pill.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
        ])

        signal.pathUpdateHandler = { [weak self] path in
            guard path.status == .satisfied else { return }
            Task { @MainActor in self?.retry() }
        }
        signal.start(queue: .main)
        web.load(URLRequest(url: Site.home))
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        // Otherwise the spinner hides behind the camera.
        pull.bounds.origin.y = -view.safeAreaInsets.top / 2
    }

    // MARK: Filming

    /// Puts the camera behind the page and lets it show through. `box` is where the page wants it.
    func film(in box: CGRect?) {
        if camera.view.superview == nil { view.insertSubview(camera.view, belowSubview: web) }
        camera.view.frame = box ?? view.bounds
        guard !filming else { return }
        filming = true
        UIApplication.shared.isIdleTimerDisabled = true
        see(through: true)
    }

    func stopFilming() {
        made?.close()
        guard filming else { return }
        filming = false
        UIApplication.shared.isIdleTimerDisabled = false
        see(through: false)
        made?.view.removeFromSuperview()
    }

    private func see(through: Bool) {
        let paint: UIColor = through ? .clear : .black
        web.backgroundColor = paint
        web.scrollView.backgroundColor = paint
        web.underPageBackgroundColor = paint
    }

    private func moved(to url: URL?) {
        // Nobody wants the camera on after they've left.
        if !Site.isStudio(url) { stopFilming() }
        web.allowsBackForwardNavigationGestures = !Site.isStudio(url)
        let wanted = Site.canPull(url) ? pull : nil
        if web.scrollView.refreshControl !== wanted { web.scrollView.refreshControl = wanted }
    }

    @objc private func refresh() {
        web.evaluateJavaScript("window.udgFresh ? (window.udgFresh(), true) : false") { [weak self] done, _ in
            if done as? Bool != true { self?.web.reload() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { [weak self] in self?.pull.endRefreshing() }
    }

    private func retry() {
        guard let url = missed else { return }
        missed = nil
        cover.wait()
        web.load(URLRequest(url: url))
    }

    // MARK: Going places

    func go(to path: String) {
        guard let url = Site.page(path) else { return }
        guard Site.isStudio(web.url), !Site.isStudio(url) else { return move(to: url) }
        let ask = UIAlertController(title: "leave the studio?", message: "anything you didn't save or post is gone.", preferredStyle: .alert)
        ask.addAction(UIAlertAction(title: "stay", style: .cancel))
        ask.addAction(UIAlertAction(title: "leave", style: .destructive) { [weak self] _ in self?.move(to: url) })
        show(ask)
    }

    private func move(to url: URL) {
        // Moving inside the page keeps the song going. A page that isn't up yet can't do that.
        web.callAsyncJavaScript("if (!window.udgGo) return false; window.udgGo(path); return true", arguments: ["path": Site.path(of: url)], in: nil, in: .page) { [weak self] result in
            if case .success(let done) = result, done as? Bool == true { return }
            self?.web.load(URLRequest(url: url))
        }
    }

    /// Other people's sites. Their own app opens if it's on the phone.
    private func leave(to url: URL) {
        guard ["http", "https"].contains(url.scheme?.lowercased()) else {
            if ["mailto", "tel", "sms"].contains(url.scheme?.lowercased()) { UIApplication.shared.open(url) }
            return
        }
        UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { [weak self] opened in
            guard !opened else { return }
            let safari = SFSafariViewController(url: url)
            safari.preferredControlTintColor = .white
            self?.show(safari)
        }
    }

    private func show(_ next: UIViewController) {
        var top: UIViewController = self
        while let above = top.presentedViewController, !above.isBeingDismissed { top = above }
        top.present(next, animated: true)
    }

    private func failed(_ error: Error, url: URL?) {
        let error = error as NSError
        // Stopped on purpose, or turned into a download.
        if error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled { return }
        if error.domain == "WebKitErrorDomain" && error.code == 102 { return }
        missed = (error.userInfo[NSURLErrorFailingURLErrorKey] as? URL).flatMap { Site.owns($0) ? $0 : nil } ?? url ?? Site.home
        cover.lost()
    }
}

// MARK: - Pages

extension WebScreen: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload {
            // A link on somebody else's page can't put files on the phone.
            return decisionHandler(action.sourceFrame.isMainFrame ? .download : .cancel)
        }
        // YouTube players, and links that want a new window. Those come back through createWebViewWith.
        guard let frame = action.targetFrame, frame.isMainFrame else { return decisionHandler(.allow) }
        if Site.owns(url) || url.absoluteString == "about:blank" { return decisionHandler(.allow) }
        decisionHandler(.cancel)
        leave(to: url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping @MainActor (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType || !response.isForMainFrame ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        if let url = navigationAction.request.url { names[ObjectIdentifier(download)] = Site.fileName(in: url) }
        start(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { start(download) }

    /// A page that loads again has forgotten all about the camera.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { stopFilming() }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        missed = nil
        cover.open()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error, url: webView.url) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error, url: webView.url) }

    /// iPhones shut pages down when memory runs out. Without this it stays black.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        stopFilming()
        webView.reload()
    }
}

// MARK: - Questions from the page

extension WebScreen: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith setup: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url else { return nil }
        if Site.owns(url) && !url.path().hasPrefix("/uploads/") { web.load(action.request) } else { leave(to: url) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        let box = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        box.addAction(UIAlertAction(title: "ok", style: .default) { _ in completionHandler() })
        show(box)
        // The page has to get an answer. The app crashes without one.
        if box.presentingViewController == nil { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        let box = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        box.addAction(UIAlertAction(title: "cancel", style: .cancel) { _ in completionHandler(false) })
        box.addAction(UIAlertAction(title: "ok", style: .default) { _ in completionHandler(true) })
        show(box)
        if box.presentingViewController == nil { completionHandler(false) }
    }

    /// The phone still asks once by itself. This stops the page from asking a second time.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        decisionHandler(frame.isMainFrame && origin.host == Site.home.host() ? .grant : .deny)
    }

    /// The shine on the glass moves with the phone. That's not worth asking anybody about.
    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        decisionHandler(frame.isMainFrame && origin.host == Site.home.host() ? .grant : .deny)
    }
}

// MARK: - Downloads

extension WebScreen: WKDownloadDelegate {
    private func start(_ download: WKDownload) {
        download.delegate = self
        pill.say("downloading…", spin: true)
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String, completionHandler: @escaping @MainActor (URL?) -> Void) {
        let title = names.removeValue(forKey: ObjectIdentifier(download))
        if let status = (response as? HTTPURLResponse)?.statusCode, status >= 400 {
            pill.say("couldn't download that")
            return completionHandler(nil)
        }
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let given = (name as NSString).lastPathComponent
        let ending = (given as NSString).pathExtension
        let file = folder.appending(path: title.map { ending.isEmpty ? $0 : "\($0).\(ending)" } ?? given)
        files[ObjectIdentifier(download)] = file
        completionHandler(file)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = files.removeValue(forKey: ObjectIdentifier(download)) else { return }
        pill.hide()
        let menu = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        menu.popoverPresentationController?.sourceView = view
        menu.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
        menu.completionWithItemsHandler = { kind, _, _, _ in
            // Opening a menu inside the menu calls this too, before it's really closed.
            if kind == nil || menu.presentingViewController == nil { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        }
        show(menu)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        names[ObjectIdentifier(download)] = nil
        if let file = files.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
        pill.say("couldn't download that")
    }
}
