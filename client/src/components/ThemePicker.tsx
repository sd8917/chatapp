import type { ReactNode } from 'react'
import { THEME_ACCENTS, THEME_MODES, type ThemeMode } from '../theme'
import { changeTheme, festiveToggled, wordEffectsToggled } from '../store/settingsSlice'
import { useAppDispatch, useAppSelector } from '../store/withTypes'

const MODE_ICONS: Record<ThemeMode, ReactNode> = {
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  ),
  dark: (
    <path
      d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  ),
}

const SAVE_TEXT = {
  idle: '',
  saving: 'Saving…',
  saved: 'Saved. Your other devices will use it too.',
  error: "Couldn't save to your account. It's still on for this device.",
}

/** Appearance settings: light/dark mode and a colour theme. Changes apply instantly. */
export default function ThemePicker() {
  const dispatch = useAppDispatch()
  const { mode, accent } = useAppSelector((s) => s.settings.theme)
  const saving = useAppSelector((s) => s.settings.themeSaving)
  const festive = useAppSelector((s) => s.settings.festive)
  const wordEffects = useAppSelector((s) => s.settings.wordEffects)

  return (
    <section className="theme-picker" aria-labelledby="appearance-title">
      <h4 id="appearance-title">Appearance</h4>

      <fieldset className="theme-modes">
        <legend>Mode</legend>
        <div className="theme-mode-row">
          {THEME_MODES.map((m) => (
            <label key={m.id} className={`theme-mode ${mode === m.id ? 'active' : ''}`}>
              <input
                type="radio"
                name="theme-mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => dispatch(changeTheme({ mode: m.id }))}
              />
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                {MODE_ICONS[m.id]}
              </svg>
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="theme-accents">
        <legend>Colour theme</legend>
        <div className="theme-accent-row">
          {THEME_ACCENTS.map((a) => (
            <label key={a.id} className={`theme-accent ${accent === a.id ? 'active' : ''}`}>
              <input
                type="radio"
                name="theme-accent"
                value={a.id}
                checked={accent === a.id}
                onChange={() => dispatch(changeTheme({ accent: a.id }))}
              />
              <span className="theme-swatch" style={{ background: a.bubble }} aria-hidden>
                <span style={{ background: a.swatch }} />
              </span>
              {a.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="festive-toggle">
        <span>
          <strong>Festive effects</strong>
          <small>Landing snowfall, plus Christmas and New Year celebrations</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={festive}
          onChange={(e) => dispatch(festiveToggled(e.target.checked))}
        />
        <span className="switch" aria-hidden />
      </label>

      <label className="festive-toggle">
        <span>
          <strong>Message effects</strong>
          <small>Confetti for "happy birthday", hearts for "love you" and more</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={wordEffects}
          onChange={(e) => dispatch(wordEffectsToggled(e.target.checked))}
        />
        <span className="switch" aria-hidden />
      </label>

      <p className={`theme-status ${saving === 'error' ? 'error-text' : ''}`} aria-live="polite">
        {SAVE_TEXT[saving]}
      </p>
    </section>
  )
}
