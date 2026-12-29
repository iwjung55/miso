import Foundation
import HealthKit

@MainActor
final class SleepConnection {
    private let store = HKHealthStore.isHealthDataAvailable() ? HKHealthStore() : nil
    private let consentKey = "daymark.sleep.enabledFor"
    private let site: String
    private var revision = 0
    private var observer: HKObserverQuery?
    var onChange: (() -> Void)?
    var visible = false {
        didSet {
            if visible != oldValue { updateObserver() }
        }
    }

    init(site: DaymarkSite) {
        self.site = site.home.absoluteString
    }

    var available: Bool { store != nil }
    var connected: Bool { available && UserDefaults.standard.string(forKey: consentKey) == site }
    var status: [String: Bool] { ["available": available, "connected": connected] }

    // Called only after the person accepts the native confirmation. Successful
    // completion is not evidence that HealthKit granted read access.
    func connect() async throws {
        guard let store else { return }
        let request = revision
        try await store.requestAuthorization(toShare: [], read: [HKCategoryType(.sleepAnalysis)])
        guard revision == request else { throw CancellationError() }
        UserDefaults.standard.set(site, forKey: consentKey)
        updateObserver()
    }

    func disconnect() {
        revision += 1
        UserDefaults.standard.removeObject(forKey: consentKey)
        updateObserver()
    }

    private func updateObserver() {
        if let observer { store?.stop(observer) }
        observer = nil
        guard visible, connected, let store else { return }
        let query = HKObserverQuery(sampleType: HKCategoryType(.sleepAnalysis), predicate: nil) {
            [weak self] query, done, error in
            Task { @MainActor in
                defer { done() }
                guard let self, self.observer === query, error == nil else { return }
                self.onChange?()
            }
        }
        observer = query
        store.execute(query)
    }

    func sync() async throws -> [SleepNight] {
        guard connected, let store else { return [] }
        let request = revision
        let window = SleepWindow()
        let range = HKQuery.predicateForSamples(withStart: window.queryStart, end: window.now,
                                                options: [.strictStartDate, .strictEndDate])
        let asleep = HKCategoryValueSleepAnalysis.predicateForSamples(equalTo: HKCategoryValueSleepAnalysis.allAsleepValues)
        let filter = NSCompoundPredicate(andPredicateWithSubpredicates: [range, asleep])
        let query = HKSampleQueryDescriptor(
            predicates: [.categorySample(type: HKCategoryType(.sleepAnalysis), predicate: filter)],
            sortDescriptors: []
        )
        let samples = try await query.result(for: store)
        guard revision == request, connected else { throw CancellationError() }
        return window.nights(from: samples.map { DateInterval(start: $0.startDate, end: $0.endDate) })
    }
}
