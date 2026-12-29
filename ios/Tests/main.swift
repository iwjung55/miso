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

let home = URL(fileURLWithPath: "/Demi.app/Web/index.html")
let site = DaymarkSite(home)!
precondition(site.contains(home))
precondition(site.contains(URL(string: "file:///Demi.app/Web/index.html#/health")))
for invalid in ["https://host/index.html", "http://host/", "file://server/Demi.app/Web/index.html",
                "file:///Demi.app/Web/index.html?foo=bar", "file:///Demi.app/Web/index2.html",
                "file:///tmp/index.html", "file:///Demi.app/Web/../index.html",
                "file:///Demi.app/Web/%2e%2e/Info.plist", "data:text/plain,Demi", "about:blank"] {
    precondition(!site.contains(URL(string: invalid)), invalid)
}
precondition(DaymarkSite(URL(string:"https://example.org/index.html")!) == nil)
precondition(DaymarkSite.supportAddress(in: #"<meta name="demi-support" content="help@example.org">"#) == "help@example.org")
precondition(DaymarkSite.supportAddress(in: #"<meta name="demi-support" content="help@example.org?bcc=unknown">"#) == nil)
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
let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
defer { try? FileManager.default.removeItem(at: root) }
let file = DiaryFile(root: root)
let initial = try file.read()
precondition(initial.isEmpty)
let document = #"{"version":1,"entries":[{"id":"test"}],"kv":{"health":{"apple":"07b19392-33f3-4cb9-b547-96ae39dea849"}}}"#
let marker = try file.write(document)
let copy = try file.read()
precondition(marker.session != nil && !marker.unlinking && copy == document)
let exclusion = try root.appendingPathComponent("Demi").resourceValues(forKeys: [.isExcludedFromBackupKey])
precondition(exclusion.isExcludedFromBackup == true)
for invalid in ["", "null", "{}", #"{"version":2,"entries":[],"kv":{}}"#,
                #"{"version":true,"entries":[],"kv":{}}"#,
                #"{"version":1,"entries":[{}],"kv":{}}"#,
                #"{"version":1,"entries":[{"id":"x"},{"id":"x"}],"kv":{}}"#] {
    precondition((try? file.write(invalid)) == nil)
}
let unchanged = try file.read()
precondition(unchanged == document)
let cleared = #"{"version":1,"entries":[],"kv":{"health":{"unlink":{"apple":"session"}}}}"#
let shouldDisconnect = try file.write(cleared)
let erased = try file.read()
precondition(shouldDisconnect.unlinking && shouldDisconnect.session == nil && erased == cleared)
let afterReplacement = try root.appendingPathComponent("Demi").resourceValues(forKeys: [.isExcludedFromBackupKey])
precondition(afterReplacement.isExcludedFromBackup == true)

// Native opt-in is one half of a pair. Approval stays in memory until a
// fresh diary marker has actually been saved.
let suite = "DemiConsentTests." + UUID().uuidString
let defaults = UserDefaults(suiteName: suite)!
defer { defaults.removePersistentDomain(forName: suite) }
let key = "demi.sleep.enabled"
let consent = SleepConsent(defaults: defaults)
let empty = SleepMarker()
defaults.set(true, forKey: key)
precondition(!consent.connected)
consent.reconcile(marker, committedEdit: false)
precondition(!consent.connected && defaults.object(forKey: key) == nil)
defaults.set(UUID().uuidString, forKey: key)
consent.reconcile(marker, committedEdit: false)
precondition(!consent.connected && defaults.object(forKey: key) == nil)
consent.reconcile(empty, committedEdit: false)
try consent.approve(request: consent.revision)
consent.reconcile(empty, committedEdit: false) // edit reads current snapshot
precondition(!consent.connected && defaults.object(forKey: key) == nil)
consent.reconcile(marker, committedEdit: true)
precondition(consent.connected)
let relaunched = SleepConsent(defaults: defaults)
precondition(!relaunched.connected)
relaunched.reconcile(marker, committedEdit: false)
precondition(relaunched.connected)
relaunched.reconcile(shouldDisconnect, committedEdit: true)
precondition(!relaunched.connected && defaults.object(forKey: key) == nil)
precondition((try? relaunched.approve(request: relaunched.revision)) == nil)

consent.reconcile(empty, committedEdit: false)
try consent.approve(request: consent.revision)
consent.suspend() // page lost before opt-in was committed
consent.reconcile(marker, committedEdit: true)
precondition(!consent.connected)
consent.reconcile(empty, committedEdit: false)
try consent.approve(request: consent.revision)
consent.cancelApproval() // write failed
consent.reconcile(marker, committedEdit: true)
precondition(!consent.connected)
consent.reconcile(empty, committedEdit: false)
let beforeErase = consent.revision
try consent.approve(request: beforeErase)
consent.reconcile(SleepMarker(reset: "new"), committedEdit: true)
precondition((try? consent.approve(request: beforeErase)) == nil)
consent.reconcile(SleepMarker(session: UUID(), reset: "new"), committedEdit: true)
precondition(!consent.connected)
defaults.set(marker.session!.uuidString, forKey: key)
consent.reconcile(empty, committedEdit: true) // erase without an unlink record
precondition(!consent.connected && defaults.object(forKey: key) == nil)
try consent.approve(request: consent.revision)
consent.reconcile(marker, committedEdit: true)
precondition(consent.connected)
consent.disconnect()
precondition(!consent.connected && defaults.object(forKey: key) == nil)

let png = Data([137, 80, 78, 71, 13, 10, 26, 10]).base64EncodedString()
let calendar = Data("BEGIN:VCALENDAR\r\nEND:VCALENDAR".utf8).base64EncodedString()
let backup = Data(#"{"app":"caffeine-tracker","entries":[],"format":1}"#.utf8).base64EncodedString()
for (name, data) in [("miso-postcard.png", png), ("miso-visit.png", png),
                     ("focus-2026-12-31.ics", calendar), ("caffeine-log-2026-12-31.json", backup)] {
    let export = try SharedFile(name: name, encoded: data)
    precondition(export.name == name && export.data.base64EncodedString() == data)
    let url = try export.stage()
    let staged = try Data(contentsOf: url)
    precondition(staged == export.data)
    SharedFile.remove(url)
    precondition(!FileManager.default.fileExists(atPath: url.deletingLastPathComponent().path))
}
let safeName = "caffeine-log-2026-12-31.json"
for invalid in [#"{"app":"caffeine-tracker","entries":[],"format":true}"#,
                #"{"app":"caffeine-tracker","entries":[],"format":1,"settings":{"health":{"apple":"id"}}}"#,
                #"{"app":"caffeine-tracker","entries":[{"wakeAt":234}],"format":1}"#,
                #"{"app":"caffeine-tracker","entries":[],"format":1,"rest":[{"asleepMin":420}]}"#] {
    precondition((try? SharedFile(name: safeName, encoded: Data(invalid.utf8).base64EncodedString())) == nil)
}
let note = #"{"app":"caffeine-tracker","entries":[],"format":1,"goals":[{"note":"health and wakeAt"}]}"#
let backupWithNote = try SharedFile(name: safeName, encoded: Data(note.utf8).base64EncodedString())
precondition(backupWithNote.data == Data(note.utf8))
for invalid in ["../miso-postcard.png", "..", "miso-postcard.png\n", "/tmp/miso-visit.png", "item.html",
                "focus-2026-12-01.ics", "caffeine-log-2026-12-31.json"] {
    precondition((try? SharedFile(name: invalid, encoded: png)) == nil)
}
print("Demi sleep, navigation, protected diary and share checks passed.")
