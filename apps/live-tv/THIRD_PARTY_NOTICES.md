# Third-party notices

The Live TV channel route inventory in `worker/catalogue.ts` is mapped from the public `dev` branch of:

- Project: Catch-up TV & More
- Repository: https://github.com/Catch-up-TV-and-More/plugin.video.catchuptvandmore
- Maintainer fork used for the route map: https://github.com/UnpainLlama/plugin.video.catchuptvandmore
- Source commit: `fb0aa6d933fc53ba62ffaf4d791b17113b1f2516`
- License: GNU General Public License v2.0

The inventory preserves channel names, catalogue IDs, enabled flags, region groupings, XMLTV identifiers, Kodi resolver callback identifiers, and menu-route identifiers. The original Kodi Python runtime is not embedded or executed by this Worker.

Resolver adapters in this directory are reimplementations for the Cloudflare Workers runtime. They do not import or execute Kodi, CodeQuick, urlquick, or the source add-on's Python modules. Source-derived metadata remains attributed to Catch-up TV & More under GPL-2.0; see `LICENSE.txt`.

Only provider endpoints intended for public playback are checked. This project does not bypass authentication, DRM, paywalls, bot challenges, geographic entitlements, or provider access controls.

## Additional channel source

The Nickelodeon France channel entry and HLS URL pointer were sourced from:

- Playlist repository: https://github.com/UnpainLlama/iptv
- Playlist file: https://github.com/UnpainLlama/iptv/blob/master/streams/fr.m3u
- Playlist entry: `Nickelodeon.fr@SD`
- Repository data license: Unlicense

The playlist repository's license applies to its repository contents, not to the Nickelodeon programme feed, the underlying broadcast, or any right to redistribute it. Kairo keeps rights review outstanding and does not bypass provider authentication, DRM, paywalls, bot challenges, or geographic restrictions.
