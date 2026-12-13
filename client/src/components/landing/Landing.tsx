import ChatDemo from './ChatDemo'
import './landing.css'

interface Props {
  onGetStarted: () => void
}

const FEATURES = [
  {
    title: 'Find people by email or number',
    text: 'Start a chat by typing the email or phone number your friend signed up with. No usernames to remember, no contact list uploads.',
    icon: (
      <path d="M4 6h16v12H4zM4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    ),
  },
  {
    title: 'Messages that arrive instantly',
    text: 'See when someone is online or typing, and get two blue ticks once they have read what you sent.',
    icon: (
      <path d="M3 12.5 7 16.5 15 7.5M10 15l1.5 1.5L21 7.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
  {
    title: 'Photos in full quality',
    text: 'Attach, paste or drag in a photo and add a caption. Large pictures are resized on your device first, so they send fast.',
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="9" cy="10" r="1.8" fill="currentColor" />
        <path d="m3 17 5-4.5 4 3.5 3-2.5 6 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </>
    ),
  },
  {
    title: 'Video calls from any chat',
    text: 'Press the camera button to ring the other person. Mute, turn your camera off or share your screen during the call.',
    icon: (
      <>
        <rect x="2" y="6" width="13" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M15 10.5 21 7v10l-6-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </>
    ),
  },
  {
    title: 'Works on your phone and laptop',
    text: 'Open it in any modern browser. Stay signed in on several devices and every one of them stays in sync.',
    icon: (
      <>
        <rect x="2" y="5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M1 18h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="17" y="8" width="6" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </>
    ),
  },
]

const STEPS = [
  { title: 'Enter your email or phone number', text: 'That is your account. There is no password to create or forget.' },
  { title: 'Type the 6-digit code we send you', text: 'It arrives in seconds and stops working after 5 minutes.' },
  { title: 'Add your name and start chatting', text: 'Pick a photo if you like, then message anyone who has joined.' },
]

const FAQ = [
  {
    q: 'Do I need a password?',
    a: 'No. Each time you sign in on a new device we send a one-time code to your email or phone. After that you stay signed in on that device.',
  },
  {
    q: 'Who can see the photos I send?',
    a: 'Only the people in that chat. Photos are stored privately and are shown through links that expire after an hour, so a copied link stops working.',
  },
  {
    q: 'Do video calls need an app?',
    a: 'No. Calls run in your browser. The first time, your browser asks to use your camera and microphone; allow it and the call connects.',
  },
  {
    q: 'Which pictures can I send?',
    a: 'JPEG, PNG, WebP and GIF images up to 10 MB. GIFs keep their animation.',
  },
  {
    q: 'Can my friend find me without my email or number?',
    a: 'No. People can only start a chat with you if they already know the exact email or phone number you signed in with.',
  },
]

export default function Landing({ onGetStarted }: Props) {
  return (
    <div className="landing">
      <header className="lp-nav">
        <a className="lp-logo" href="#top" aria-label="Chat home">
          <span className="lp-logo-mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28">
              <path d="M6 7h20a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H14l-6 5v-5H6a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z" fill="currentColor" />
              <circle cx="11" cy="15" r="1.8" fill="#fff" />
              <circle cx="16" cy="15" r="1.8" fill="#fff" />
              <circle cx="21" cy="15" r="1.8" fill="#fff" />
            </svg>
          </span>
          Chat
        </a>
        <nav className="lp-nav-links" aria-label="Page sections">
          <a href="#features">Features</a>
          <a href="#privacy">Privacy</a>
          <a href="#faq">Questions</a>
        </nav>
        <button className="lp-btn lp-btn-quiet" onClick={onGetStarted}>
          Sign in
        </button>
      </header>

      <main id="top">
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <h1>Talk to anyone you know by their email or number.</h1>
            <p className="lp-lead">
              Sign in with a one-time code, message in real time, share photos and jump on a video call. Right in your
              browser.
            </p>
            <div className="lp-cta-row">
              <button className="lp-btn lp-btn-primary" onClick={onGetStarted}>
                Get started free
              </button>
              <a className="lp-btn lp-btn-quiet" href="#how">
                How it works
              </a>
            </div>
            <p className="lp-small">No password, no download.</p>
          </div>
          <div className="lp-hero-demo">
            <ChatDemo />
          </div>
        </section>

        <section id="how" className="lp-section lp-steps-section" aria-labelledby="how-title">
          <h2 id="how-title">Signing in takes three steps</h2>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="lp-step-num" aria-hidden>
                  {i + 1}
                </span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="lp-section lp-features" aria-labelledby="features-title">
          <div className="lp-features-intro">
            <h2 id="features-title">Everything a conversation needs, nothing it doesn't</h2>
            <p>One-to-one chats built around the things you actually do: talk, show, and call.</p>
          </div>
          <ul className="lp-feature-list">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <svg className="lp-feature-icon" viewBox="0 0 24 24" width="26" height="26" aria-hidden>
                  {f.icon}
                </svg>
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="privacy" className="lp-privacy" aria-labelledby="privacy-title">
          <div className="lp-privacy-inner">
            <h2 id="privacy-title">Private by default</h2>
            <dl className="lp-facts">
              <div>
                <dt>5 minutes</dt>
                <dd>Sign-in codes expire quickly, and are locked after 5 wrong tries.</dd>
              </div>
              <div>
                <dt>1 hour</dt>
                <dd>Photo links expire after an hour. Your pictures are never public on the web.</dd>
              </div>
              <div>
                <dt>Direct</dt>
                <dd>Video and audio go straight between the two of you whenever your networks allow it.</dd>
              </div>
            </dl>
          </div>
        </section>

        <section id="faq" className="lp-section lp-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Questions</h2>
          <div className="lp-faq-list">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-final">
          <h2>Your first conversation is a minute away.</h2>
          <button className="lp-btn lp-btn-primary" onClick={onGetStarted}>
            Get started free
          </button>
        </section>
      </main>

      <footer className="lp-footer">
        <span>© {new Date().getFullYear()} Chat</span>
        <button className="lp-link" onClick={onGetStarted}>
          Sign in
        </button>
      </footer>
    </div>
  )
}
