# Focus timing — design

Date: 2026-10-05 · Status: approved in brainstorming

## Goal

Make the peak-focus period unmistakable, and use drink times to show *when*
the user is in focus — today, across days, and when to drink to be sharp on
time. Drinks remain the only input.

## Decisions (with the owner)

| Topic | Decision |
|---|---|
| Showing peak focus | **Focus window bar** under the chart + ruled range edges + thicker in-range trace |
| Readings | Add **Focus window** as a fifth reading; **Crash stays** |
| Time-of-day features | All three: focus timing across days, best time to drink, clearer time when logging |

## 1. Focus windows (shared logic)

`src/advice/focus.ts`, pure:

```ts
interface FocusWindow { start: number; end: number; peakAt: number; peakMg: number }
focusWindows(doses, params, floorMg, ceilingMg, from, to, stepMs = 5 min): FocusWindow[]
```

A window is a maximal run of samples with `floor ≤ active ≤ ceiling`
(5-min resolution). Windows shorter than 15 min are dropped (noise at the
edges). Time above the ceiling is not focus. Used by the chart, readings,
archive and best-time. Computed on read; never stored.

## 2. Chart

- Range edges: dashed green rules at floor and ceiling across the plot,
  labelled at the left inside the paper ("70 mg", "210 mg"); band fill
  stronger (≈14% light, 12% dark) across focus hours.
- **Focus lane** below the hour labels: one solid bar per window in the
  chart's print green; the part after "now" is lighter (projected). Label
  "FOCUS 9:40 AM – 1:15 PM" placed on/beside the longest window; a small
  notch at the peak.
- Trace segments inside a window are drawn at 3px (vs 2.25px).
- Bottom margin grows to fit the lane; mobile keeps it legible (labels
  shorten to "9:40–1:15").

## 3. Readings: Focus window (new, first)

Value / note by state:

| State | Value | Note |
|---|---|---|
| In a window now | "Now → 1:15 PM" | "Peak ≈125 mg at 10:30 AM" |
| A window later today | "9:40 AM – 1:15 PM" | "Peak ≈125 mg at 10:30 AM" |
| Window already ended today | "9:40 AM – 1:15 PM" | "Ended at 1:15 PM" |
| Caffeine today, never reaches range | "—" | "Today's caffeine stays below your range" |
| No caffeine yet | "—" | "Your first drink starts one" |

Crash stays as is. Desktop: five stacked channels. ≤900px: Focus window
spans the full width above the 2×2 grid.

## 4. Focus timing across days (archive)

- Each day strip draws that day's focus windows (doses up to 24 h before
  the strip start included, so carry-over counts) as green bars behind the
  drink ticks.
- Summary above the strips: "Usually in focus 9:45 AM – 12:30 PM" = median
  start and median end of each day's longest window over the last 14 days.
  Needs ≥ 3 days with a window; otherwise "N more days with a focus window
  to learn your usual timing".
- Each strip's accessible summary adds "in focus 9:40 AM–1:15 PM".

## 5. Best time to drink

`bestFirstDrinkTime(usualMg, settings, profile, day)`: simulate the usual
first drink at 5-min steps from focus start − 3 h to focus start; choose the
**latest** time whose curve is ≥ floor at focus start (enters range by the
start of focus hours); if none reaches the floor by then, choose the time
that maximizes in-range minutes during the first 3 focus hours.

Shown when the suggestion is "outside, before focus hours" and no drink yet
today: "Have a drip coffee at ~8:25 AM to be sharp by 9:00 AM." If the
user's median first-drink time (learned) is ≥ 20 min later than the best
time, add: "You usually start at 9:40, so focus begins ~10:10."

## 6. Clearer time when logging

The add sheet replaces the "When" select with a header line
"Logging for **9:05 AM** (now)" and chips **Now · 15 min · 30 min ·
1 h ago · Pick time**. "Pick time" reveals a native time input. Times
later than now mean yesterday (unchanged rule).

## Testing

- `focusWindows`: one dose → one window with bounds matching the model;
  sub-floor dose → none; two spaced doses → merged window when the level
  never drops below floor; level above ceiling splits windows; < 15 min
  windows dropped.
- `bestFirstDrinkTime`: result reaches floor at focus start and a 10-min
  later time does not; fallback path when the usual drink is too small.
- Archive summary: locked under 3 days; median computation.
- Browser: desktop, phone, dark mode.

## Out of scope

Push reminders for the best time; per-weekday patterns; any new input.
