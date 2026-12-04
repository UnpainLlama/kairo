import type { ImportedIptvChannel } from "./iptvPlaylist";

export const IPTV_CHANNELS_STORAGE_KEY = "kairo.iptv.channels.v1";
export const IPTV_CHANNELS_CHANGE_EVENT = "kairo:iptv-channels-change";

function isStoredChannel(value: unknown): value is ImportedIptvChannel {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ImportedIptvChannel>;
  if (
    typeof item.id !== "string" ||
    typeof item.name !== "string" ||
    typeof item.url !== "string" ||
    typeof item.group !== "string" ||
    typeof item.source !== "string" ||
    typeof item.importedAt !== "number"
  ) return false;
  try {
    const url = new URL(item.url);
    return ["http:", "https:", "rtmp:", "rtmps:"].includes(url.protocol) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export function readIptvChannels(): ImportedIptvChannel[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(IPTV_CHANNELS_STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(isStoredChannel) : [];
  } catch {
    return [];
  }
}

export function writeIptvChannels(channels: ImportedIptvChannel[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(IPTV_CHANNELS_STORAGE_KEY, JSON.stringify(channels));
    window.dispatchEvent(new Event(IPTV_CHANNELS_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function iptvRouteKey(id: string): string {
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (let index = 0; index < id.length; index += 1) {
    const code = id.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ (code + index), 2246822519);
  }
  return (first >>> 0).toString(36) + (second >>> 0).toString(36);
}

export function findIptvChannel(channels: ImportedIptvChannel[], routeKey: string | undefined): ImportedIptvChannel | undefined {
  if (!routeKey) return undefined;
  return channels.find((channel) => iptvRouteKey(channel.id) === routeKey);
}

export function iptvChannelPath(channel: Pick<ImportedIptvChannel, "id">): string {
  return "/iptv/channel/" + iptvRouteKey(channel.id);
}

export function iptvWatchPath(channel: Pick<ImportedIptvChannel, "id">): string {
  return "/iptv/watch/" + iptvRouteKey(channel.id);
}

export function iptvGroupPath(group: string): string {
  return "/iptv/category/" + encodeURIComponent(group);
}
