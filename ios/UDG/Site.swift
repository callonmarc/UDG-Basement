import Foundation

/// The website the app shows, and what counts as part of it.
enum Site {
    static let home: URL = {
        #if DEBUG
        // Tests run against a copy of the site on the same Mac.
        if let test = ProcessInfo.processInfo.environment["UDG_URL"], let url = URL(string: test) { return url }
        #endif
        return URL(string: "https://udgbasement.com/")!
    }()

    static func owns(_ url: URL) -> Bool {
        url.scheme == home.scheme && url.host() == home.host() && url.port == home.port
    }

    /// A page on the site, or nil when it points anywhere else.
    static func page(_ path: String) -> URL? {
        guard let url = URL(string: path, relativeTo: home)?.absoluteURL, owns(url) else { return nil }
        return url
    }

    static func path(of url: URL) -> String {
        var path = url.path(percentEncoded: true)
        if path.isEmpty { path = "/" }
        if let query = url.query(percentEncoded: true) { path += "?" + query }
        if let fragment = url.fragment(percentEncoded: true) { path += "#" + fragment }
        return path
    }

    /// Beats and songs carry their name in the link.
    static func fileName(in url: URL) -> String? {
        let name = URLComponents(url: url, resolvingAgainstBaseURL: true)?.queryItems?.first { $0.name == "name" }?.value ?? ""
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:").union(.controlCharacters).union(.newlines)).joined(separator: " ")
        let short = String(safe.drop { $0 == "." || $0 == " " }.prefix(80))
        return short.isEmpty ? nil : short
    }

    /// Pulling down or swiping back here would throw away a clip or fight the page.
    static func isStudio(_ url: URL?) -> Bool { url?.path() == "/studio" }

    static func canPull(_ url: URL?) -> Bool {
        guard let path = url?.path() else { return false }
        return !["/studio", "/clips"].contains(path) && !path.hasPrefix("/messages/")
    }
}
