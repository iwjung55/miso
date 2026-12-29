import { nativeApp } from '../lib/platform';
import notices from '../release/notices.json';
import { ArrowLeft } from 'lucide-react';
import './notice.css';

const titles = {
  privacy: 'Privacy',
  'health-privacy': 'Consumer Health Data Privacy Policy',
  terms: 'Terms & community guidelines',
  support: 'Help & support',
};
type NoticeRoute = keyof typeof titles;
export function isNotice(route: string): route is NoticeRoute {
  return Object.hasOwn(titles, route);
}
export function NoticeLinks() {
  return (
    <span className="notice-links">
      <a href="#/privacy">Privacy</a> · <a href="#/terms">Terms</a> · <a href="#/support">Help</a>
      <a href="#/health-privacy">Consumer Health Data Privacy Policy</a>
    </span>
  );
}
function Contact() {
  const email = import.meta.env.VITE_SUPPORT_EMAIL?.trim();
  const operator = import.meta.env.VITE_OPERATOR_NAME?.trim();
  return (
    <section>
      <h2>Contact {operator || 'the test organizer'}</h2>
      <p>
        {operator && email && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? (
          <>
            Send support, safety and privacy requests to <a href={'mailto:' + email}>{email}</a>.
          </>
        ) : (
          'This private test has no public support inbox. Contact the person who invited you through your original invitation channel.'
        )}{' '}
        Include the screen name and what happened. Keep health files, invitation links, pairing codes and
        recovery keys private.
      </p>
    </section>
  );
}

function Privacy() {
  return (
    <>
      <p>
        You can use the diary without a social profile. There are no ads, analytics trackers, contact uploads
        or data sales in this build.
      </p>
      <h2>On this device</h2>
      <p>
        Your browser keeps drinks, custom recipes, goals, morning ratings, up to six offline visit codes, preferences and the result of the
        social age check. It does not save the number you entered for that check. Your diary stays until you
        erase it or the browser clears it. Anyone with access to this browser profile may read it.
      </p>
      <p>
        <a href="#/health-privacy">Read the separate Consumer Health Data Privacy Policy</a> for sleep,
        weight, estimates and sharing controls.
      </p>
      <p>Miso’s feeding, petting and play history stays in this browser until erased and is excluded from backups. Sharing a picture includes the visible garden, scarf and note. The picture leaves out drink logs, sleep, scores and heart counts.</p>
      <p>
        Six-digit visits work locally. The code describes one cat’s scarf, visiting name and gift.
        Anyone with the code can recreate that visitor. A return card shows both cats and their visiting
        names. Sending a card never gives someone access to your diary.
      </p>
      <h2>On the test server</h2>
      <p>
        The server receives connection details such as your IP address to deliver the app and limit abuse. The
        private preview uses a temporary pairing cookie. Social features use eligibility, profile and session
        identifiers to connect devices. Authorized server operators can access social records.
      </p>
      <p>
        Circle stores a nickname, scarf, authentication records, friends, latest visits and game progress.
        Invitations last up to a day, pending requests seven days. Preset check-ins and their reactions expire
        after a day. Invites disclose your nickname and scarf. Only chosen friends receive a check-in. A
        recipient can take a screenshot.
      </p>
      <p>
        Reports include the reason, identifiers, reported nickname and time. They expire within 30 days or
        sooner on resolution or profile deletion. Blocks remain until unblocked or a profile is deleted.
        Expired records are hidden and cleaned up when the server runs.
      </p>
      <p>
        Temporary rooms share nicknames, scarves, presence and gestures with the other seat. An unused tea
        invite expires after 15 minutes, a joined break after 10 minutes. A temporary yarn game can last a
        day. Anyone with an unused room link can take the open seat.
      </p>
      <h2>Remove your information</h2>
      <p>
        End a room to close it for both people. Use Friends → Profile to withdraw posts or delete your Circle
        profile and its linked records. Do this before clearing local data. Signing out alone leaves the
        profile on the server.
      </p>
      <p>
        Use Settings → Backups → Erase personal data to clear the diary on this browser. Delete exported
        copies separately. Contact the organizer for access, corrections, deletion or an appeal. We may need
        to verify control of your profile.
      </p>
    </>
  );
}
function HealthPrivacy() {
  return (
    <>
      <p>
        This policy covers the health information you choose to use in Demi. The diary works without a
        sleep import, weight or social profile.
      </p>
      <h2>What we use and why</h2>
      <p>
        Your drinks, amounts, times, optional weight, schedule, goals and morning ratings help estimate
        caffeine remaining, show patterns and animate Miso. The app derives scores and trends locally. Local
        suggestions use your drink history.
      </p>
      <p>
        When you choose Import sleep, your browser reads the Apple Health file locally to find sleep records.
        The full export can contain unrelated health information. Only sleep summaries for the last 14 days
        are used. A signed iPhone build can read sleep with permission. No changes are written to Apple
        Health.
      </p>
      <h2>Storage and sharing</h2>
      <p>
        Your diary stays in this browser. Sleep summaries from files stay in memory until cleared or reloaded.
        Apple Health files and readings never go to the server, friends or diary backups. Backups you create
        may contain weight, goals and manual ratings. Protect copies you choose to save or send.
      </p>
      <p>
        Circle posts contain no scores. In a separate temporary two-person game you may explicitly share a
        check-in or your manual rating average and count. Only the room server and the other participant
        receive it. A single rating can reveal that morning. Withdraw it or end the room. Rooms expire within
        a day. Recipients may retain screenshots.
      </p>
      <p>
        We do not sell health information, use it for ads or share it with affiliates, data brokers or
        analytics providers.
      </p>
      <h2>Access, withdrawal and deletion</h2>
      <p>
        View or correct entries in Today or Patterns. Use Clear import in Sleep & recovery, or reload to
        discard an import. Disconnect native sleep access and revoke permission in Health. Erase the local
        diary in Settings → Backups. Delete any export separately in Files.
      </p>
      <p>
        Contact the organizer to request access, sharing details, withdrawal, correction, deletion or to
        appeal a decision. Local records are accessible only from your device.
      </p>
    </>
  );
}
function Terms() {
  return (
    <>
      <p>
        This private wellness test is intended for adults 18 and older in the US. Use your own data. You can
        stop at any time. Keep a separate backup of anything important. Test features can change or lose data.
      </p>
      <h2>Reading your numbers</h2>
      <p>
        Serving estimates vary. Check labels. The caffeine curve is a mathematical estimate and the sleep
        score describes progress toward a time goal. Neither can determine a safe dose, fitness to drive or a
        medical condition. Seek qualified advice for health or medication questions.
      </p>
      <h2>Keep invitations personal</h2>
      <p>
        Invite people who want to hear from you. Use a nickname, protect invitation links and verify the
        matching code together. No harassment, hate, sexual content, impersonation, spam, unauthorized access
        or disclosure of someone else’s information.
      </p>
      <p>
        You keep ownership of your contributions and allow the service to deliver them to your chosen audience
        and review abuse reports. We may remove content or profiles for misuse. Contact the organizer to
        appeal.
      </p>
      <p>
        Block or report a profile from a request or friendship. Leave a temporary room to close it and report
        concerns directly to the organizer. These terms do not limit your statutory rights.
      </p>
    </>
  );
}
function Help() {
  return (
    <>
      <h2>Log or try a drink</h2>
      <p>
        Tap + and search by name or enter a drink and its amount, like “Chai 42 mg”. Choose Preview on Today
        to try a cup without logging. Tap a logged drink to correct the time or amount.
      </p>
      <h2>Bring in sleep</h2>
      <p>
        In Apple Health, tap your photo → Export All Health Data. Save the ZIP in Files under On My iPhone. It
        contains your health history. In <a href="#/health">Sleep & recovery</a> choose Import Apple Health
        data, select the file and tap Import sleep. If needed, expand the ZIP in Files and choose export.xml.
      </p>
      <p>
        Safari needs a fresh import after a reload. If a morning is missing, check that Health recorded at
        least three hours of sleep, beyond just time in bed. Remove unused exports from Files and Recently
        Deleted.
      </p>
      <h2>Friends and safety</h2>
      <p>
        Both phones need the same preview server. Pair each phone separately, then open a private invite.
        Check the matching code with your friend before accepting. Save the recovery key somewhere private.
        Moving a profile signs the old device out.
      </p>
      <p>
        Use Block or report on a request or friend. End a temporary break to close both seats. To leave Circle
        permanently, choose Friends → Profile → Delete circle profile while connected, before clearing local
        data. Use Settings → Backups to erase the separate diary.
      </p>
    </>
  );
}
export function Notice({ route }: { route: NoticeRoute }) {
  if (nativeApp) {
    const page = notices[route];
    const operator = import.meta.env.VITE_OPERATOR_NAME;
    const email = import.meta.env.VITE_SUPPORT_EMAIL;
    return (
      <main className="notice-page native-notice" id="content">
        <a href="#/"><ArrowLeft size={18} /> Back to Demi</a>
        <h1>{page.title}</h1>
        <p className="notice-edition">Demi for iPhone · {notices.edition}</p>
        <p>{page.intro}</p>
        {page.sections.map(([heading, description]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{description}</p>
          </section>
        ))}
        <h2>Contact</h2>
        <p>{operator && email && import.meta.env.VITE_SUPPORT_URL ? (
          <>{operator} · <a href={'mailto:' + email}>{email}</a></>
        ) : 'Private preview. A public support inbox has not been configured.'}</p>
        <nav aria-label="Privacy and support"><NoticeLinks /></nav>
      </main>
    );
  }
  return (
    <main className="notice-page" id="content">
      <a href="#/">
        <ArrowLeft size={18} /> Back to Demi
      </a>
      <h1>{titles[route]}</h1>
      <p className="notice-edition">Updated December 26, 2026</p>
      {route === 'privacy' ? (
        <Privacy />
      ) : route === 'health-privacy' ? (
        <HealthPrivacy />
      ) : route === 'terms' ? (
        <Terms />
      ) : (
        <Help />
      )}
      <Contact />
      <nav aria-label="Privacy and support">
        <NoticeLinks />
      </nav>
    </main>
  );
}
