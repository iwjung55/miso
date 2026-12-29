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
  const rest = enabled ? night?.score : score;
  if (rest == null) return null;
  return (
    <a className="rest-badge" href={enabled ? '#/health' : '#/patterns'}>
      <Sunrise size={19} /> Rest score
      <strong>
        {rest}
        <small>/100</small>
      </strong>
      <span>{night ? names[night.source] : count + ' of 7 mornings'}</span>
      <ArrowUpRight size={16} />
    </a>
  );
}
