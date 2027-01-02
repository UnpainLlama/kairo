import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readProjectFile(path: string): string {
  return readFileSync(new URL('../' + path, import.meta.url), 'utf8');
}

describe('KAIRO Phase 3 preference centre and provider controls', () => {
  it('exposes all nine settings categories and a URL-addressable section view', () => {
    const page = readProjectFile('src/pages/SettingsPage.tsx');
    for (const section of [
      'Appearance', 'Playback', 'Subtitles & Audio', 'Content', 'Accessibility',
      'Account', 'Profiles', 'Data & Privacy', 'About',
    ]) expect(page).toContain("label: '" + section + "'");
    expect(page).toContain('setParams({ section: section.id })');
    expect(page).toContain('aria-label="Settings categories"');
  });

  it('keeps account-wide and viewing-profile preference storage separate', () => {
    const provider = readProjectFile('src/lib/SettingsProvider.tsx');
    const worker = readProjectFile('worker/settings.ts');
    const migration = readProjectFile('migrations/0019_user_settings.sql');
    expect(provider).toContain('kairo.settings.account.v1');
    expect(provider).toContain('kairo.settings.profile.v1');
    expect(provider).toContain("scope: 'account'");
    expect(provider).toContain("scope: 'profile'");
    expect(worker).toContain('user_account_settings');
    expect(worker).toContain('user_viewing_profile_settings');
    expect(worker).toContain('originOk(c)');
    expect(migration).toContain('FOREIGN KEY (user_id, profile_id)');
  });

  it('does not export or reset watch history and library content', () => {
    const page = readProjectFile('src/pages/SettingsPage.tsx');
    expect(page).toContain('downloadSettings(settings)');
    expect(page).toContain('settings.resetProfile()');
    expect(page).toContain('settings.resetAccount()');
    expect(page).toContain('Export includes KAIRO preferences only');
    expect(page).toContain('Media history and saved titles stay untouched');
  });

  it('integrates account preferences into the app and routes the verification UI', () => {
    const main = readProjectFile('src/main.tsx');
    const app = readProjectFile('src/App.tsx');
    const verification = readProjectFile('src/pages/EmailVerificationPage.tsx');
    expect(main).toContain('<SettingsProvider>');
    expect(app).toContain('<Route path="/settings" element={<SettingsPage />} />');
    expect(app).toContain('<Route path="/verify-email" element={<EmailVerificationPage />} />');
    expect(verification).toContain('/api/v1/auth/email/verification/resend');
  });

  it('wires AnimeParadise subtitles and quality/resume settings into HLS playback', () => {
    const anime = readProjectFile('src/pages/AnimePlayerPage.tsx');
    const hls = readProjectFile('src/components/KairoHlsPlayer.tsx');
    const worker = readProjectFile('apps/anime/worker/animeparadise.ts');
    expect(anime).toContain('subtitleTracks={subtitleTracks}');
    expect(anime).toContain('preferredQuality={preferences.preferredQuality}');
    expect(anime).toContain('defaultSubtitleLanguage={preferences.subtitleLanguage}');
    expect(hls).toContain('currentLevel');
    expect(hls).toContain('<track');
    expect(hls.indexOf('if (Hls.isSupported())')).toBeLessThan(
      hls.indexOf("else if (video.canPlayType('application/vnd.apple.mpegurl'))"),
    );
    expect(worker).toContain('animeParadiseSubtitleTracks(episode.subData, request.url)');
  });

  it('applies ZokoAnime parent-page auto-next and resume/skip options', () => {
    const playback = readProjectFile('src/lib/animePlayback.ts');
    const anime = readProjectFile('src/pages/AnimePlayerPage.tsx');
    expect(playback).toContain("url.searchParams.set('autonext'");
    expect(playback).toContain("url.searchParams.set('asi'");
    expect(playback).toContain("url.searchParams.set('time'");
    expect(anime).toContain('data.auto_next');
    expect(anime).toContain('event.source !== zokoFrame.current?.contentWindow');
    expect(anime).not.toContain('onLoad={() => setZokoReady(true)}');
  });

  it('retires the old Anime watch-shell proxy while retaining the internal Worker API', () => {
    const worker = readProjectFile('worker/index.ts');
    const app = readProjectFile('src/App.tsx');
    expect(worker).toContain("app.all('/anime/watch/:id/:episode'");
    expect(worker).toContain("app.all('/anime/watch/*', (c) => c.redirect('/browse?genre=anime', 308));");
    expect(worker).not.toContain('proxyAnimeRequest(c, true)');
    expect(worker).toContain("app.all('/api/anime/*', (c) => proxyAnimeRequest(c));");
    expect(app).toContain("const destination = '/watch/anime/' + encodeURIComponent(slug)");
  });

  it('honors the profile autoplay-on-open preference when opening or changing Anime episodes', () => {
    const anime = readProjectFile('src/pages/AnimePlayerPage.tsx');
    expect(anime).toContain('if (anime && !animeLoading && preferences.autoplayOnOpen) setPlayRequested(true);');
    expect(anime).toContain('preferences.autoplayOnOpen]);');
  });
});
