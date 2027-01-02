import { useState, type CSSProperties } from "react";
import { Check, Monitor, Palette, PlayCircle, RotateCcw, UserRound, Film } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useKairoAccount } from "../lib/AccountProvider";
import {
  MOVIE_ACCENTS,
  MOVIE_THEME_PRESETS,
  resetMoviesPreferences,
  saveMoviesPreferences,
  useMoviesPreferences,
  type HomeContentType,
  type MoviesAccent,
  type MoviesPreferences,
  type MoviesTheme,
} from "../lib/moviesPreferences";
import "./MoviesSettingsPage.css";

const GOOGLE_MESSAGES: Record<string, string> = {
  connected: "Google has been connected to your Kairo account.",
  already_linked: "That Google account is already connected to a different Kairo account.",
  another_account_linked: "A different Google account is already connected here.",
  cancelled: "Google sign-in was cancelled. You can try again.",
  expired: "That Google request expired. Please try again.",
  token_exchange_failed: "Google could not complete account linking. Please try again.",
  missing_identity: "Google did not return an account identity. Please try again.",
  failed: "Google account linking could not be completed. Please try again.",
};

export default function MoviesSettingsPage() {
  const preferences = useMoviesPreferences();
  const account = useKairoAccount();
  const location = useLocation();
  const [notice, setNotice] = useState("");
  const googleStatus = new URLSearchParams(location.search).get("google");

  function update<K extends keyof MoviesPreferences>(key: K, value: MoviesPreferences[K]) {
    saveMoviesPreferences({ [key]: value } as Pick<MoviesPreferences, K>);
    setNotice("Preference saved.");
  }

  function reset() {
    if (!window.confirm("Restore all Movies preferences to their defaults? Your account, watch progress and My List will not be changed.")) return;
    resetMoviesPreferences();
    setNotice("Movies preferences restored.");
  }

  return (
    <section className="mv-settings">
      <header className="mv-settings-head">
        <span className="mv-settings-eyebrow">KAIRO · MOVIES & TV</span>
        <h1>Settings</h1>
        <p>Personalise how Movies and TV look, browse and play.</p>
      </header>

      <div className="mv-settings-grid">
        <section className="mv-settings-card mv-settings-card--wide">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><Palette size={17} /></span>
            <div><small>APPEARANCE</small><h2>App theme</h2><p>Choose a background palette. Your accent colour is configured separately.</p></div>
          </div>
          <div className="mv-theme-grid" role="group" aria-label="App theme">
            {(Object.keys(MOVIE_THEME_PRESETS) as MoviesTheme[]).map(key => {
              const theme = MOVIE_THEME_PRESETS[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={"mv-theme-option" + (preferences.theme === key ? " is-selected" : "")}
                  aria-pressed={preferences.theme === key}
                  onClick={() => update("theme", key)}
                >
                  <span className="mv-theme-preview" style={{ "--preview-bg": theme.background, "--preview-surface": theme.surface, "--preview-surface-2": theme.surface2 } as CSSProperties}>
                    <i /><i /><i />
                  </span>
                  <span className="mv-theme-name">{theme.label}</span>
                  {preferences.theme === key && <Check size={14} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <p className="mv-settings-note">The first Movies theme set focuses on dark palettes so the existing cinematic player and detail screens retain readable contrast. Light and system-following modes need a separate contrast pass.</p>
        </section>

        <section className="mv-settings-card">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><Palette size={17} /></span>
            <div><small>APPEARANCE</small><h2>Primary colour</h2><p>Choose the interface highlight colour.</p></div>
          </div>
          <div className="mv-accent-grid" role="group" aria-label="Primary colour">
            {(Object.keys(MOVIE_ACCENTS) as MoviesAccent[]).map(key => {
              const accent = MOVIE_ACCENTS[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={"mv-accent-option" + (preferences.accent === key ? " is-selected" : "")}
                  style={{ "--swatch": accent.color } as CSSProperties}
                  aria-label={"Use " + accent.label + " accent"}
                  aria-pressed={preferences.accent === key}
                  onClick={() => update("accent", key)}
                >
                  <i />
                  <span>{accent.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mv-settings-card">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><Monitor size={17} /></span>
            <div><small>HOME</small><h2>Discovery defaults</h2><p>Set the default content shown when opening Movies Home.</p></div>
          </div>
          <label className="mv-settings-field">
            <span><strong>Default content</strong><small>Home can still be filtered through its URL when you choose.</small></span>
            <select value={preferences.homeContentType} onChange={event => update("homeContentType", event.target.value as HomeContentType)}>
              <option value="all">Movies and TV</option>
              <option value="movie">Movies only</option>
              <option value="tv">TV shows only</option>
            </select>
          </label>
          <SettingToggle title="Continue Watching" description="Show saved Movie and TV progress rails on Home." checked={preferences.showContinueWatching} onChange={value => update("showContinueWatching", value)} />
        </section>

        <section className="mv-settings-card">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><PlayCircle size={17} /></span>
            <div><small>PLAYBACK</small><h2>Playback behaviour</h2><p>Control how Kairo restores your viewing session.</p></div>
          </div>
          <SettingToggle title="Resume playback" description="Start from the last saved position when you reopen a Movie or TV episode." checked={preferences.resumePlayback} onChange={value => update("resumePlayback", value)} />
          <p className="mv-settings-note">CineSrc currently starts its embed automatically. Autoplay remains controlled by the player service.</p>
        </section>

        <section className="mv-settings-card">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><Film size={17} /></span>
            <div><small>DETAIL PAGES</small><h2>Information</h2><p>Choose which optional details appear on title pages.</p></div>
          </div>
          <SettingToggle title="Show trailers" description="Display available trailers on Movie and TV detail pages." checked={preferences.showTrailers} onChange={value => update("showTrailers", value)} />
          <SettingToggle title="Show cast" description="Display cast information in detail pages." checked={preferences.showCast} onChange={value => update("showCast", value)} />
        </section>

        <section className="mv-settings-card mv-settings-card--wide">
          <div className="mv-settings-section-heading">
            <span className="mv-settings-icon"><UserRound size={17} /></span>
            <div><small>ACCOUNT</small><h2>Kairo account</h2><p>Manage sign-in and connected authentication methods.</p></div>
          </div>
          {account.status === "loading" && <p className="mv-settings-account-state" role="status">Checking account…</p>}
          {account.status === "unavailable" && <div className="mv-settings-account-state"><p>Account status could not be verified.</p><button type="button" onClick={account.retry}>Retry</button></div>}
          {account.status === "guest" && <div className="mv-settings-account-state"><p>Sign in to manage your Kairo account and connect additional sign-in methods.</p><Link className="mv-settings-action" to="/login">Sign in</Link></div>}
          {account.status === "signed-in" && <div className="mv-settings-account-state">
            <p>Signed in as <strong>{account.displayName ?? "Account"}</strong>{account.email ? " · " + account.email : ""}.</p>
            <h3>Connected sign-in methods</h3>
            <p>Connect Google as an additional way to sign in. You may be asked to authenticate again.</p>
            <a className="mv-settings-action" href="/api/v1/auth/google?intent=link"><span aria-hidden="true">G</span>Connect Google</a>
            {googleStatus && <p className="mv-settings-google-status" role="status">{GOOGLE_MESSAGES[googleStatus] ?? "Google account linking status updated."}</p>}
          </div>}
        </section>

        <section className="mv-settings-reset">
          <div><strong>Reset preferences</strong><p>Restore the original Movies defaults. Your account, watch progress and My List remain unchanged.</p></div>
          <button type="button" onClick={reset}><RotateCcw size={14} />Reset settings</button>
        </section>
      </div>

      <p className="mv-settings-feedback" role="status" aria-live="polite">{notice}</p>
    </section>
  );
}

function SettingToggle({ title, description, checked, onChange }: {
  title: string; description: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <label className="mv-settings-toggle">
      <span><strong>{title}</strong><small>{description}</small></span>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}
