import { describe, expect, it } from "vitest";
import { normalizeAnime, normalizeAnimeList, normalizeLatestEpisodeFeed, stripHtml } from "./normalize";

describe("Miruro response normalization", () => {
  it("normalizes AniList-style title fields and artwork", () => {
    expect(normalizeAnime({
      id: 20,
      title: { english: "Naruto", romaji: "NARUTO", native: "ナルト" },
      coverImage: { large: "https://images.example/poster.jpg" },
      bannerImage: "https://images.example/banner.jpg",
      averageScore: 80,
      genres: ["Action", "Adventure"],
      startDate: { year: 2002 },
    })).toMatchObject({
      id: "20",
      title: "Naruto",
      romajiTitle: "NARUTO",
      coverImage: "https://images.example/poster.jpg",
      bannerImage: "https://images.example/banner.jpg",
      score: 80,
      genres: ["Action", "Adventure"],
      year: 2002,
    });
  });

  it("prefers Romaji over a Japanese userPreferred title when English is unavailable", () => {
    expect(normalizeAnime({
      id: "naruto",
      title: { userPreferred: "ナルト", romaji: "NARUTO", native: "ナルト" },
    })).toMatchObject({
      title: "NARUTO",
      romajiTitle: "NARUTO",
      nativeTitle: "ナルト",
    });
  });

  it("normalizes external metadata and keeps the Miruro compatibility mapping separate", () => {
    expect(normalizeAnime({
      id: "11",
      miruroId: "20",
      title: { english: "Naruto", romaji: "NARUTO", native: "ナルト" },
      coverImage: { large: "https://images.example/naruto.jpg" },
      averageScore: "80.12",
      popularity: "900000",
      episodes: 220,
      genres: ["Action"],
      startDate: { year: 2002 },
    })).toMatchObject({
      id: "11",
      miruroId: "20",
      title: "Naruto",
      score: 80.12,
      popularity: 900000,
      episodes: 220,
    });
  });

  it("preserves pagination fields from the standard Miruro results envelope", () => {
    const list = normalizeAnimeList({
      success: true,
      data: {
        page: 2,
        perPage: 20,
        total: 45,
        hasNextPage: true,
        results: [{ id: 1, title: { romaji: "Title 1" } }, { id: 2, title: { english: "Title 2" } }],
      },
    });
    expect(list).toMatchObject({
      page: 2,
      perPage: 20,
      total: 45,
      hasNextPage: true,
      items: [{ id: "1", title: "Title 1" }, { id: "2", title: "Title 2" }],
    });
  });

  it("normalizes the unwrapped result object returned by the Anime Worker", () => {
    const list = normalizeAnimeList({
      page: 1,
      perPage: 24,
      total: 1,
      hasNextPage: false,
      results: [{ id: 20, title: { english: "Naruto" }, coverImage: { large: "https://images.example/naruto.jpg" } }],
    });
    expect(list).toMatchObject({
      page: 1,
      perPage: 24,
      total: 1,
      hasNextPage: false,
      items: [{ id: "20", title: "Naruto" }],
    });
  });

  it("normalizes paginated Sub and Dub latest-episode feed payloads", () => {
    const sub = normalizeLatestEpisodeFeed({
      airType: "sub",
      timezone: "Africa/Johannesburg",
      page: 2,
      perPage: 12,
      total: 13,
      totalPages: 2,
      hasNextPage: false,
      episodes: [{
        id: "one-piece", route: "one-piece", title: "One Piece", malId: "21",
        episodeNumber: 1150, episodeDate: "2026-12-01T19:00:00+02:00",
        airType: "sub", format: "TV", year: 1999, averageScore: 86.4,
        coverImage: "https://img.example/one-piece.jpg",
      }],
    });
    expect(sub).toMatchObject({
      airType: "sub", page: 2, perPage: 12, total: 13, totalPages: 2,
      hasNextPage: false,
      episodes: [{
        route: "one-piece", malId: "21", episodeNumber: 1150, airType: "sub",
        format: "TV", year: 1999, averageScore: 86.4,
      }],
    });

    const dub = normalizeLatestEpisodeFeed({
      airType: "dub",
      page: 1,
      episodes: [{ id: "frieren", route: "frieren", title: "Frieren", episodeNumber: 4, airType: "dub" }],
    });
    expect(dub.airType).toBe("dub");
    expect(dub.episodes[0]).toMatchObject({ route: "frieren", episodeNumber: 4, airType: "dub" });
  });

  it("prefers English timetable names and retains Japanese names separately", () => {
    expect(normalizeLatestEpisodeFeed({
      airType: "sub",
      episodes: [{
        id: "naruto", route: "naruto",
        title: "ナルト", english: "Naruto", romaji: "NARUTO", native: "ナルト",
        episodeNumber: 1, airType: "sub",
      }],
    }).episodes[0]).toMatchObject({
      title: "Naruto",
      romajiTitle: "NARUTO",
      nativeTitle: "ナルト",
    });
  });

  it("strips markup from provider descriptions before rendering", () => {
    expect(stripHtml("A story<br/>with <b>bold</b> &amp; special entities")).toBe("A story\nwith bold & special entities");
  });
});
