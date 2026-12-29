import Foundation

/// The web view has an ephemeral store. The one durable diary lives outside
/// its read scope and is only replaced after the complete edit is available.
struct DiaryFile {
    enum Failure: Error { case invalidDocument, invalidExport }
    private let directory: URL
    private var document: URL { directory.appendingPathComponent("diary.json") }

    init(root: URL) {
        directory = root.appendingPathComponent("Demi", isDirectory: true)
    }

    func read() throws -> String {
        do {
            let value = try String(contentsOf: document, encoding: .utf8)
            guard !value.isEmpty else { throw Failure.invalidDocument }
            return value
        } catch CocoaError.fileReadNoSuchFile {
            return ""
        }
    }

    static func sleepMarker(in value: String) throws -> SleepMarker {
        if value.isEmpty { return SleepMarker() }
        return try sleepMarker(in: Data(value.utf8))
    }

    private static func sleepMarker(in data: Data) throws -> SleepMarker {
        guard data.count <= 24 * 1024 * 1024,
              let diary = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let version = diary["version"] as? NSNumber, CFGetTypeID(version) != CFBooleanGetTypeID(), version == 1,
              let entries = diary["entries"] as? [[String: Any]],
              let preferences = diary["kv"] as? [String: Any] else { throw Failure.invalidDocument }
        // The UI opens entries by ID. A duplicate or missing ID would make
        // the replacement unreadable on the very next launch.
        // Match JavaScript's exact string identity even for canonically
        // equivalent imported IDs with different Unicode encodings.
        var ids = Set<Data>()
        for entry in entries {
            guard let id = entry["id"] as? String, !id.isEmpty, ids.insert(Data(id.utf8)).inserted else {
                throw Failure.invalidDocument
            }
        }
        let health = preferences["health"] as? [String: Any]
        let unlink = health?["unlink"] as? [String: Any]
        let session = (health?["apple"] as? String).flatMap(UUID.init(uuidString:))
        return SleepMarker(session: session, reset: preferences["resetKey"] as? String,
                           unlinking: unlink?["apple"] != nil)
    }

    /// Publish the marker to the bridge only after atomic replacement succeeds.
    func write(_ value: String) throws -> SleepMarker {
        let data = Data(value.utf8)
        let marker = try Self.sleepMarker(in: data)
        var folder = directory
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        // Exclude the parent before writing. Atomic replacements can lose
        // file-level attributes, while the parent remains excluded.
        var attributes = URLResourceValues()
        attributes.isExcludedFromBackup = true
        try folder.setResourceValues(attributes)
        try data.write(to: document, options: [.atomic, .completeFileProtection])
        return marker
    }
}

struct SleepMarker: Equatable {
    var session: UUID?
    var reset: String?
    var unlinking = false
}

/// A successful Health sheet allows the interface to propose a new opt-in.
/// It never starts a query. Only a matching pair of committed session IDs can
/// do that. The native half cannot be restored by a diary import.
final class SleepConsent {
    private let defaults: UserDefaults
    private let key = "demi.sleep.enabled"
    private var diary: SleepMarker?
    private var approved = false
    private(set) var revision = 0

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    var connected: Bool {
        guard let diary, !diary.unlinking, let session = diary.session else { return false }
        return defaults.string(forKey: key) == session.uuidString
    }

    /// Called strictly after the native confirmation and HealthKit request.
    func approve(request: Int) throws {
        guard request == revision, let diary, !diary.unlinking, !connected else {
            throw CancellationError()
        }
        approved = true
    }

    func reconcile(_ marker: SleepMarker, committedEdit: Bool) {
        let changed = diary != marker
        let erased = diary != nil && diary?.reset != marker.reset
        let pair = approved && committedEdit && !erased && !marker.unlinking &&
            marker.session != diary?.session
        if changed { cancelApproval() }
        diary = marker
        if pair, let session = marker.session { defaults.set(session.uuidString, forKey: key) }
        // Discard old Boolean preferences, orphaned approvals and stale sessions.
        if erased || !connected { defaults.removeObject(forKey: key) }
    }

    func cancelApproval() {
        revision += 1
        approved = false
    }

    func suspend() {
        cancelApproval()
        diary = nil
    }

    func disconnect() {
        cancelApproval()
        defaults.removeObject(forKey: key)
    }
}

struct SharedFile {
    let name: String
    let data: Data

    init(name: String, encoded: String) throws {
        guard name.count <= 64, encoded.utf8.count <= 32 * 1024 * 1024,
              let payload = Data(base64Encoded: encoded), !payload.isEmpty else {
            throw DiaryFile.Failure.invalidExport
        }
        if name == "miso-postcard.png" || name == "miso-visit.png" {
            guard payload.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]) else {
                throw DiaryFile.Failure.invalidExport
            }
        } else if name.wholeMatch(of: #/focus-[0-9]{4}-[0-9]{2}-[0-9]{2}\.ics/#) != nil {
            guard payload.starts(with: "BEGIN:VCALENDAR".utf8) else { throw DiaryFile.Failure.invalidExport }
        } else if name.wholeMatch(of: #/caffeine-log-[0-9]{4}-[0-9]{2}-[0-9]{2}\.json/#) != nil {
            guard let backup = try JSONSerialization.jsonObject(with: payload) as? [String: Any],
                  backup["app"] as? String == "caffeine-tracker", backup["entries"] is [[String: Any]],
                  let format = backup["format"] as? NSNumber, CFGetTypeID(format) != CFBooleanGetTypeID(),
                  format == 1, !Self.containsSleepData(backup) else { throw DiaryFile.Failure.invalidExport }
        } else {
            throw DiaryFile.Failure.invalidExport
        }
        self.name = name
        data = payload
    }

    // Check field names, never user-entered values. Manual rest ratings are
    // allowed. Provider summaries and connection preferences are not.
    private static func containsSleepData(_ value: Any) -> Bool {
        if let object = value as? [String: Any] {
            return object.contains { key, child in
                key == "health" || key == "wakeAt" || key == "asleepMin" || containsSleepData(child)
            }
        }
        return (value as? [Any])?.contains(where: containsSleepData) ?? false
    }

    static var container: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("Demi-exports", isDirectory: true)
    }

    func stage() throws -> URL {
        let folder = Self.container.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(name)
        do {
            try data.write(to: file, options: [.atomic, .completeFileProtection])
            return file
        } catch {
            Self.remove(file)
            throw error
        }
    }

    static func remove(_ file: URL) {
        let folder = file.deletingLastPathComponent()
        guard folder.deletingLastPathComponent() == container,
              UUID(uuidString: folder.lastPathComponent) != nil else { return }
        try? FileManager.default.removeItem(at: folder)
    }
}

/// Keep JSON parsing and file I/O off the main actor. Operations only touch
/// fixed paths owned by this app. No message can name an arbitrary path.
actor DiaryStorage {
    private let root: URL?

    init(root: URL? = nil) { self.root = root }

    func read() throws -> (String, SleepMarker) {
        let value = try diary().read()
        return (value, try DiaryFile.sleepMarker(in: value))
    }
    func write(_ value: String) throws -> SleepMarker { try diary().write(value) }
    func stage(_ name: String, _ encoded: String) throws -> URL {
        try SharedFile(name: name, encoded: encoded).stage()
    }
    private func diary() throws -> DiaryFile {
        if let root { return DiaryFile(root: root) }
        let root = try FileManager.default.url(for: .applicationSupportDirectory,
                                              in: .userDomainMask, appropriateFor: nil, create: true)
        return DiaryFile(root: root)
    }
}
