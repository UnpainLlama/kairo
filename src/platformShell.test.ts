import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

function readProjectFile(path: string): string {
  return readFileSync(resolve(root, path), 'utf8');
}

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
  const app = readProjectFile('src/App.tsx');

  it('keeps the shared shell landmarks and skip link in the root app', () => {
    for (const shellMarker of [
      'className={\`kc-app',
      'className="kc-rail"',
      'className="kc-topbar"',
      'id="main" className="kc-main"',
      'className="kc-mobile-nav"',
      'className="kc-skip"',
    ]) {
      expect(app).toContain(shellMarker);
    }
  });

  it('keeps the Movies/Anime section switcher destinations and accessible name', () => {
    expect(app).toContain('aria-label="Choose a Kairo section"');
    expect(app).toMatch(/to="\/"\s+className="kc-orb-option active"/);
    expect(app).toContain('href="/anime"');
    expect(app).toContain('<b>Movies</b>');
    expect(app).toContain('<b>Anime</b>');
  });

  it('keeps the outer shell and switcher style hooks available', () => {
    const shellStyles = readProjectFile('src/styles.css');
    const switcherStyles = readProjectFile('src/styles-menu.css');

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
    const movieStyles = readProjectFile('src/styles-netflix.css');
    const selectors = collectSelectors(movieStyles);
    const unscoped = selectors.filter(
      (selector) => !/^\.nf(?:[-\s.#:\[>+~*]|$)/.test(selector),
    );

    expect(selectors.length).toBeGreaterThan(0);
    expect(unscoped).toEqual([]);
  });

  it('keeps Anime in its own app and Worker behind the root service proxy', () => {
    for (const path of [
      'apps/anime/src/App.tsx',
      'apps/anime/worker/index.ts',
      'apps/anime/wrangler.jsonc',
    ]) {
      expect(readProjectFile(path).length, path).toBeGreaterThan(0);
    }

    const rootWorker = readProjectFile('worker/index.ts');
    const rootWrangler = readProjectFile('wrangler.jsonc');

    expect(rootWorker).toContain('ANIME_SERVICE?:');
    expect(rootWorker).toContain("app.all('/anime',");
    expect(rootWorker).toContain("app.all('/anime/*',");
    expect(rootWrangler).toContain('"binding": "ANIME_SERVICE"');
  });
});
