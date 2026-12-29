import './circle.css';
import { nativeApp } from '../lib/platform';
import { updateSettings, useAppState } from '../data/store';
import { useState, useEffect } from 'react';
import { furColors, scarves, type Scarf } from '../lib/miso';
import { InkCat } from './Ink';
const key = 'miso-walk';
function enabled() {
  if (nativeApp) return false;
  try {
    return localStorage.getItem(key) === 'yes';
  } catch {
    return false;
  }
}
export function RoamSwitch() {
  const [webValue, set] = useState(enabled);
  const [issue, warn] = useState(false);
  const state = useAppState();
  const value = nativeApp ? !!state.settings.misoRoam : webValue;
  return (
    <button
      className="roam-switch"
      role="switch"
      aria-checked={value}
      onClick={() => {
        if (nativeApp) {
          warn(false);
          void updateSettings({ misoRoam: !value }).catch(() => warn(true));
          return;
        }
        try {
          localStorage.setItem(key, value ? 'no' : 'yes');
        } catch {
          return;
        }
        set(!value);
        window.dispatchEvent(new Event('roam'));
      }}
    >
      Let Miso roam
      {issue && <small role="alert">Couldn’t save. Try again.</small>}
      <span />
    </button>
  );
}
export function Roam({ scarf, sleepy }: { scarf: Scarf; sleepy: boolean }) {
  const [webValue, set] = useState(enabled);
  const state = useAppState();
  const on = nativeApp ? !!state.settings.misoRoam : webValue;
  useEffect(() => {
    if (nativeApp) return;
    const sync = () => set(enabled());
    const events = ['storage', 'circle-clear', 'roam'];
    events.forEach((e) => window.addEventListener(e, sync));
    return () => events.forEach((e) => window.removeEventListener(e, sync));
  }, []);
  if (!on) return null;
  return (
    <div className="roamer" aria-hidden="true" data-sleepy={sleepy}>
      <svg
        viewBox="0 0 122 93"
        stroke="#192942"
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth="3"
        fill={furColors.miso}
      >
        <ellipse cx="62" cy="88" rx="46" ry="4" fill="#231e3d22" stroke="none" />
        <g className="walking-tail">
          <path d="M38 62Q6 69 12 24Q12 12 20 16Q24 18 22 32T40 51Z" fill="#26364f" />
        </g>
        {[36, 74, 49, 87].map((x, i) => (
          <path
            className={'paw paw' + i}
            key={x}
            d={'M' + x + ' 61v21q0 6 6 6h7q6-5-2-11V60'}
            fill={i < 2 ? '#c6c8cb' : furColors.miso}
          />
        ))}
        <g className="walking-body">
          <path d="M26 64q-1-21 24-21h28q25 2 22 20Q82 76 56 71Q32 72 26 64Z" />
          <path fill={scarves[scarf]} d="M67 43l31 5-2 12q-22 0-33-9Z" />
          <path d="M69 46l-19-8 7 9-13 4 23 2Z" fill={scarves[scarf]} strokeWidth="1.8" />
          <path d="M27 58q4-14 19-14l-4 4 3 1-6 5-2-3-5 6Z" fill="#192942" stroke="none" />
          <InkCat
            portrait
            x={32}
            y={-3}
            size={101}
            scarf={scarf}
            pose={sleepy ? 'purring' : 'sitting'}
            target={{ x: 240, y: 91 }}
          />
        </g>
      </svg>
    </div>
  );
}
