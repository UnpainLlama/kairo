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

  it('retains the shared shell landmarks and skip link', () => {
    for (const marker of [
      "className={'kc-app mv-app'",
      'className="kc-rail"',
      'className="kc-topbar"',
      'id="main" className="kc-main"',
      'className="kc-mobile-nav"',
      'className="kc-skip"',
    ]) expect(app).toContain(marker);
  });

  it('uses Home, Browse, Search and Library as the primary navigation', () => {
    for (const route of ["to: '/'", "to: '/browse'", "to: '/search'", "to: '/library'"]) expect(app).toContain(route);
    expect(app).not.toContain('One Kairo. Two worlds.');
    expect(app).not.toContain('href="/anime"');
    expect(app).toContain('path="/anime"');
    expect(app).toContain('to="/browse?genre=anime"');
  });

  it('exposes canonical routes and retains Movie/TV deep links', () => {
    for (const route of [
      'path="/browse"',
      'path="/search"',
      'path="/library"',
      'path="/title/movie/:externalId"',
      'path="/title/tv/:externalId"',
      'path="/title/anime/:id"',
      'path="/watch/movie/:externalId"',
      'path="/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber"',
      'path="/watch/anime/:id/:episode"',
      'path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber"',
    ]) expect(app).toContain(route);
  });

  it('keeps the Anime Worker API and compatibility deep-link service while moving /anime root to the app', () => {
    const rootWorker = readProjectFile('worker/index.ts');
    const rootWrangler = readProjectFile('wrangler.jsonc');
    expect(rootWorker).toContain('ANIME_SERVICE?:');
    expect(rootWorker).toContain("app.all('/api/anime',");
    expect(rootWorker).toContain("app.all('/api/anime/*',");
    expect(rootWorker).not.toContain("app.all('/anime',");
    expect(rootWorker).toContain("app.all('/anime/*',");
    expect(rootWrangler).toContain('"binding": "ANIME_SERVICE"');
    expect(rootWrangler).toContain('"/anime/*"');
    expect(rootWrangler).not.toContain('"/anime",');
  });

  it('keeps Movie CSS isolated and exposes the Anime catalogue in global Browse', () => {
    const movieStyles = readProjectFile('src/styles-netflix.css');
    const browse = readProjectFile('src/pages/BrowsePage.tsx');
    const selectors = collectSelectors(movieStyles);
    const unscoped = selectors.filter(selector => !/^\.nf(?:[-\s.#:\[>+~*]|$)/.test(selector));
    expect(selectors.length).toBeGreaterThan(0);
    expect(unscoped).toEqual([]);
    expect(browse).toContain("params.get('genre') === 'anime'");
    expect(browse).toContain('/api/anime/animeschedule/catalogue?');
    expect(browse).toContain("to={'/title/anime/' + encodeURIComponent(item.id)}");
  });
});
