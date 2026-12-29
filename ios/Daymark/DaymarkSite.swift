import Foundation

struct DaymarkSite {
    let home: URL
    private let host: String
    private let port: Int

    init?(_ base: String) {
        guard let url = URL(string: base), url.scheme == "https",
              let host = url.host?.lowercased(), !host.isEmpty,
              url.user == nil, url.password == nil, url.query == nil,
              url.fragment == nil, base.hasSuffix("/"),
              (1...65535).contains(url.port ?? 443),
              !Self.isProvider(url) else { return nil }
        self.home = url
        self.host = host
        self.port = url.port ?? 443
    }

    // WKSecurityOrigin reports 0 for an implicit port.
    func matches(scheme: String, host: String, port: Int) -> Bool {
        scheme == "https" && self.host == host.lowercased() && self.port == (port == 0 ? 443 : port)
    }

    func contains(_ url: URL?) -> Bool {
        guard let url, url.user == nil, url.password == nil else { return false }
        return url.scheme == "https" && url.host?.lowercased() == host && (url.port ?? 443) == port
    }

    // Research links are opened outside the web view that holds the sleep bridge.
    static func externalLink(_ url: URL, support: String?) -> Bool {
        guard url.user == nil, url.password == nil, url.query == nil,
              url.fragment == nil else { return false }
        if url.scheme == "mailto", let support, !support.isEmpty {
            return url.absoluteString == "mailto:" + support
        }
        guard url.scheme == "https", let host = url.host?.lowercased(),
              (url.port ?? 443) == 443 else { return false }
        return ["pubmed.ncbi.nlm.nih.gov", "pmc.ncbi.nlm.nih.gov", "www.nccih.nih.gov",
                "www.fda.gov", "www.canada.ca", "www.efsa.europa.eu"].contains(host)
    }

    static func isProvider(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased() else { return false }
        return url.scheme == "https" && (url.port ?? 443) == 443 &&
            url.user == nil && url.password == nil &&
            ["api.prod.whoop.com", "id.whoop.com"].contains(host)
    }

    static func startsAuthorization(_ url: URL) -> Bool {
        isProvider(url) && url.host?.lowercased() == "api.prod.whoop.com" &&
            url.path == "/oauth/oauth2/auth"
    }
}
