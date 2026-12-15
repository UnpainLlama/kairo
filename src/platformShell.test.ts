/// <reference types="vite/client" />

import appSource from './App.tsx?raw';
import shellStyles from './styles.css?raw';
import switcherStyles from './styles-menu.css?raw';
import movieStyles from './styles-netflix.css?raw';
import rootWorker from '../worker/index.ts?raw';
import rootWrangler from '../wrangler.jsonc?raw';
import animeApp from '../apps/anime/src/App.tsx?raw';
import animeWorker from '../apps/anime/worker/index.ts?raw';
import animeWrangler from '../apps/anime/wrangler.jsonc?raw';
import { describe, expect, it } from 'vitest';

/**
 * Collect ordinary CSS rule selectors while descending through @media blocks.
 * Keyframe steps are intentionally ignored because they are not page selectors.
 */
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
      const isAtRule = prelude.startsWith('@');

      if (!isAtRule && prelude && !inheritedSkip) {
        selectors.push(...prelude.split(',').map((selector) => selector.trim()));
      }

      const isKeyframes = /^@(?:-webkit-)?keyframes\b/i.test(prelude);
      skippedContexts.push(inheritedSkip || isKeyframes);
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

describe('Kairo platform shell boundaries', () => {
  it('keeps the shared shell landmarks and skip link in the root app', () => {
    for (const shellMarker of [
      'className="kc-app',
      'className="kc-rail"',
      'className="kc-topbar"',
      'id="main" className="kc-main"',
      'className="kc-mobile-nav"',
      'className="kc-skip"',
    ]) {
      expect(appSource).toContain(shellMarker);
    }
  });

  it('keeps the Movies/Anime section switcher destinations and accessible name', () => {
    expect(appSource).toContain('aria-label="Choose a Kairo section"');
    expect(appSource).toMatch(/to="\/"\s+className="kc-orb-option active"/);
    expect(appSource).toContain('href="/anime"');
    expect(appSource).toContain('<b>Movies</b>');
    expect(appSource).toContain('<b>Anime</b>');
  });

  it('keeps the outer shell and switcher style hooks available', () => {
    for (const selector of [
      '.kc-app',
      '.kc-rail',
      '.kc-topbar',
      '.kc-main',
      '.kc-mobile-nav',
    ]) {
      expect(shellStyles).toContain(selector);
    }

    expect(switcherStyles).toContain('.kc-menu-trigger');
    expect(switcherStyles).toContain('.kc-orb-panel');
    expect(switcherStyles).toContain('.kc-orb-option');
  });

  it('keeps all ordinary Movies stylesheet selectors inside the .nf namespace', () => {
    const selectors = collectSelectors(movieStyles);
    const unscoped = selectors.filter(
      (selector) => !/^\.nf(?:[-\s.#:\[>+~*]|$)/.test(selector),
    );

    expect(selectors.length).toBeGreaterThan(0);
    expect(unscoped).toEqual([]);
  });

  it('keeps Anime in its own app and Worker behind the root service proxy', () => {
    expect(animeApp.length).toBeGreaterThan(0);
    expect(animeWorker.length).toBeGreaterThan(0);
    expect(animeWrangler.length).toBeGreaterThan(0);
    expect(rootWorker).toContain('ANIME_SERVICE?:');
    expect(rootWorker).toContain("app.all('/anime',");
    expect(rootWorker).toContain("app.all('/anime/*',");
    expect(rootWrangler).toContain('"binding": "ANIME_SERVICE"');
  });
});
