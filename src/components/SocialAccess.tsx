import { StoryArt } from './StoryArt';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Dialog } from './Dialog';

const key = 'daymark:social-access';
function readAccess() {
  try {
    const value = localStorage.getItem(key);
    if (value === 'adult') return 'adult';
    if (Number(value) > Date.now()) return 'solo';
  } catch {
    /* Ask again when storage is unavailable. */
  }
  return 'ask';
}
export function forgetAccess() {
  try {
    localStorage.removeItem(key);
  } catch {}
  window.dispatchEvent(new Event('social-reset'));
}
export function useSocialAccess() {
  const [access, set] = useState(readAccess);
  useEffect(() => {
    const sync = () => set(readAccess());
    window.addEventListener('storage', sync);
    window.addEventListener('social-reset', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('social-reset', sync);
    };
  }, []);
  function answer(years: number) {
    const adult = years >= 18;
    try {
      localStorage.setItem(key, adult ? 'adult' : String(Date.now() + 86400000));
    } catch {
      /* Keep the result in memory only. */
    }
    set(adult ? 'adult' : 'solo');
  }
  return { access, answer };
}

export function TeaTerrace({ children }: { children: ReactNode }) {
  return (
    <div
      className="tea-terrace"
      aria-hidden="true"
      style={{ backgroundImage: 'url(' + import.meta.env.BASE_URL + 'shore.webp)' }}
    >
      {children}
    </div>
  );
}

export function SocialAccess({ access, answer }: ReturnType<typeof useSocialAccess>) {
  const close = () => location.replace('#/');
  return (
    <Dialog title="Time with friends" onClose={close}>
      <div className="tea social-access">
        <TeaTerrace>
          <StoryArt />
        </TeaTerrace>
        {access === 'solo' ? (
          <>
            <p role="status">
              Friends and tea breaks are for adults. Your diary stays on this device. Caffeine estimates are
              designed for adults.
            </p>
            <button className="btn btn--key" onClick={close}>
              Back to my diary
            </button>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const input = event.currentTarget.querySelector('input')!;
              const years = Number(input.value);
              if (input.checkValidity() && Number.isInteger(years)) {
                input.value = '';
                answer(years);
              }
            }}
          >
            <p className="social-lead">
              Meet for tea or send Miso for a visit. You need to be 18 or older to join.
            </p>
            <label className="social-age">
              Age in years
              <input
                type="text"
                inputMode="numeric"
                pattern="[1-9][0-9]?|1[01][0-9]|12[0-9]|0"
                required
                autoComplete="off"
                title="Enter your age in whole years"
                aria-describedby="age-privacy"
              />
            </label>
            <p id="age-privacy" className="sub">
              Your browser remembers and shares only whether you’re eligible. Your age stays on this screen.
            </p>
            <details>
              <summary>
                What friends can see <ChevronDown size={17} aria-hidden />
              </summary>
              <p>
                Use a nickname. Your name and scarf appear to the people you connect with. The server keeps
                your circle and visits until you remove the connection or delete your profile. Temporary rooms
                expire within a day.
              </p>
              <p>
                Circle friends see only the visits, check-ins and reactions you send. Check-ins expire after
                24 hours. Drinks and imported sleep stay private. A separate temporary game lets you choose to
                share a manual rating average. One rating can reveal a whole morning.
              </p>
            </details>
            <button className="btn btn--key">Continue</button>
            <button type="button" className="text-btn" onClick={close}>
              Maybe later
            </button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
