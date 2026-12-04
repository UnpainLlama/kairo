import { describe, expect, it } from "vitest";
import { parseM3uPlaylist, serializeM3uPlaylist } from "./iptvPlaylist";

describe("IPTV M3U playlist parser", () => {
  it("reads channel names, IDs, logos, and groups", () => {
    const input = [
      "#EXTM3U",
      '#EXTINF:-1 tvg-id="nick.fr" tvg-name="Nickelodeon" tvg-logo="https://img.example/nick.png" group-title="Kids",Nickelodeon France',
      "#EXTVLCOPT:http-user-agent=Example",
      "https://streams.example/nick/master.m3u8",
    ].join("\n");

    expect(parseM3uPlaylist(input)).toEqual([{
      id: "nick.fr::https://streams.example/nick/master.m3u8",
      name: "Nickelodeon",
      tvgId: "nick.fr",
      logo: "https://img.example/nick.png",
      group: "Kids",
      url: "https://streams.example/nick/master.m3u8",
    }]);
  });

  it("keeps commas inside quoted metadata and channel titles", () => {
    const input = [
      "#EXTM3U",
      '#EXTINF:-1 group-title="Kids, Animation" tvg-name="The Show, Special",A listed title',
      "https://streams.example/show.m3u8",
    ].join("\n");
    const [channel] = parseM3uPlaylist(input);
    expect(channel.name).toBe("The Show, Special");
    expect(channel.group).toBe("Kids, Animation");
  });

  it("uses EXTGRP where group-title is absent and ignores duplicate URLs", () => {
    const input = [
      "#EXTM3U",
      "#EXTGRP:Kids",
      "#EXTINF:-1,Channel A",
      "https://streams.example/a.m3u8",
      "#EXTINF:-1,Channel A duplicate",
      "https://streams.example/a.m3u8",
    ].join("\n");
    expect(parseM3uPlaylist(input)).toMatchObject([{ name: "Channel A", group: "Kids" }]);
    expect(parseM3uPlaylist(input)).toHaveLength(1);
  });

  it("skips malformed entries and non-stream schemes", () => {
    const input = [
      "#EXTM3U",
      "#EXTINF:-1,No URL",
      "#EXTINF:-1,Plugin URL",
      "plugin://channel/1",
      "#EXTINF:-1,Valid",
      "https://streams.example/valid.m3u8",
    ].join("\n");
    expect(parseM3uPlaylist(input).map((item) => item.name)).toEqual(["Valid"]);
  });

  it("exports an importable M3U playlist", () => {
    const channels = parseM3uPlaylist([
      "#EXTM3U",
      '#EXTINF:-1 tvg-id="one" group-title="Kids",One',
      "https://streams.example/one.m3u8",
    ].join("\n"));
    const roundTrip = parseM3uPlaylist(serializeM3uPlaylist(channels));
    expect(roundTrip).toEqual(channels);
  });
});
