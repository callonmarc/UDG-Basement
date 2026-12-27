@testable import UDG
import SafariServices
import WebKit
import XCTest

/// Runs inside the real app on a pretend iPhone, against a copy of the site on the same Mac.
@MainActor
final class UDGTests: XCTestCase {
    private var screen: WebScreen { Router.shared.screen! }
    private let seller = "seller\(Int.random(in: 1000...9999))"
    private let buyer = "buyer\(Int.random(in: 1000...9999))"

    override func setUp() async throws {
        continueAfterFailure = true
        try await until("the app's screen") { Router.shared.screen?.web.url != nil }
        screen.dismiss(animated: false)
        try await open("/")
    }

    // MARK: Helpers

    private func until(_ what: String, seconds: Double = 20, _ check: () async throws -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if try await check() { return }
            try await Task.sleep(for: .milliseconds(150))
        }
        XCTFail("waited too long for \(what)")
    }

    @discardableResult
    private func js(_ code: String, _ given: [String: Any] = [:]) async throws -> Any? {
        try await screen.web.callAsyncJavaScript(code, arguments: given, in: nil, contentWorld: .page)
    }

    private func has(_ words: String) async throws -> Bool {
        try await js("return document.body.innerText.toLowerCase().includes(words.toLowerCase())", ["words": words]) as? Bool == true
    }

    /// A full page load, like opening the app on that page.
    private func open(_ path: String) async throws {
        try await js("window.oldPage = true")
        screen.web.load(URLRequest(url: Site.page(path)!))
        try await until("\(path) to load") {
            try await self.js("return !window.oldPage && document.readyState === 'complete' && Boolean(window.udgGo)") as? Bool == true
        }
    }

    private func picture(_ name: String) async throws {
        try await Task.sleep(for: .seconds(1))
        let window = screen.view.window!
        let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
        guard let folder = ProcessInfo.processInfo.environment["UDG_PICTURES"] else { return }
        try image.pngData()?.write(to: URL(filePath: folder).appending(path: "\(name).png"))
    }

    private func join(_ name: String) async throws {
        let ok = try await js("""
        const post = (path, body) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        await post("/api/auth/logout", {});
        const a = await post("/api/auth/signup", { username: name, displayName: name, password: "password1" });
        const b = await post("/api/me", { username: name, displayName: name, role: "Producer", payoutMethod: "cashapp", payoutHandle: "$paytag" });
        return a.ok && b.ok;
        """, ["name": name]) as? Bool
        XCTAssertEqual(ok, true, "couldn't join as \(name)")
    }

    /// Puts up one free beat and one that's for sale.
    private func putBeatsUp() async throws {
        let ok = try await js("""
        const sound = () => {
          const rate = 8000, data = new DataView(new ArrayBuffer(44 + rate * 50));
          const text = (at, words) => [...words].forEach((letter, i) => data.setUint8(at + i, letter.charCodeAt(0)));
          text(0, "RIFF"); data.setUint32(4, 36 + rate * 50, true); text(8, "WAVEfmt "); data.setUint32(16, 16, true);
          data.setUint16(20, 1, true); data.setUint16(22, 1, true); data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true);
          data.setUint16(32, 2, true); data.setUint16(34, 16, true); text(36, "data"); data.setUint32(40, rate * 50, true);
          for (let i = 0; i < rate * 25; i++) data.setInt16(44 + i * 2, Math.sin(i / 6) * 9000, true);
          return new File([data.buffer], "beat.wav", { type: "audio/wav" });
        };
        const put = async () => {
          const form = new FormData();
          form.set("file", sound()); form.set("kind", "audio");
          return (await (await fetch("/api/upload", { method: "POST", body: form })).json()).url;
        };
        const add = (body) => fetch("/api/listings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "beat", bpm: "140", clipSeconds: 20, ...body }) });
        const [full, short, free] = [await put(), await put(), await put()];
        const a = await add({ title: "Costs Money", fileUrl: full, previewUrl: short, price: "20" });
        const b = await add({ title: "Costs Nothing", fileUrl: free, price: "" });
        return a.ok && b.ok;
        """) as? Bool
        XCTAssertEqual(ok, true, "couldn't put beats up")
    }

    // MARK: Tests

    func testKnowsItsOwnPages() {
        XCTAssertNotNil(Site.page("/inbox?tab=messages"))
        XCTAssertNil(Site.page("https://example.com/inbox"))
        XCTAssertNil(Site.page("//example.com/inbox"))
        XCTAssertNil(Site.page("javascript:alert(1)"))
        XCTAssertEqual(Site.path(of: Site.page("/beats?at=a%20b#x")!), "/beats?at=a%20b#x")
        XCTAssertEqual(Site.fileName(in: Site.page("/api/listings/1/file?name=..%2FNight%20Bus")!), "Night Bus")
        XCTAssertNil(Site.fileName(in: Site.page("/api/listings/1/file")!))
        XCTAssertFalse(Site.canPull(Site.page("/studio")))
        XCTAssertTrue(Site.canPull(Site.page("/beats")))
    }

    func testPhoneCanDoWhatTheSiteNeeds() async throws {
        let facts = try await js("""
        const file = new File(["x"], "a.mp4", { type: "video/mp4" });
        return {
          bridge: Boolean(window.webkit?.messageHandlers?.udg), share: Boolean(navigator.share), files: Boolean(navigator.canShare?.({ files: [file] })),
          camera: Boolean(navigator.mediaDevices?.getUserMedia), record: typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/mp4"),
          sound: typeof AudioContext !== "undefined", app: /UDGApp\\//.test(navigator.userAgent), bar: document.querySelector(".install-bar") === null,
          fits: document.documentElement.scrollWidth <= innerWidth,
        };
        """) as? [String: Bool] ?? [:]
        for name in ["bridge", "share", "files", "camera", "record", "sound", "app", "bar", "fits"] { XCTAssertEqual(facts[name], true, name) }
        let notch = try await js("""
        const box = document.createElement("div"); box.style.paddingTop = "env(safe-area-inset-top)"; document.body.append(box);
        const tall = parseFloat(getComputedStyle(box).paddingTop); box.remove(); return tall;
        """) as? Double ?? 0
        XCTAssertGreaterThan(notch, 20, "the page doesn't know about the notch")
        let state = try await js("return (await webkit.messageHandlers.udg.postMessage({ do: 'push' })).state") as? String
        XCTAssertEqual(state, "ask")
        let buzz = try await js("return await webkit.messageHandlers.udg.postMessage({ do: 'buzz', how: 'thud' })") as? Bool
        XCTAssertEqual(buzz, true)
        try await picture("1-home")
    }

    func testNothingIsForSale() async throws {
        try await join(seller)
        try await putBeatsUp()
        try await open("/beats")
        let own = try await has("Costs Money")
        XCTAssertTrue(own, "your own beats shouldn't disappear")
        try await open("/setup")
        try await picture("2-settings")
        let pay = try await has("get paid")
        XCTAssertFalse(pay)
        try await join(buyer)
        for path in ["/beats", "/", "/profile/\(seller)"] {
            try await open(path)
            let free = try await has("Costs Nothing")
            let paid = try await has("Costs Money")
            let tag = try await has("$paytag")
            XCTAssertTrue(free, "free beat missing on \(path)")
            XCTAssertFalse(paid, "paid beat shows on \(path)")
            XCTAssertFalse(tag, "payout shows on \(path)")
            if path == "/beats" { try await picture("3-beats") }
        }
        // Downloading hands the file to the phone's own menu.
        try await open("/beats")
        try await js("document.querySelector('.row-open').click()")
        try await until("the download button") { try await self.js("return Boolean(document.querySelector('a[download]'))") as? Bool == true }
        try await js("document.querySelector('a[download]').click()")
        try await until("the save menu") { self.screen.presentedViewController is UIActivityViewController }
        let saved = FileManager.default.enumerator(at: FileManager.default.temporaryDirectory, includingPropertiesForKeys: nil)?.compactMap { ($0 as? URL)?.lastPathComponent } ?? []
        XCTAssertTrue(saved.contains("Costs Nothing.wav"), "saved as \(saved)")
        try await picture("4-save-menu")
        screen.dismiss(animated: false)
        for (name, path) in [("5-songs", "/songs"), ("6-studio", "/studio"), ("7-you", "/profile/\(buyer)")] {
            try await open(path)
            try await picture(name)
        }
    }

    func testMovesWithoutLoading() async throws {
        try await js("window.sameLoad = true")
        screen.go(to: "/feedback")
        try await until("feedback") { self.screen.web.url?.path() == "/feedback" }
        let same = try await js("return window.sameLoad === true") as? Bool
        XCTAssertEqual(same, true, "it loaded the whole page again")
        XCTAssertNotNil(screen.web.scrollView.refreshControl)
        screen.go(to: "https://example.com/")
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(screen.web.url?.path(), "/feedback")
    }

    func testAsksBeforeLeavingTheStudio() async throws {
        try await open("/studio")
        XCTAssertNil(screen.web.scrollView.refreshControl)
        XCTAssertFalse(screen.web.allowsBackForwardNavigationGestures)
        screen.go(to: "/inbox")
        try await until("the question") { self.screen.presentedViewController is UIAlertController }
        XCTAssertEqual(screen.web.url?.path(), "/studio")
    }

    func testOtherSitesOpenOutside() async throws {
        try await js("const a = document.createElement('a'); a.href = 'https://example.com/'; document.body.append(a); a.click()")
        try await until("Safari") { self.screen.presentedViewController is SFSafariViewController }
        XCTAssertTrue(Site.owns(screen.web.url!))
    }

    func testPageQuestionsShow() async throws {
        async let answer = js("return confirm('sure?')")
        try await until("the question") { (self.screen.presentedViewController as? UIAlertController)?.message == "sure?" }
        press("ok")
        let said = try await answer as? Bool
        XCTAssertEqual(said, true)
    }

    func testNoSignal() async throws {
        let lost = NSError(domain: NSURLErrorDomain, code: NSURLErrorNotConnectedToInternet, userInfo: [NSURLErrorFailingURLErrorKey: Site.page("/shows")!])
        screen.webView(screen.web, didFailProvisionalNavigation: nil, withError: lost)
        try await picture("8-no-signal")
        let button = find(UIButton.self, in: screen.view).first { $0.configuration?.title == "try again" }
        XCTAssertEqual(button?.isHidden, false)
        button?.sendActions(for: .touchUpInside)
        try await until("the page after trying again") { self.screen.web.url?.path() == "/shows" && button?.superview?.isHidden == true }
    }

    /// Presses a button on the box that's showing. UIKit has no public way to do that.
    private func press(_ title: String) {
        guard let box = screen.presentedViewController as? UIAlertController, let action = box.actions.first(where: { $0.title == title }),
              let block = action.value(forKey: "handler") else { return XCTFail("no \(title) button") }
        typealias Press = @convention(block) (UIAlertAction) -> Void
        unsafeBitCast(block as AnyObject, to: Press.self)(action)
        box.dismiss(animated: false)
    }

    private func find<Kind: UIView>(_ kind: Kind.Type, in view: UIView) -> [Kind] {
        view.subviews.flatMap { ($0 as? Kind).map { [$0] } ?? find(kind, in: $0) }
    }
}
