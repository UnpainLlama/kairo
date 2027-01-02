import { useState, type CSSProperties } from "react";
import {
  Bookmark, Clock3, Database, Globe2, Palette, PlayCircle, Radio, RotateCcw, Trash2,
} from "lucide-react";
import { clearSavedAnime, clearWatchHistory } from "../lib/watchHistory";
import {
  ANIME_ACCENTS,
  ANIME_THEMES,
  resetAnimePreferences,
  saveAnimePreferences,
  useAnimePreferences,
  type AnimeAccentColor,
  type AnimePreferences,
  type AnimeTheme,
} from "../lib/preferences";
import { PageHeading } from "./StateViews";

export function SettingsPage() {
  const preferences = useAnimePreferences();
  const [notice, setNotice] = useState("");

  function update<K extends keyof AnimePreferences>(key: K, value: AnimePreferences[K]) {
    saveAnimePreferences({ [key]: value } as Pick<AnimePreferences, K>);
    setNotice("Preference saved and applied.");
  }

  function clearHistory() {
    if (!window.confirm("Clear all Anime watch history stored in this browser?")) return;
    clearWatchHistory();
    setNotice("Watch history cleared.");
  }

  function clearList() {
    if (!window.confirm("Remove every saved Anime title from My List on this browser?")) return;
    clearSavedAnime();
    setNotice("My List cleared.");
  }

  function resetPreferences() {
    if (!window.confirm("Restore all Anime preferences to their defaults? Your watch history and My List will not be changed.")) return;
    resetAnimePreferences();
    setNotice("Preferences restored to defaults.");
  }

  return (
    <main className="anime-content-page anime-content-page--miruro anime-settings-page">
      <PageHeading
        eyebrow="KAIRO ANIME"
        title="Settings"
        description="Personalise playback, discovery, appearance and the way release times are shown."
      />

      <div className="anime-settings-grid">
        <section className="anime-settings-card">
          <div className="anime-settings-card__heading">
            <span><PlayCircle size={16} /></span>
            <div><small>PLAYBACK</small><h2>Playback defaults</h2><p>Choose what KAIRO selects when you open an episode.</p></div>
          </div>
          <label className="anime-settings-field">
            <span><strong>Default audio</strong><small>Used when a ZokoAnime player is opened.</small></span>
            <select value={preferences.defaultAudioLanguage} onChange={(event) => update("defaultAudioLanguage", event.target.value as AnimePreferences["defaultAudioLanguage"])}>
              <option value="sub">Sub</option>
              <option value="hsub">HSub</option>
              <option value="dub">Dub</option>
            </select>
          </label>
          <label className="anime-settings-field">
            <span><strong>Preferred player</strong><small>Unavailable sources fall back to a player supported by that title.</small></span>
            <select value={preferences.defaultPlaybackProvider} onChange={(event) => update("defaultPlaybackProvider", event.target.value as AnimePreferences["defaultPlaybackProvider"])}>
              <option value="auto">Automatic (recommended)</option>
              <option value="zokoanime">ZokoAnime</option>
              <option value="animeparadise">AnimeParadise</option>
            </select>
          </label>
        </section>

        <section className="anime-settings-card">
          <div className="anime-settings-card__heading">
            <span><Radio size={16} /></span>
            <div><small>DISCOVERY</small><h2>Latest episodes</h2><p>Choose which release feed is selected by default on Home.</p></div>
          </div>
          <label className="anime-settings-field">
            <span><strong>Default feed</strong><small>You can still switch between Sub and Dub on the homepage.</small></span>
            <select value={preferences.latestEpisodesAirType} onChange={(event) => update("latestEpisodesAirType", event.target.value as "sub" | "dub")}>
              <option value="sub">Sub</option>
              <option value="dub">Dub</option>
            </select>
          </label>
        </section>

        <section className="anime-settings-card">
          <div className="anime-settings-card__heading">
            <span><Globe2 size={16} /></span>
            <div><small>SCHEDULE</small><h2>Release time zone</h2><p>Used by the weekly schedule and latest-episode feed.</p></div>
          </div>
          <label className="anime-settings-field">
            <span><strong>Display time zone</strong><small>Device time zone follows your browser's current time-zone setting.</small></span>
            <select value={preferences.scheduleTimeZone} onChange={(event) => update("scheduleTimeZone", event.target.value as AnimePreferences["scheduleTimeZone"])}>
              <option value="device">Use device time zone</option>
              <option value="Africa/Kigali">Kigali (CAT)</option>
              <option value="Africa/Johannesburg">Johannesburg (SAST)</option>
              <option value="UTC">UTC</option>
              <option value="Europe/London">London</option>
              <option value="America/New_York">New York</option>
              <option value="Asia/Tokyo">Tokyo</option>
            </select>
          </label>
        </section>

        <section className="anime-settings-card anime-settings-card--appearance">
          <div className="anime-settings-card__heading">
            <span><Palette size={16} /></span>
            <div><small>APPEARANCE</small><h2>App theme</h2><p>Choose a full interface palette. Your choice is saved and applied across Anime immediately.</p></div>
          </div>
          <div className="anime-settings-themes" role="group" aria-label="App theme">
            {(Object.keys(ANIME_THEMES) as AnimeTheme[]).map((key) => {
              const theme = ANIME_THEMES[key];
              const previewBackground = key === "system"
                ? "linear-gradient(90deg,#111111 0 50%,#FFFFFF 50% 100%)"
                : theme.background;
              return (
                <button
                  key={key}
                  type="button"
                  className={"anime-settings-theme" + (preferences.theme === key ? " is-active" : "")}
                  style={{
                    "--anime-theme-preview-bg": previewBackground,
                    "--anime-theme-preview-surface": theme.surface,
                    "--anime-theme-preview-variant": theme.surfaceVariant,
                    "--anime-theme-preview-item": theme.item,
                    "--anime-theme-preview-text": theme.text,
                    "--anime-theme-preview-accent": key === "material-you" ? "AccentColor" : "#3D50FA",
                  } as CSSProperties}
                  aria-label={"Use " + theme.label + " theme"}
                  aria-pressed={preferences.theme === key}
                  onClick={() => update("theme", key)}
                >
                  <span className="anime-settings-theme__preview" aria-hidden="true">
                    <i /><i /><i /><b />
                  </span>
                  <span className="anime-settings-theme__copy">
                    <strong>{theme.label}</strong>
                    <small>{theme.description}</small>
                  </span>
                  {preferences.theme === key && <span className="anime-settings-theme__selected" aria-hidden="true">Selected</span>}
                </button>
              );
            })}
          </div>
          <p className="anime-settings-note">System follows your browser/device appearance preference and updates when it changes. Material You uses your browser or operating-system accent where exposed; web browsers do not provide access to Android wallpaper-derived Monet palettes.</p>
        </section>

        <section className="anime-settings-card anime-settings-card--appearance anime-settings-card--wide">
          <div className="anime-settings-card__heading">
            <span><Palette size={16} /></span>
            <div><small>APPEARANCE</small><h2>Primary colour</h2><p>Choose the highlight colour for active navigation, buttons, focus states, badges and controls.</p></div>
          </div>
          <div className="anime-settings-accents" role="group" aria-label="Primary colour">
            {(Object.keys(ANIME_ACCENTS) as AnimeAccentColor[]).map((key) => {
              const accent = ANIME_ACCENTS[key];
              const isDynamic = Boolean(accent.dynamic);
              return (
                <button
                  key={key}
                  type="button"
                  className={"anime-settings-accent" + (preferences.accentColor === key ? " is-active" : "") + (isDynamic ? " is-dynamic" : "")}
                  style={{ "--anime-accent-swatch": accent.value } as CSSProperties}
                  aria-label={"Use " + accent.label + " primary colour"}
                  aria-pressed={preferences.accentColor === key}
                  onClick={() => update("accentColor", key)}
                >
                  <i />
                  <span>{accent.label}</span>
                  {isDynamic && <small>Dynamic</small>}
                </button>
              );
            })}
          </div>
          <p className="anime-settings-note">All 20 fixed CloudStream colours are included. Material You and Material You (Secondary) use browser/OS system accent colours when supported, with CloudStream palette fallbacks otherwise.</p>
        </section>

        <section className="anime-settings-card anime-settings-card--wide">
          <div className="anime-settings-card__heading">
            <span><Database size={16} /></span>
            <div><small>LOCAL DATA</small><h2>Manage your data</h2><p>These actions affect only Anime data saved in this browser.</p></div>
          </div>
          <div className="anime-settings-data-actions">
            <div><span><Clock3 size={16} /><strong>Watch history</strong><small>Remove saved episode progress and viewing records.</small></span><button type="button" onClick={clearHistory}><Trash2 size={14} />Clear history</button></div>
            <div><span><Bookmark size={16} /><strong>My List</strong><small>Remove all anime titles saved to this device.</small></span><button type="button" onClick={clearList}><Trash2 size={14} />Clear list</button></div>
          </div>
          <p className="anime-settings-note">Anime watch history and My List are stored locally and are not currently synced to a KAIRO account.</p>
        </section>

        <section className="anime-settings-reset">
          <div><strong>Reset preferences</strong><p>Restore the default audio, player, feed, time zone, theme and primary colour settings.</p></div>
          <button type="button" onClick={resetPreferences}><RotateCcw size={14} />Reset settings</button>
        </section>
      </div>

      <p className="anime-settings-feedback" role="status" aria-live="polite">{notice}</p>
    </main>
  );
}
