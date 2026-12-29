import Foundation

/// Only the exact document in the signed app bundle may navigate or call a
/// native handler. Hash routing stays within that document.
struct DaymarkSite {
    let home: URL
    private let canonical: URL

    init?(_ url: URL) {
        guard url.isFileURL, url.lastPathComponent == "index.html", url.host?.isEmpty != false,
              url.query == nil, url.fragment == nil, url.user == nil, url.port == nil else { return nil }
        home = url
        canonical = url.standardizedFileURL.resolvingSymlinksInPath()
    }

    func contains(_ url: URL?) -> Bool {
        guard let url, url.isFileURL, url.host?.isEmpty != false, url.query == nil,
              url.user == nil, url.password == nil, url.port == nil else { return false }
        return URL(fileURLWithPath: url.path).standardizedFileURL.resolvingSymlinksInPath() == canonical
    }

    func supportAddress() -> String? {
        guard let file = try? FileHandle(forReadingFrom: home) else { return nil }
        defer { try? file.close() }
        guard let data = try? file.read(upToCount: 16384) else { return nil }
        return Self.supportAddress(in: String(decoding: data, as: UTF8.self))
    }

    // Only the address in the packaged support contact can be opened. Never
    // accept an arbitrary recipient, attachment, or query from web content.
    static func supportAddress(in head: String) -> String? {
        let prefix = #"<meta name="demi-support" content=""#
        guard let start = head.range(of: prefix)?.upperBound,
              let end = head[start...].firstIndex(of: "\"") else { return nil }
        let email = String(head[start..<end])
        guard email.count <= 254, email.range(of: #"^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"#,
                                              options: .regularExpression) != nil else { return nil }
        return email
    }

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
}
