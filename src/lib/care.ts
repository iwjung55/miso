import { logicalDayKey } from './time';

export type CareAction = 'feed' | 'pet' | 'play';
export type CareLog = Record<string, Partial<Record<CareAction, true>>>;
export function markCare(log: CareLog, day: string, action: CareAction): CareLog {
  if (log[day]?.[action]) return log;
  return { ...log, [day]: { ...log[day], [action]: true } };
}

// Use calendar ordinals, so a 23- or 25-hour day still costs exactly one
// heart. Sleep is an in-memory bonus on the morning after the rated night.
// No health values or derived scores are copied into the care log.
const ordinal = (key: string) => Date.parse(key + 'T00:00:00Z') / 86400000;
export function life(log: CareLog, nights: Record<string, unknown>, now: number, reset: number) {
  const day = logicalDayKey(now, reset);
  const end = ordinal(day);
  const today = log[day] ?? {};
  const activity = new Map<number, number>();
  let days = 0;
  for (const [key, actions] of Object.entries(log)) {
    if (key > day) continue;
    days++;
    activity.set(ordinal(key), Object.keys(actions).length);
  }
  for (const key of Object.keys(nights)) {
    if (key >= day) continue;
    const morning = ordinal(key) + 1;
    activity.set(morning, (activity.get(morning) ?? 0) + 1);
  }
  const dates = [...activity.keys()].sort((a, b) => a - b);
  let hearts = 1;
  let last = dates[0] ?? end;
  for (const date of dates) {
    hearts = Math.min(3, Math.max(0, hearts - (date - last)) + activity.get(date)!);
    last = date;
  }
  hearts = Math.max(0, hearts - (end - last));
  let streak = 0;
  const latest = activity.has(end) ? end : end - 1;
  while (activity.has(latest - streak)) streak++;
  const next: CareAction | undefined = !today.feed
    ? 'feed'
    : !today.pet
      ? 'pet'
      : !today.play
        ? 'play'
        : undefined;
  return { day, today, hearts, streak, next, days };
}
