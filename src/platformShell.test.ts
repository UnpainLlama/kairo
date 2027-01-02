import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readProjectFile(path: string): string {
  const projectRoot = new URL('../', import.meta.url);
  return readFileSync(new URL(path, projectRoot), 'utf8');
}

function collectSelectors(cssText: string): string[] {
  const css = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors: string[] = [];
  const skippedContexts: boolean[] = [];
  let preludeStart = 0;
  for (let index = 0; index < css.length; index += 1) {
    const character = css[index];
    if (character === '{') {
      const prelude = css.slice(preludeStart, index).trim();
      const inheritedSkip = skippedContexts.at(-1) ?? false;
      if (!prelude.startsWith('@') && prelude && !inheritedSkip) {
        selectors.push(...prelude.split(',').map(selector => selector.trim()));
      }
      const keyframes = /^@(?:-webkit-)?keyframes\b/i.test(prelude);
      skippedContexts.push(inheritedSkip || keyframes);
      preludeStart = index + 1;
    } else if (character === '}') {
      skippedContexts.pop();
      preludeStart = index + 1;
    } else if (character === ';' && skippedContexts.length === 0) {
      preludeStart = index + 1;
    }
  }
  return selectors;
}

describe('KAIRO unified platform shell', () => {
  const app = readProjectFile('src/App.tsx');

  it('uses the horizontal site header, shared navigation and skip link', () => {
    for (const marker of [
      'className="kc-site-header"',
      'className="kc-site-nav"',
      'className="kc-site-actions"',
      'id="main" className="kc-main"',
      'className="kc-mobile-nav"',
      'className="kc-skip"',
    ]) expect(app).toContain(marker);
    expect(app).not.toContain('className="kc-rail"');
    expect(app).not.toContain('className="kc-topbar"');
  });

  it('uses Home, Browse, Search and Library as primary destinations', () => {
    for (const route of ["to: '/'", "to: '/schedule'", "to: '/search'", "to: '/library'"]) expect(app).toContain(route);
    expect(app).toContain("{ to: browseDestination, label: 'Browse' }");
    expect(app).toContain("preferences.defaultBrowseType === 'anime'");
    expect(app).toContain("'/browse?type=movie'");
    expect(app).toContain("'/browse?type=tv'");
    expect(app).not.toContain('One Kairo. Two worlds.');
    expect(app).not.toContain('href="/anime"');
    expect(app).toContain('path="/anime"');
    expect(app).toContain('to="/browse?genre=anime"');
  });

  it('exposes canonical routes and native Anime details', () => {
    for (const route of [
      'path="/browse"',
      'path="/search"',
      'path="/library"',
      'path="/schedule"',
      'path="/title/:mediaType/:externalId"',
      'path="/watch/movie/:externalId"',
      'path="/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber"',
      'path="/watch/anime/:id/:episode"',
      'path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber"',
    ]) expect(app).toContain(route);
    expect(app).toContain('<TitleDetailsPage />');
    const titleRouter = readProjectFile('src/pages/TitleDetailsPage.tsx');
    expect(titleRouter).toContain("mediaType === 'movie'");
    expect(titleRouter).toContain("mediaType === 'tv'");
    expect(titleRouter).toContain("mediaType === 'anime'");
    expect(app).toContain('path="/title/:mediaType/:externalId"');
    expect(app).toContain('<Route path="/history" element={<Navigate to="/library?filter=history" replace />} />');
  });

  it('places Movie/TV language filtering inside the shared Browse catalogue', () => {
    const browse = readProjectFile('src/pages/MoviesBrowsePage.tsx');
    expect(browse).toContain('function LanguageMenu');
    expect(browse).toContain("query.set('language', language)");
    expect(browse).toContain('nf-language-options');
  });

  it('integrates the AnimeSchedule catalogue and Sub/Dub episode feed into the main Home', () => {
    const home = readProjectFile('src/pages/MoviesHomePage.tsx');
    expect(home).toContain('Top Picks For You');
    expect(home).toContain('Latest Episodes');
    expect(home).toContain('setAirType');
    expect(home).toContain('/api/anime/animeschedule/latest-episodes?');
    expect(home).toContain('/api/anime/animeschedule/catalogue?page=1');
    expect(home).toContain('Continue Watching Anime');
    expect(home).toContain('readAnimeLocalActivity');
  });

  it('combines TMDB and AnimeSchedule in the same Search page', () => {
    const search = readProjectFile('src/pages/MoviesSearchPage.tsx');
    expect(search).toContain("'/media/search?'");
    expect(search).toContain('/api/anime/animeschedule/catalogue?');
    expect(search).toContain("id: 'anime'");
    expect(search).toContain('/title/anime/');
    const searchBar = readProjectFile('src/components/SearchBar.tsx');
    expect(searchBar).toContain('/api/anime/animeschedule/catalogue?');
    expect(searchBar).toContain('animeItems.map');
    expect(searchBar).toContain("go('/title/anime/'");
  });

  it('shows the previous Anime local My List and history without changing their storage', () => {
    const library = readProjectFile('src/pages/MoviesLibraryPage.tsx');
    const adapter = readProjectFile('src/lib/animeLocalActivity.ts');
    const libraryComponent = readProjectFile('src/pages/MoviesLibraryPage.tsx');
    expect(library).toContain('readAnimeLocalActivity');
    expect(library).toContain('Anime · My List');
    expect(library).toContain('Anime · Watch History');
    expect(adapter).toContain('kairo.anime.my-list.v1');
    expect(adapter).toContain('kairo.anime.watch-history.v1');
    expect(adapter).toContain('localStorage.setItem');
    expect(adapter).toContain('removeAnimeSaved');
    expect(adapter).toContain('clearAnimeWatchHistory');
    expect(adapter).toContain("'kairo:anime-activity-change'");
    expect(adapter).toContain('kairo.anime.liked.v1');
    expect(adapter).toContain('toggleAnimeLiked');
    expect(library).toContain('Anime · Liked');
    expect(libraryComponent).toContain("filter === 'history'");
    expect(libraryComponent).toContain("filter === 'watched'");
    expect(libraryComponent).toContain("filter === 'continue'");
    expect(libraryComponent).toContain("filter === 'history'");
    expect(libraryComponent).toContain("filter === 'watched'");
    expect(libraryComponent).toContain("loadTvEpisodeProgress(mediaScopeId, controller.signal, limit, continueOnly)");
    expect(libraryComponent).toContain("const includeEpisodeHistory = filter === 'continue' || filter === 'history' || filter === 'watched'");
    expect(libraryComponent).toContain('TV Watch History');
    expect(libraryComponent).toContain('Watched TV Episodes');
  });

  it('migrates the Anime weekly schedule into the main shell using a local IANA timezone', () => {
    const schedule = readProjectFile('src/pages/AnimeSchedulePage.tsx');
    expect(schedule).toContain('/api/anime/animeschedule/timetables/');
    expect(schedule).toContain('Intl.DateTimeFormat().resolvedOptions().timeZone');
    expect(schedule).toContain("(['all', 'sub', 'dub'] as const)");
    expect(app).toContain('<AnimeSchedulePage />');
  });

  it('filters unified Search results through the supported TMDB and AnimeSchedule query parameters', () => {
    const search = readProjectFile('src/pages/MoviesSearchPage.tsx');
    expect(search).toContain("mediaParams.set('year', year)");
    expect(search).toContain("mediaParams.set('language', language)");
    expect(search).toContain("animeParams.set('year', year)");
    expect(search).toContain("animeParams.set('genre', animeGenre)");
    expect(search).toContain("animeParams.set('season', season)");
    expect(search).toContain("animeParams.set('format', format)");
    expect(search).toContain("animeParams.set('status', status)");
    expect(search).toContain("onFilterChange('clear','')");
    expect(search).toContain("key={params.toString()}");
    expect(search).toContain('className="kairo-search-filters"');
    expect(search).toContain("animeParams.set('studio', animeStudio)");
    expect(search).toContain("animeParams.set('source', animeSource)");
    expect(search).toContain("animeParams.set('duration', duration)");
    expect(search).toContain("animeParams.set('episodes', episodeCount)");
    expect(search).toContain("new URLSearchParams({ q: query, page: String(page), sort })");
    expect(search).toContain('if (page > mediaPages)');
    expect(search).toContain('if (page > 1 && !animeHasNext)');
  });

  it('records recent KAIRO searches and exposes recent-search controls', () => {
    const search = readProjectFile('src/components/SearchBar.tsx');
    const history = readProjectFile('src/lib/searchHistory.ts');
    expect(search).toContain('submitKairoSearch');
    expect(search).toContain('Recent searches');
    expect(search).toContain('clearRecentSearches');
    expect(history).toContain('kairo.search-history.v1');
    expect(history).toContain('KAIRO_SEARCH_HISTORY_EVENT');
    expect(history).toContain('MAX_RECENT_SEARCHES = 12');
    const historyTests = readProjectFile('src/lib/searchHistory.test.ts');
    expect(historyTests).toContain('deduplicates case-insensitively');
  });

  it('uses the existing Anime episode metadata service in native Anime details', () => {
    const detail = readProjectFile('src/pages/AnimeDetailPage.tsx');
    expect(detail).toContain('/api/anime/episodes/animeschedule/');
    expect(detail).toContain('toggleAnimeSaved');
    expect(detail).toContain('Related Anime');
    expect(detail).toContain('className="nf-detail"');
    expect(detail).toContain('className="nf-detail-hero"');
    expect(detail).toContain('toggleAnimeLiked');
    expect(detail).toContain('aria-pressed={liked}');
  });

  it('keeps Anime Browse studio/source, seasonal, runtime and episode filters on the supported API contract', () => {
    const browse = readProjectFile('src/pages/BrowsePage.tsx');
    expect(browse).toContain("loadCategories('studios')");
    expect(browse).toContain("loadCategories('sources')");
    expect(browse).toContain('try {\n        const response = await fetch');
    expect(browse).toContain("value.set('studio', studio)");
    expect(browse).toContain("value.set('source', source)");
    expect(browse).toContain("value.set('duration', duration)");
    expect(browse).toContain("value.set('episodes', episodes)");
    expect(browse).toContain("routeCategory === 'seasonal'");
    const worker = readProjectFile('apps/anime/worker/animeschedule.ts');
    expect(worker).toContain('source.getAll("studio")');
    expect(worker).toContain('source.getAll("source")');
    expect(worker).toContain('source.get("duration")');
    expect(worker).toContain('source.get("episodes")');
  });

  it('keeps the Anime Worker API and compatibility deep-link service', () => {
    const rootWorker = readProjectFile('worker/index.ts');
    const app = readProjectFile('src/App.tsx');
    const rootWrangler = readProjectFile('wrangler.jsonc');
    expect(rootWorker).toContain('ANIME_SERVICE?:');
    expect(rootWorker).toContain("app.all('/api/anime',");
    expect(rootWorker).toContain("app.all('/api/anime/*',");
    expect(rootWorker).toContain("app.all('/anime/search',");
    expect(rootWorker).toContain("app.all('/anime/browse',");
    expect(rootWorker).toContain("app.all('/anime/schedule',");
    expect(rootWorker).toContain("app.all('/anime/history',");
    expect(rootWorker).toContain("app.all('/anime/:id',");
    expect(rootWorker).toContain("app.all('/anime/watch/:id/:episode'");
    expect(rootWorker).toContain("app.all('/anime/watch/*', (c) => c.redirect('/browse?genre=anime', 308));");
    expect(rootWorker).not.toContain("app.all('/anime/watch/*', (c) => proxyAnimeRequest");
    expect(app).toContain("const destination = '/watch/anime/' + encodeURIComponent(slug)");
    expect(rootWorker).toContain("app.all('/anime/seasonal',");
    expect(rootWorker).toContain("app.all('/anime/my-list',");
    expect(rootWorker).toContain("app.all('/anime/community',");
    expect(rootWorker).not.toContain("app.all('/anime/*', (c) => proxyAnimeRequest");
    expect(rootWorker).toContain("app.all('/anime/*', (c) => c.redirect('/browse?genre=anime', 308));");
    expect(rootWorker).not.toContain("app.all('/anime/*', (c) => proxyAnimeRequest");
    expect(rootWrangler).toContain('"binding": "ANIME_SERVICE"');
  });

  it('routes Movie, TV and Anime through the shared type-aware Player entry point', () => {
    const app = readProjectFile('src/App.tsx');
    const player = readProjectFile('src/pages/PlayerPage.tsx');
    const shell = readProjectFile('src/components/PlayerShell.tsx');
    expect(app).toContain('<Route path="/watch/movie/:externalId" element={<PlayerPage mediaType="movie" />} />');
    expect(app).toContain('<Route path="/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<PlayerPage mediaType="tv" />} />');
    expect(app).toContain('<Route path="/watch/anime/:id/:episode" element={<PlayerPage mediaType="anime" />} />');
    expect(player).toContain("mediaType === 'movie'");
    expect(player).toContain("mediaType === 'tv'");
    expect(player).toContain('<AnimePlayerPage />');
    expect(shell).toContain('kairo-player-topbar');
    const cine = readProjectFile('src/components/CineSrcEmbedPlayer.tsx');
    expect(cine).toContain('<PlayerShell title={title}');
    expect(cine).toContain('event.origin !== CINESRC_ORIGIN');
    expect(cine).toContain('event.source !== frameRef.current?.contentWindow');
    const anime = readProjectFile('src/pages/AnimePlayerPage.tsx');
    expect(anime).toContain('<PlayerShell');
    expect(anime).toContain('recordAnimeWatchProgress');
    expect(anime).toContain('aria-label="Previous episode"');
    expect(anime).toContain('aria-label="Next episode"');
    expect(anime).toContain('const canGoNext');
    expect(anime).toContain('/api/anime/stream?');
    expect(anime).toContain('event.origin !== ZOKOANIME_MESSAGE_ORIGIN');
    expect(anime).toContain('event.source !== zokoFrame.current?.contentWindow');
    const queueLinks = readProjectFile('src/pages/MoviesHomePage.tsx');
    expect(queueLinks).not.toContain('/anime/watch/');
  });

  it('preserves CineSrc and ZokoAnime message-origin/source validation', () => {
    const cine = readProjectFile('src/components/CineSrcEmbedPlayer.tsx');
    const anime = readProjectFile('src/pages/AnimePlayerPage.tsx');
    expect(cine).toContain('event.origin !== CINESRC_ORIGIN');
    expect(cine).toContain('event.source !== frameRef.current?.contentWindow');
    expect(anime).toContain('event.origin !== ZOKOANIME_MESSAGE_ORIGIN');
    expect(anime).toContain('event.source !== zokoFrame.current?.contentWindow');
    expect(anime).toContain("'/api/anime/stream?'");
    expect(anime).toContain("'/api/anime/episodes/animeschedule/'");
    expect(anime).toContain('recordAnimeWatchProgress');
  });

  it('includes the HLS.js dependency and common HLS player surface', () => {
    const rootPackage = readProjectFile('package.json');
    const lock = readProjectFile('package-lock.json');
    const hls = readProjectFile('src/components/KairoHlsPlayer.tsx');
    expect(rootPackage).toContain('"hls.js": "1.6.15"');
    expect(lock).toContain('"node_modules/hls.js"');
    expect(hls).toContain('Hls.isSupported()');
    expect(hls).toContain('MANIFEST_PARSED');
    expect(hls).toContain('currentLevel');
  });

  it('keeps Movie CSS isolated from unrelated pages', () => {
    const movieStyles = readProjectFile('src/styles-netflix.css');
    const selectors = collectSelectors(movieStyles);
    const unscoped = selectors.filter(selector => !/^\.nf(?:[-\s.#:\[>+~*]|$)/.test(selector));
    expect(selectors.length).toBeGreaterThan(0);
    expect(unscoped).toEqual([]);
  });
});
