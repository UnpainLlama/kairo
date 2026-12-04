export function isHlsStreamUrl(streamUrl: string): boolean {
  try {
    return new URL(streamUrl).pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    return /\.m3u8(?:$|[?#])/i.test(streamUrl);
  }
}
