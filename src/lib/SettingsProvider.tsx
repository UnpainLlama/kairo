import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useKairoAccount } from './AccountProvider';

export type AccountSettings = {
  theme: 'dark' | 'dim' | 'black';
  accent: 'violet' | 'blue' | 'teal' | 'rose';
  compactLayout: boolean;
  reduceMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
};
export type ProfileSettings = {
  autoplayNext: boolean;
  autoplayOnOpen: boolean;
  skipIntros: boolean;
  resumePlayback: boolean;
  preferredQuality: 'auto' | '1080p' | '720p' | '480p';
  defaultAudio: 'sub' | 'hsub' | 'dub';
  subtitlesEnabled: boolean;
  subtitleLanguage: string;
  subtitleSize: 'small' | 'medium' | 'large';
  subtitleBackground: boolean;
  defaultBrowseType: 'all' | 'movie' | 'tv' | 'anime';
  includeAdultContent: boolean;
};
export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  theme: 'dark', accent: 'violet', compactLayout: false,
  reduceMotion: false, highContrast: false, largeText: false,
};
export const DEFAULT_PROFILE_SETTINGS: ProfileSettings = {
  autoplayNext: true, autoplayOnOpen: false, skipIntros: false, resumePlayback: true,
  preferredQuality: 'auto', defaultAudio: 'sub', subtitlesEnabled: true,
  subtitleLanguage: 'en', subtitleSize: 'medium', subtitleBackground: true,
  defaultBrowseType: 'all', includeAdultContent: false,
};

type SettingsContextValue = {
  account: AccountSettings;
  profile: ProfileSettings;
  loading: boolean;
  error: string;
  updateAccount: (patch: Partial<AccountSettings>) => Promise<boolean>;
  updateProfile: (patch: Partial<ProfileSettings>) => Promise<boolean>;
  resetAccount: () => Promise<boolean>;
  resetProfile: () => Promise<boolean>;
};
const SettingsContext = createContext<SettingsContextValue | null>(null);
const ACCOUNT_STORAGE = 'kairo.settings.account.v1';
const PROFILE_STORAGE = 'kairo.settings.profile.v1';

function readLocal<T extends object>(key: string, defaults: T): T {
  if (typeof window === 'undefined') return defaults;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
    return { ...defaults, ...(value as Partial<T>) };
  } catch { return defaults; }
}
function writeLocal<T>(key: string, value: T): void {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be disabled */ }
}
function parseEnvelope(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const envelope = value as Record<string, unknown>;
  if (!envelope.success || !envelope.data || typeof envelope.data !== 'object') return null;
  return envelope.data as Record<string, unknown>;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const session = useKairoAccount();
  const accountKey = ACCOUNT_STORAGE + ':' + (session.status === 'signed-in' ? session.accountId : 'guest');
  const profileKey = PROFILE_STORAGE + ':' + (session.status === 'signed-in' ? session.accountId + ':' + session.profileId : 'guest');
  const [accountSettings, setAccountSettings] = useState<AccountSettings>(DEFAULT_ACCOUNT_SETTINGS);
  const [profileSettings, setProfileSettings] = useState<ProfileSettings>(DEFAULT_PROFILE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (session.status === 'loading') return;
    if (session.status === 'unavailable') {
      setLoading(false);
      setError('Account preferences are unavailable until your session can be verified.');
      return;
    }
    const localAccount = readLocal(accountKey, DEFAULT_ACCOUNT_SETTINGS);
    const localProfile = readLocal(profileKey, DEFAULT_PROFILE_SETTINGS);
    setAccountSettings(localAccount);
    setProfileSettings(localProfile);
    setLoading(true);
    setError('');
    if (session.status !== 'signed-in') {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    fetch('/api/v1/me/settings', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    }).then(response => response.json().then(payload => ({ response, payload })))
      .then(({ response, payload }) => {
        const data = parseEnvelope(payload);
        if (!response.ok || !data) throw new Error((payload as any)?.error?.message ?? 'Settings could not be synchronized.');
        const nextAccount = { ...DEFAULT_ACCOUNT_SETTINGS, ...(data.account as Partial<AccountSettings> ?? {}) };
        const nextProfile = { ...DEFAULT_PROFILE_SETTINGS, ...(data.profile as Partial<ProfileSettings> ?? {}) };
        setAccountSettings(nextAccount);
        setProfileSettings(nextProfile);
        writeLocal(accountKey, nextAccount);
        writeLocal(profileKey, nextProfile);
      }).catch(caught => {
        if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'Settings could not be synchronized.');
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [session.status, session.accountId, session.profileId, accountKey, profileKey]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.kairoTheme = accountSettings.theme;
    root.dataset.kairoAccent = accountSettings.accent;
    root.dataset.kairoDensity = accountSettings.compactLayout ? 'compact' : 'comfortable';
    root.dataset.kairoReduceMotion = String(accountSettings.reduceMotion);
    root.dataset.kairoHighContrast = String(accountSettings.highContrast);
    root.dataset.kairoLargeText = String(accountSettings.largeText);
  }, [accountSettings]);

  const updateAccount = useCallback(async (patch: Partial<AccountSettings>) => {
    const next = { ...accountSettings, ...patch };
    setAccountSettings(next);
    writeLocal(accountKey, next);
    if (session.status !== 'signed-in') return true;
    try {
      const response = await fetch('/api/v1/me/settings', {
        method: 'PATCH', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'account', settings: patch }),
      });
      const payload = await response.json().catch(() => null);
      const data = parseEnvelope(payload);
      if (!response.ok || !data) throw new Error((payload as any)?.error?.message ?? 'Settings could not be saved.');
      const saved = { ...DEFAULT_ACCOUNT_SETTINGS, ...(data.settings as Partial<AccountSettings> ?? {}) };
      setAccountSettings(saved);
      writeLocal(accountKey, saved);
      setError('');
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message + ' Changes are kept on this device for now.' : 'Settings could not be saved.');
      return false;
    }
  }, [accountSettings, accountKey, session.status]);

  const updateProfile = useCallback(async (patch: Partial<ProfileSettings>) => {
    const next = { ...profileSettings, ...patch };
    setProfileSettings(next);
    writeLocal(profileKey, next);
    if (session.status !== 'signed-in') return true;
    try {
      const response = await fetch('/api/v1/me/settings', {
        method: 'PATCH', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'profile', settings: patch }),
      });
      const payload = await response.json().catch(() => null);
      const data = parseEnvelope(payload);
      if (!response.ok || !data) throw new Error((payload as any)?.error?.message ?? 'Profile preferences could not be saved.');
      const saved = { ...DEFAULT_PROFILE_SETTINGS, ...(data.settings as Partial<ProfileSettings> ?? {}) };
      setProfileSettings(saved);
      writeLocal(profileKey, saved);
      setError('');
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message + ' Changes are kept on this device for now.' : 'Profile preferences could not be saved.');
      return false;
    }
  }, [profileSettings, profileKey, session.status]);

  const resetAccount = useCallback(() => updateAccount(DEFAULT_ACCOUNT_SETTINGS), [updateAccount]);
  const resetProfile = useCallback(() => updateProfile(DEFAULT_PROFILE_SETTINGS), [updateProfile]);
  const value = useMemo(() => ({
    account: accountSettings, profile: profileSettings, loading, error,
    updateAccount, updateProfile, resetAccount, resetProfile,
  }), [accountSettings, profileSettings, loading, error, updateAccount, updateProfile, resetAccount, resetProfile]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useKairoSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useKairoSettings must be used inside SettingsProvider.');
  return value;
}
