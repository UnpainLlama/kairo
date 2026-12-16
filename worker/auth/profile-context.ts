/**
 * Reject a progress write created by a playback instance that belongs to a
 * different viewing profile than the currently authenticated session.
 */
export function matchesActiveViewingProfile(body: unknown, activeProfileId: string): boolean {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const expectedProfileId = (body as Record<string, unknown>).expectedProfileId;
  return typeof expectedProfileId === 'string' &&
    expectedProfileId.length > 0 &&
    expectedProfileId === activeProfileId;
}
