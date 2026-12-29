import { useState } from 'react';
import { Download } from 'lucide-react';
import { calendarFile } from '../lib/calendar';
import { currentTimeZone, formatDate, formatTime, logicalDayKey } from '../lib/time';
import type { GoalTime } from '../lib/goalTime';
import { Dialog } from './Dialog';
import { shareFile } from '../data/iosShare';

export function GoalCalendar({ block, title, close }: { block: GoalTime; title: string; close: () => void }) {
  const [include, setInclude] = useState(false);
  const [status, setStatus] = useState('');
  const name = include && title ? title : 'Focus time';
  const { start, end } = block;
  const overnight = logicalDayKey(start, 0) !== logicalDayKey(end, 0);
  const download = async () => {
    try {
      const data = new Blob([calendarFile(block, name)], { type: 'text/calendar;charset=utf-8' });
      const filename = 'focus-' + logicalDayKey(start, 0) + '.ics';
      if (import.meta.env.VITE_IOS === 'true') {
        const done = await shareFile(new File([data], filename, { type: data.type }));
        setStatus(done ? 'Open the saved event in your calendar.' : '');
        return;
      }
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.download = filename;
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus('Open the file in your calendar to add this event.');
    } catch {
      setStatus('Couldn’t save the file. Please try again.');
    }
  };
  return (
    <Dialog title="Save focus time" onClose={close}>
      <p className="sub">Download a single calendar event. Your notes, check-in and caffeine log stay private.</p>
      <div className="quote event-preview">
        <strong>{name}</strong>
        <p>
          {formatDate(start)} · {formatTime(start)} – {overnight && formatDate(end) + ' · '}
          {formatTime(end)}
        </p>
        <p className="sub">{currentTimeZone()}</p>
      </div>
      {title && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={include}
            onChange={() => {
              setInclude(!include);
              setStatus('');
            }}
          />
          Include goal title
        </label>
      )}
      <p className="sub">Anyone who can see your calendar may see this event. Later edits here won’t update it.</p>
      <div className="actions">
        <button type="button" className="btn btn--key" onClick={download}>
          <Download size={17} />
          Download .ics
        </button>
      </div>
      <p className="calendar-status" role="status">
        {status}
      </p>
    </Dialog>
  );
}
