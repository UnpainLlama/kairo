import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Accessibility, AudioLines, BookOpen, ChevronRight, CircleHelp,
  Monitor, PlayCircle, ShieldCheck, UserRound, Users,
} from 'lucide-react';
import { useKairoAccount } from '../lib/AccountProvider';
import {
  useKairoSettings,
  type AccountSettings, type ProfileSettings,
} from '../lib/SettingsProvider';
import '../styles-settings.css';

type SectionId = 'appearance' | 'playback' | 'subtitles' | 'content' | 'accessibility' | 'account' | 'profiles' | 'privacy' | 'about';
const sections: Array<{ id: SectionId; label: string; description: string; icon: typeof Monitor }> = [
  { id: 'appearance', label: 'Appearance', description: 'Theme, colour and layout', icon: Monitor },
  { id: 'playback', label: 'Playback', description: 'Autoplay, resume and quality', icon: PlayCircle },
  { id: 'subtitles', label: 'Subtitles & Audio', description: 'Language and caption defaults', icon: AudioLines },
  { id: 'content', label: 'Content', description: 'Discovery and catalogue filters', icon: BookOpen },
  { id: 'accessibility', label: 'Accessibility', description: 'Motion, contrast and text size', icon: Accessibility },
  { id: 'account', label: 'Account', description: 'Sign-in and connected services', icon: UserRound },
  { id: 'profiles', label: 'Profiles', description: 'Viewing profile and data scope', icon: Users },
  { id: 'privacy', label: 'Data & Privacy', description: 'Export and reset preferences', icon: ShieldCheck },
  { id: 'about', label: 'About', description: 'KAIRO and provider information', icon: CircleHelp },
];

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="kairo-setting-row">
    <div><strong>{label}</strong><p>{description}</p></div>
    <button className={'kairo-setting-switch' + (checked ? ' on' : '')} type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><i/></button>
  </div>;
}
function Select<T extends string>({ label, description, value, options, onChange }: { label: string; description?: string; value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return <label className="kairo-setting-row kairo-setting-select">
    <span><strong>{label}</strong>{description && <p>{description}</p>}</span>
    <select value={value} onChange={event => onChange(event.target.value as T)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
  </label>;
}
function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="kairo-settings-panel"><header><h2>{title}</h2>{description && <p>{description}</p>}</header>{children}</section>;
}
function downloadSettings(settings: { account: AccountSettings; profile: ProfileSettings }) {
  const blob = new Blob([JSON.stringify({ app: 'KAIRO', exportedAt: new Date().toISOString(), settings }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = 'kairo-settings.json'; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SettingsPage() {
  const account = useKairoAccount();
  const settings = useKairoSettings();
  const [params, setParams] = useSearchParams();
  const requested = params.get('section') as SectionId | null;
  const active = sections.some(section => section.id === requested) ? requested! : 'appearance';
  const [notice, setNotice] = useState('');
  const isSignedIn = account.status === 'signed-in';
  const activeSection = sections.find(section => section.id === active)!;
  const resetAccount = async () => { const ok = await settings.resetAccount(); setNotice(ok ? 'Account preferences restored to defaults.' : 'Preferences could not be fully synchronized.'); };
  const resetProfile = async () => { const ok = await settings.resetProfile(); setNotice(ok ? 'Profile preferences restored to defaults.' : 'Preferences could not be fully synchronized.'); };

  return <div className="kairo-settings-page">
    <header className="kairo-settings-heading"><div><span className="kairo-settings-kicker">PREFERENCES</span><h1>Settings</h1><p>Make KAIRO work the way you watch and discover.</p></div><span className="kairo-settings-sync">{settings.loading ? 'Syncing preferences…' : isSignedIn ? 'Account sync enabled' : 'Saved on this device'}</span></header>
    {settings.error && <p className="kairo-settings-notice" role="status">{settings.error}</p>}
    {notice && <p className="kairo-settings-notice" role="status">{notice}</p>}
    <div className="kairo-settings-layout">
      <nav className="kairo-settings-nav" aria-label="Settings categories">
        {sections.map(section => {
          const Icon = section.icon;
          return <button key={section.id} type="button" className={active === section.id ? 'active' : ''} aria-current={active === section.id ? 'page' : undefined} onClick={() => setParams({ section: section.id })}>
            <Icon size={17}/><span><strong>{section.label}</strong><small>{section.description}</small></span>{active === section.id && <ChevronRight size={15}/>}
          </button>;
        })}
      </nav>
      <main className="kairo-settings-content" aria-labelledby="kairo-settings-section-title">
        <div className="kairo-settings-section-head"><div><span className="kairo-settings-kicker">KAIRO SETTINGS</span><h2 id="kairo-settings-section-title">{activeSection.label}</h2></div></div>
        {active === 'appearance' && <>
          <Panel title="Visual appearance" description="These choices apply across the KAIRO interface.">
            <Select label="Theme" value={settings.account.theme} options={[{value:'dark',label:'Dark'},{value:'dim',label:'Dim'},{value:'black',label:'AMOLED black'}]} onChange={theme => void settings.updateAccount({theme})}/>
            <Select label="Accent colour" value={settings.account.accent} options={[{value:'violet',label:'Violet'},{value:'blue',label:'Blue'},{value:'teal',label:'Teal'},{value:'rose',label:'Rose'}]} onChange={accent => void settings.updateAccount({accent})}/>
            <Toggle label="Compact layout" description="Reduce gaps and card spacing to show more titles at once." checked={settings.account.compactLayout} onChange={compactLayout => void settings.updateAccount({compactLayout})}/>
          </Panel>
        </>}
        {active === 'playback' && <Panel title="Playback behaviour" description="Defaults are applied where the active provider exposes the relevant feature.">
          <Toggle label="Play the next episode automatically" description="Continue to the next episode when a supported player reports completion." checked={settings.profile.autoplayNext} onChange={autoplayNext => void settings.updateProfile({autoplayNext})}/>
          <Toggle label="Start playback automatically" description="Ask the player to start when an episode page opens. Browser autoplay restrictions may still require a click." checked={settings.profile.autoplayOnOpen} onChange={autoplayOnOpen => void settings.updateProfile({autoplayOnOpen})}/>
          <Toggle label="Skip intro and outro" description="Uses ZokoAnime's intro/outro skip option when available." checked={settings.profile.skipIntros} onChange={skipIntros => void settings.updateProfile({skipIntros})}/>
          <Toggle label="Resume from the last position" description="Restore the position saved in KAIRO watch history when supported." checked={settings.profile.resumePlayback} onChange={resumePlayback => void settings.updateProfile({resumePlayback})}/>
          <Select label="Preferred video quality" description="AnimeParadise selects this rendition when the HLS master offers it." value={settings.profile.preferredQuality} options={[{value:'auto',label:'Auto'},{value:'1080p',label:'1080p'},{value:'720p',label:'720p'},{value:'480p',label:'480p'}]} onChange={preferredQuality => void settings.updateProfile({preferredQuality})}/>
        </Panel>}
        {active === 'subtitles' && <Panel title="Subtitles and audio" description="ZokoAnime supports Sub, HSub and Dub. AnimeParadise currently exposes subtitle playback only.">
          <Select label="Default audio track" value={settings.profile.defaultAudio} options={[{value:'sub',label:'Sub'},{value:'hsub',label:'HSub'},{value:'dub',label:'Dub'}]} onChange={defaultAudio => void settings.updateProfile({defaultAudio})}/>
          <Toggle label="Show subtitles by default" description="Applies to external subtitle tracks when the provider supplies them." checked={settings.profile.subtitlesEnabled} onChange={subtitlesEnabled => void settings.updateProfile({subtitlesEnabled})}/>
          <Select label="Preferred subtitle language" value={settings.profile.subtitleLanguage} options={[{value:'en',label:'English'},{value:'ja',label:'Japanese'},{value:'fr',label:'French'},{value:'es',label:'Spanish'},{value:'pt',label:'Portuguese'},{value:'ar',label:'Arabic'}]} onChange={subtitleLanguage => void settings.updateProfile({subtitleLanguage})}/>
          <Select label="Subtitle size" value={settings.profile.subtitleSize} options={[{value:'small',label:'Small'},{value:'medium',label:'Medium'},{value:'large',label:'Large'}]} onChange={subtitleSize => void settings.updateProfile({subtitleSize})}/>
          <Toggle label="Subtitle background" description="Improve caption contrast with a subtle background." checked={settings.profile.subtitleBackground} onChange={subtitleBackground => void settings.updateProfile({subtitleBackground})}/>
        </Panel>}
        {active === 'content' && <Panel title="Discovery preferences" description="The adult-content setting applies to TMDB Movies and TV requests. AnimeSchedule does not expose an equivalent flag in KAIRO's current integration.">
          <Select label="Default Browse category" value={settings.profile.defaultBrowseType} options={[{value:'all',label:'Everything'},{value:'movie',label:'Movies'},{value:'tv',label:'TV shows'},{value:'anime',label:'Anime'}]} onChange={defaultBrowseType => void settings.updateProfile({defaultBrowseType})}/>
          <Toggle label="Include adult content" description="Include adult-rated TMDB catalogue results in Movies and TV discovery and search." checked={settings.profile.includeAdultContent} onChange={includeAdultContent => void settings.updateProfile({includeAdultContent})}/>
        </Panel>}
        {active === 'accessibility' && <Panel title="Accessibility" description="These preferences apply account-wide, including when switching viewing profiles.">
          <Toggle label="Reduce motion" description="Reduce animated transitions where KAIRO controls them." checked={settings.account.reduceMotion} onChange={reduceMotion => void settings.updateAccount({reduceMotion})}/>
          <Toggle label="High contrast" description="Increase text and border contrast throughout the interface." checked={settings.account.highContrast} onChange={highContrast => void settings.updateAccount({highContrast})}/>
          <Toggle label="Larger text" description="Increase the base text size for improved readability." checked={settings.account.largeText} onChange={largeText => void settings.updateAccount({largeText})}/>
        </Panel>}
        {active === 'account' && <Panel title="KAIRO account" description="Account identity and connected sign-in methods are shared across viewing profiles.">
          {isSignedIn ? <><div className="kairo-settings-account"><strong>{account.displayName ?? 'KAIRO account'}</strong><span>{account.email ?? 'Email not available'}</span><small>{account.emailVerifiedAt ? 'Email verified' : 'Email not verified'}</small></div>{!account.emailVerifiedAt && <Link className="kairo-settings-link" to="/verify-email">Verify email address <ChevronRight size={15}/></Link>}<a className="kairo-settings-link" href="/api/v1/auth/google?intent=link">Connect Google account <ChevronRight size={15}/></a><Link className="kairo-settings-link" to="/profile">Account overview <ChevronRight size={15}/></Link></> : <><p className="kairo-settings-copy">Sign in to sync preferences, keep your account secure and manage connected sign-in methods.</p><Link className="kairo-settings-link" to="/login">Sign in or create an account <ChevronRight size={15}/></Link></>}
        </Panel>}
        {active === 'profiles' && <Panel title="Viewing profiles" description="Movie and TV library/progress records are profile-scoped. Anime history and My List remain in their existing device-local stores.">
          <div className="kairo-settings-account"><strong>{account.activeProfile?.name ?? 'Guest profile'}</strong><span>{account.activeProfile?.hasPin ? 'PIN protected' : 'No profile PIN'}</span><small>{account.activeProfile ? 'Active viewing profile' : 'Local guest experience'}</small></div>
          <Link className="kairo-settings-link" to="/profiles">Manage viewing profiles <ChevronRight size={15}/></Link>
        </Panel>}
        {active === 'privacy' && <Panel title="Your data and preferences" description="Export includes KAIRO preferences only. It does not include passwords, tokens, watch history or library entries.">
          <button className="kairo-settings-action" type="button" onClick={() => downloadSettings(settings)}>Export preferences (.json)</button>
          <div className="kairo-settings-reset"><div><strong>Reset this viewing profile</strong><p>Restore playback, subtitle and discovery preferences to their defaults. Media history and saved titles stay untouched.</p></div><button type="button" onClick={() => void resetProfile()}>Reset profile</button></div>
          <div className="kairo-settings-reset"><div><strong>Reset account preferences</strong><p>Restore theme, accent, layout and accessibility preferences to their defaults.</p></div><button type="button" onClick={() => void resetAccount()}>Reset account</button></div>
        </Panel>}
        {active === 'about' && <Panel title="About KAIRO" description="A unified home for Movies, TV and Anime.">
          <div className="kairo-settings-about"><strong>KAIRO</strong><span>Movies · TV · Anime</span><small>One platform experience. Separate provider services.</small></div>
          <a className="kairo-settings-link" href="https://zokoanime.video/docs" target="_blank" rel="noreferrer">ZokoAnime embed documentation <ChevronRight size={15}/></a>
          <a className="kairo-settings-link" href="https://anime-sdk.hexxt.dev/docs/providers/animeparadise/" target="_blank" rel="noreferrer">AnimeParadise community SDK reference <ChevronRight size={15}/></a>
          <a className="kairo-settings-link" href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB attribution and website <ChevronRight size={15}/></a>
          <p className="kairo-settings-copy">KAIRO uses TMDB for Movies and TV metadata and artwork but is not endorsed or certified by TMDB. AnimeParadise's linked technical reference is community-maintained, not first-party API documentation.</p>
        </Panel>}
      </main>
    </div>
  </div>
  ;
}
