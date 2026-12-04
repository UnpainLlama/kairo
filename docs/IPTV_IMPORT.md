# IPTV playlist import

The IPTV importer is available at /iptv.

## Sources

The importer includes direct source presets for IPTV.org's Kids, Animation, Movies and Series category playlists, plus country playlists from the Kairo IPTV fork:

- https://github.com/UnpainLlama/iptv
- https://github.com/iptv-org/iptv

A custom remote URL must be an HTTPS M3U file hosted by `iptv-org.github.io` or `raw.githubusercontent.com`. Local M3U files can be opened from the browser without a remote fetch.

## Import flow

1. Choose a preset or paste a supported playlist URL.
2. Load the playlist and search or filter its channel entries.
3. Select the channels to add.
4. The selection is stored in this browser. It can be removed later or exported as a new M3U playlist.

Imported channels are currently stored in local browser storage, not in a Kairo account or database. This is an import foundation; playback, cross-device sync, programme guides and the polished channel-browsing experience are separate follow-up work.

## Playlist fetch boundary

The root Worker fetches remote M3U files server-side to avoid browser CORS failures. It accepts only HTTPS playlist URLs on the two hosts above, validates every redirect, applies a 20-second timeout and limits playlist content to 8 MB. It does not fetch or proxy individual channel streams during import.
