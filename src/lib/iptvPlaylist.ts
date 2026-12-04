export type IptvChannel = {
  id: string;
  name: string;
  url: string;
  group: string;
  tvgId?: string;
  logo?: string;
};

export type ImportedIptvChannel = IptvChannel & {
  source: string;
  importedAt: number;
};

const STREAM_SCHEMES = new Set(["http:", "https:", "rtmp:", "rtmps:"]);

function findUnquotedComma(value: string): number {
  let inQuotes = false;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '"') inQuotes = !inQuotes;
    else if (value[index] === "," && !inQuotes) return index;
  }
  return -1;
}

function readAttributes(value: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const expression = /([A-Za-z0-9_-]+)="([^"]*)"/g;
  for (const match of value.matchAll(expression)) {
    attributes[match[1].toLowerCase()] = match[2].trim();
  }
  return attributes;
}

function isStreamUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return STREAM_SCHEMES.has(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function parseM3uPlaylist(source: string): IptvChannel[] {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  const channels: IptvChannel[] = [];
  const seenUrls = new Set<string>();
  let pending: { name: string; group: string; tvgId?: string; logo?: string } | null = null;
  let pendingGroup = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      const metadata = line.slice("#EXTINF:".length);
      const comma = findUnquotedComma(metadata);
      if (comma < 0) {
        pending = null;
        continue;
      }

      const attributes = readAttributes(metadata.slice(0, comma));
      const listedName = metadata.slice(comma + 1).trim();
      const name = attributes["tvg-name"] || listedName || "Unnamed channel";
      pending = {
        name,
        group: attributes["group-title"] || pendingGroup || "Uncategorised",
        ...(attributes["tvg-id"] ? { tvgId: attributes["tvg-id"] } : {}),
        ...(attributes["tvg-logo"] ? { logo: attributes["tvg-logo"] } : {}),
      };
      continue;
    }

    if (line.startsWith("#EXTGRP:")) {
      pendingGroup = line.slice("#EXTGRP:".length).trim();
      if (pending && pending.group === "Uncategorised") pending.group = pendingGroup || "Uncategorised";
      continue;
    }

    if (line.startsWith("#")) continue;
    if (!pending || !isStreamUrl(line)) continue;
    if (seenUrls.has(line)) {
      pending = null;
      continue;
    }

    seenUrls.add(line);
    const id = (pending.tvgId || pending.name) + "::" + line;
    channels.push({ id, ...pending, url: line });
    pending = null;
  }

  return channels;
}

function safeAttribute(value: string): string {
  return value.replace(/["\r\n]/g, " ").trim();
}

export function serializeM3uPlaylist(channels: IptvChannel[]): string {
  const lines = ["#EXTM3U"];
  for (const channel of channels) {
    const attrs = [
      channel.tvgId ? 'tvg-id="' + safeAttribute(channel.tvgId) + '"' : "",
      channel.logo ? 'tvg-logo="' + safeAttribute(channel.logo) + '"' : "",
      channel.group ? 'group-title="' + safeAttribute(channel.group) + '"' : "",
    ].filter(Boolean).join(" ");
    lines.push("#EXTINF:-1" + (attrs ? " " + attrs : "") + "," + safeAttribute(channel.name));
    lines.push(channel.url);
  }
  return lines.join("\n") + "\n";
}
