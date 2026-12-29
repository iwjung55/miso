import Foundation

// Run with ios/test.sh. All records are synthetic. No device or Health access.
let parser = ISO8601DateFormatter()
func time(_ iso: String) -> Date { parser.date(from: iso)! }
let now = time("2026-03-16T23:00:00Z")
let utc = SleepWindow(now: now, timeZone: TimeZone(secondsFromGMT: 0)!)
let base = time("2026-03-15T22:00:00Z")
func asleep(_ minute: Int, _ end: Int) -> DateInterval {
    DateInterval(start: base.addingTimeInterval(Double(minute * 60)),
                 end: base.addingTimeInterval(Double(end * 60)))
}

precondition(utc.nights(from: []).isEmpty)
precondition(utc.nights(from: [asleep(1000, 1060)]).isEmpty)
let staged = [asleep(90, 170), asleep(0, 120), asleep(70, 110), asleep(90, 170),
              asleep(200, 490), asleep(850, 1050)]
let night = SleepNight(id: "2026-03-16", wakeAt: Int64((base.timeIntervalSince1970 + 490 * 60) * 1000),
                       asleepMin: 460)
precondition(utc.nights(from: staged) == [night]) // 30 min awake. Ignore smaller session.
precondition(utc.nights(from: staged.reversed()) == [night])
precondition(utc.nights(from: [asleep(0, 180), asleep(271, 530)])[0].asleepMin == 259)
precondition(utc.nights(from: [asleep(0, 180), asleep(270, 530)])[0].asleepMin == 440)
precondition(utc.nights(from: [asleep(1150, 1560)]).isEmpty) // ends in the future
let historical = (0...16).map { asleep(-1440 * $0, -1440 * $0 + 420) }
let fortnight = utc.nights(from: historical)
precondition(fortnight.count == 14 && fortnight.last?.id == "2026-03-03")
let pacific = SleepWindow(now: now, timeZone: TimeZone(identifier: "America/Los_Angeles")!)
let spring = DateInterval(start: time("2026-03-07T23:00:00-08:00"), end: time("2026-03-08T07:00:00-07:00"))
let dst = pacific.nights(from: [spring])
precondition(dst.count == 1 && dst[0].asleepMin == 420 && dst[0].id == "2026-03-08")
precondition(pacific.nights(from: [asleep(0, 250)]).first?.id == "2026-03-15")

for invalid in ["", "https://", "http://host/", "https://name@host/", "https://host/app",
                "https://host:0/", "https://host:65536/", "https://host/?q=/", "https://id.whoop.com/"] {
    precondition(DaymarkSite(invalid) == nil, invalid)
}
let site = DaymarkSite("https://sleep.example:9443/daymark/")!
precondition(site.contains(URL(string: "https://sleep.example:9443/daymark/#/health")))
precondition(!site.contains(URL(string: "https://sleep.example/")))
precondition(!site.contains(URL(string: "https://sleep.example.evil.example:9443/")))
precondition(!site.contains(URL(string: "https://name@sleep.example:9443/")))
precondition(!site.matches(scheme: "https", host: "sleep.example", port: 0))
precondition(!site.matches(scheme: "http", host: "sleep.example", port: 9443))
precondition(site.matches(scheme: "https", host: "sleep.example", port: 9443))
precondition(DaymarkSite("https://sleep.example/")!.matches(scheme: "https", host: "sleep.example", port: 0))
let auth = URL(string: "https://api.prod.whoop.com/oauth/oauth2/auth?client_id=test")!
precondition(DaymarkSite.startsAuthorization(auth) && !site.contains(auth))
precondition(!DaymarkSite.isProvider(URL(string: "https://id.whoop.com:444/")!))
precondition(!DaymarkSite.isProvider(URL(string: "https://id.whoop.com.example/")!))
precondition(!DaymarkSite.startsAuthorization(URL(string: "https://id.whoop.com/oauth/oauth2/auth")!))
let support = "help@example.org"
func external(_ value: String) -> Bool {
    DaymarkSite.externalLink(URL(string: value)!, support: support)
}
precondition(external("https://pubmed.ncbi.nlm.nih.gov/39377163/"))
precondition(!external("https://pubmed.ncbi.nlm.nih.gov.example/"))
precondition(!external("https://www.fda.gov:444/"))
precondition(!external("http://www.fda.gov/"))
precondition(external("mailto:help@example.org"))
precondition(!external("mailto:help@example.org?bcc=test@example.org"))
precondition(!external("mailto:other@example.org"))
print("Demi sleep, origin and external link checks passed.")
