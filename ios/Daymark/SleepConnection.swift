import Foundation
import HealthKit

/// Only this adapter touches HealthKit. Tests use a synthetic source and run
/// the actual observer lifecycle, consent state and message handler.
@MainActor
protocol SleepSource: AnyObject {
    func authorize() async throws
    func observe(_ changed: @escaping @MainActor @Sendable () -> Void)
    func stopObserving()
    func nights() async throws -> [SleepNight]
}

@MainActor
private final class HealthKitSleepSource: SleepSource {
    private let store: HKHealthStore
    private var observer: HKObserverQuery?

    init?() {
        guard HKHealthStore.isHealthDataAvailable() else { return nil }
        store = HKHealthStore()
    }

    func authorize() async throws {
        try await store.requestAuthorization(toShare: [], read: [HKCategoryType(.sleepAnalysis)])
    }

    func observe(_ changed: @escaping @MainActor @Sendable () -> Void) {
        let query = HKObserverQuery(sampleType: HKCategoryType(.sleepAnalysis), predicate: nil) {
            [weak self] query, done, error in
            // Foreground-only invalidation, with no background delivery.
            // Acknowledge on HealthKit's queue after scheduling the refresh.
            defer { done() }
            guard error == nil else { return }
            Task { @MainActor in
                guard let self, self.observer === query else { return }
                changed()
            }
        }
        observer = query
        store.execute(query)
    }

    func stopObserving() {
        if let observer { store.stop(observer) }
        observer = nil
    }

    func nights() async throws -> [SleepNight] {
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
        return window.nights(from: samples.map { DateInterval(start: $0.startDate, end: $0.endDate) })
    }
}

@MainActor
final class SleepConnection {
    private let source: SleepSource?
    private let consent: SleepConsent
    private var generation = 0
    var onChange: (() -> Void)?
    var visible = false {
        didSet {
            if visible != oldValue { updateObserver() }
        }
    }

    convenience init() {
        self.init(source: HealthKitSleepSource(), consent: SleepConsent())
    }

    init(source: SleepSource?, consent: SleepConsent) {
        self.source = source
        self.consent = consent
    }

    var available: Bool { source != nil }
    var connected: Bool { available && consent.connected }
    var status: [String: Bool] { ["available": available, "connected": connected] }

    func beginConfirmation() -> Int {
        consent.cancelApproval()
        return consent.revision
    }

    // Called only after the person accepts the native confirmation. Successful
    // completion is not evidence that HealthKit granted read access.
    func connect(request: Int) async throws {
        guard visible, let source, request == consent.revision else { throw CancellationError() }
        try await source.authorize()
        try consent.approve(request: request)
    }

    func reconcile(_ marker: SleepMarker, committedEdit: Bool) {
        let previous = connected
        consent.reconcile(marker, committedEdit: committedEdit)
        if connected != previous { updateObserver() }
    }

    func cancelApproval() { consent.cancelApproval() }

    func suspend() {
        consent.suspend()
        updateObserver()
    }

    func disconnect() {
        consent.disconnect()
        updateObserver()
    }

    private func updateObserver() {
        // A query issued before lock must not publish after a quick unlock.
        generation += 1
        source?.stopObserving()
        guard visible, connected else { return }
        source?.observe { [weak self] in self?.onChange?() }
    }

    func sync() async throws -> [SleepNight] {
        guard visible, connected, let source else { throw CancellationError() }
        let request = generation
        let nights = try await source.nights()
        guard visible, generation == request, connected else { throw CancellationError() }
        return nights
    }
}
