import { describe, expect, it } from "vitest";
import type { ImportedIptvChannel } from "./iptvPlaylist";
import {
  findIptvChannel,
  iptvChannelPath,
  iptvGroupPath,
  iptvRouteKey,
  iptvWatchPath,
} from "./iptvStorage";

const channel: ImportedIptvChannel = {
  id: "news-channel::https://example.com/live.m3u8",
  name: "News Channel",
  url: "https://example.com/live.m3u8",
  group: "News",
  source: "Test playlist",
  importedAt: 1_798_000_000_000,
};

describe("IPTV channel routes", () => {
  it("creates stable short route keys without exposing the playlist identity", () => {
    const key = iptvRouteKey(channel.id);
    expect(key).toMatch(/^[a-z0-9]+$/);
    expect(iptvRouteKey(channel.id)).toBe(key);
    expect(key).not.toContain(channel.id);
  });

  it("resolves a channel from its route key", () => {
    expect(findIptvChannel([channel], iptvRouteKey(channel.id))).toEqual(channel);
    expect(findIptvChannel([channel], "missing")).toBeUndefined();
  });

  it("creates independent channel and watch routes", () => {
    const key = iptvRouteKey(channel.id);
    expect(iptvChannelPath(channel)).toBe("/iptv/channel/" + key);
    expect(iptvWatchPath(channel)).toBe("/iptv/watch/" + key);
  });

  it("encodes group labels as a single route segment", () => {
    expect(iptvGroupPath("News / Sports")).toBe("/iptv/category/News%20%2F%20Sports");
  });
});
