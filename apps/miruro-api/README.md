# Self-hosted Miruro API on Cloudflare Workers

This directory contains the Miruro Cloudflare Worker implementation, deployed as a separate Worker named `miruro-api`. It does not call the public Vercel demo and does not require a VPS.

## Source and license

- Worker API version declared in source: `2.3.2`
- Original project: [Shineii86/MiruroAPI](https://github.com/Shineii86/MiruroAPI)
- Source mirror: [lightswich2/usethisapi](https://github.com/lightswich2/usethisapi), pinned snapshot `78029e369b7c8830697a21a71100b36b466b35af`
- Mirrored `worker.js` Git blob: `95476ba57a9efcd1751cc4c50bcb28d00b5dbd36`
- MIT license and original copyright notice are included in this directory.

The vendored Worker source is committed in Kairo, so deployments no longer need to clone another GitHub repository at runtime.

## Cloudflare deployment

From this directory:

```bash
npx wrangler@4 deploy --config wrangler.jsonc
```

The Worker is named `miruro-api`. Its public `workers.dev` route is disabled. Kairo Anime accesses it through the Cloudflare Service Binding configured in `apps/anime/wrangler.jsonc`:

```jsonc
{
  "binding": "MIRURO_API",
  "service": "miruro-api"
}
```

Only the Cloudflare deployment credentials are required in GitHub Actions. No Vercel API URL, VPS, hostname, or additional API secret is needed.

## API endpoints

The upstream Worker exposes AniList-backed discovery and details endpoints including:

- `/api/search`, `/api/suggestions`, `/api/filter`
- `/api/trending`, `/api/popular`, `/api/top`, `/api/upcoming`, `/api/recent`, `/api/random`
- `/api/info/:id`, `/api/genres`, `/api/tags`, `/api/providers`, `/api/health`
- `/api/episodes/:id`, `/api/watch/:provider/:anilistId/:category/:slug`, `/api/stream`

The Worker uses native Cloudflare runtime APIs and does not need an Express server or external database.

## Streaming limitation

The upstream author marks the Cloudflare Worker implementation as experimental. Its streaming code is included, but the author explicitly says Worker-originated requests may still be blocked by Miruro's Cloudflare protection and that this has not been verified in production. Deploying it does not guarantee M3U8 playback. Kairo must smoke-test streaming separately before treating the player as available.

The upstream project is described as educational-use only, does not host media files, and is not affiliated with Miruro. Review the upstream licence, project notice, and applicable content rights before using it.
