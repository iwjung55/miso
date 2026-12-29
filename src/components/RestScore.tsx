import { Sunrise, ArrowUpRight } from 'lucide-react';
import { names, type Reading } from '../health/model';

export function RestScore({
  score,
  count,
  night,
  enabled,
}: {
  score: number | null;
  count: number;
  night?: Reading;
  enabled: boolean;
}) {
  const synced = enabled ? night : undefined;
  const rest = enabled ? synced?.score : score;
  if (rest == null) return null;
  const label = !synced ? 'Your ratings' : synced.source === 'apple' ? 'Sleep goal progress' : 'Rest score';
  return (
    <a className="rest-badge" href={enabled ? '#/health' : '#/patterns'}>
      <Sunrise size={19} /> {label}
      <strong>
        {rest}
        <small>/100</small>
      </strong>
      <span>{synced ? names[synced.source] : count + ' of 7 mornings'}</span>
      <ArrowUpRight size={16} />
    </a>
  );
}
