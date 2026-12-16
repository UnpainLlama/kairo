import { describe, expect, it } from 'vitest';
import { matchesActiveViewingProfile } from './profile-context';

describe('playback profile context', () => {
  it('accepts a write only when its expected profile matches the active session', () => {
    expect(matchesActiveViewingProfile(
      { expectedProfileId: 'profile-a', currentTime: 120 },
      'profile-a',
    )).toBe(true);
  });

  it('rejects writes from a profile that is no longer active', () => {
    expect(matchesActiveViewingProfile(
      { expectedProfileId: 'profile-a', currentTime: 120 },
      'profile-b',
    )).toBe(false);
  });

  it('rejects missing, empty, malformed, and non-object profile contexts', () => {
    expect(matchesActiveViewingProfile({}, 'profile-a')).toBe(false);
    expect(matchesActiveViewingProfile({ expectedProfileId: '' }, 'profile-a')).toBe(false);
    expect(matchesActiveViewingProfile({ expectedProfileId: 42 }, 'profile-a')).toBe(false);
    expect(matchesActiveViewingProfile(null, 'profile-a')).toBe(false);
    expect(matchesActiveViewingProfile([], 'profile-a')).toBe(false);
  });
});
