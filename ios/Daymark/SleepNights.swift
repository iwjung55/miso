import Foundation

struct SleepNight: Equatable {
    let id: String
    let wakeAt: Int64
    let asleepMin: Int

    var message: [String: Any] { ["id": id, "wakeAt": wakeAt, "asleepMin": asleepMin] }
}

struct SleepWindow {
    let now: Date
    let calendar: Calendar
    let firstWakeDay: Date
    let queryStart: Date

    init(now: Date = Date(), timeZone: TimeZone = .current) {
        self.now = now
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        self.calendar = calendar
        let today = calendar.startOfDay(for: now)
        firstWakeDay = calendar.date(byAdding: .day, value: -13, to: today)!
        // Include the evening before the oldest eligible wake date.
        queryStart = calendar.date(byAdding: .day, value: -1, to: firstWakeDay)!
    }

    // Input is exclusively HealthKit's asleep categories. A gap can join two
    // stages into one session, but never contributes to the minutes asleep.
    func nights(from samples: [DateInterval]) -> [SleepNight] {
        struct Session {
            var end: Date
            var seconds: TimeInterval
        }
        let intervals = samples.filter {
            $0.duration > 0 && $0.start >= queryStart && $0.end <= now
        }.sorted { $0.start < $1.start }
        var sessions: [Session] = []
        for interval in intervals {
            if var last = sessions.last, interval.start.timeIntervalSince(last.end) <= 90 * 60 {
                guard interval.end > last.end else { continue }
                last.seconds += interval.end.timeIntervalSince(max(last.end, interval.start))
                last.end = interval.end
                sessions[sessions.count - 1] = last
            } else {
                sessions.append(Session(end: interval.end, seconds: interval.duration))
            }
        }

        var main: [Date: Session] = [:]
        for session in sessions where session.end >= firstWakeDay && session.seconds >= 3 * 3600 {
            let day = calendar.startOfDay(for: session.end)
            if session.seconds > main[day]?.seconds ?? 0 { main[day] = session }
        }
        return main.keys.sorted(by: >).map { day in
            let session = main[day]!
            let date = calendar.dateComponents([.year, .month, .day], from: day)
            return SleepNight(
                id: String(format: "%04d-%02d-%02d", date.year!, date.month!, date.day!),
                wakeAt: Int64((session.end.timeIntervalSince1970 * 1000).rounded()),
                asleepMin: Int((session.seconds / 60).rounded())
            )
        }
    }
}
