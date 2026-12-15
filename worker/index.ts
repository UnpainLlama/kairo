/// <reference types="@cloudflare/workers-types" />
import { Hono, type Context, type Next } from 'hono';
import { cors } from 'hono/cors';
import { boundedInt } from './lib/validation';
import { clearSessionCookie, findSessionUser, revokeSession } from './auth/session';
import { registerAuthRoutes } from './auth/routes';
import { registerYouTubeMediaRoutes } from './youtube/routes';
import { registerYouTubeInnerTubeRoutes } from './youtube/innertube';
import { createCache } from './cache';
import { createTmdbMovieProvider } from './movies/providers/tmdb';
import { createMovieCatalogService } from './movies/service';
import { movieIdentity, persistMovieDetail, persistMovieSummary, searchStoredMovies } from './movies/repository';
import type { MovieDiscoverQuery, MovieListKind } from './movies/types';
import { createTmdbMediaProvider } from './media/providers/tmdb';
import { createMediaCatalogService } from './media/service';
import type { MediaDiscoverQuery, MediaListKind, MediaQueryType, MediaType } from './media/types';
import { ProviderError } from './errors';

interface Bindings {
  DB: D1Database;
  /** Cloudflare Service Binding to the independent Anime Worker. */
  ANIME_SERVICE?: { fetch(request: Request): Promise<Response> };
  APP_ENV?: string;
  APP_BASE_URL?: string;
  RESEND_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Master switch for YouTube media, OAuth, and discovery routes. */
  YOUTUBE_ENABLED?: string;
  /** Base64url-encoded 32-byte AES-GCM key used only for YouTube OAuth token encryption. */
  YOUTUBE_TOKEN_ENCRYPTION_KEY?: string;
  /** Server-only Google API key for public YouTube Data API reads. */
  YOUTUBE_DATA_API_KEY?: string;
  /** Explicit development/staging-only toggle for the unofficial YouTube.js experiment. */
  YOUTUBE_JS_EXPERIMENT_ENABLED?: string;
  /** Private Cloudflare Service Binding to the experimental YouTube.js gateway (staging only). */
  YOUTUBE_JS_GATEWAY?: { fetch(request: Request): Promise<Response> };
  /** Local-development URL for the separate experimental YouTube.js gateway. */
  YOUTUBE_JS_GATEWAY_URL?: string;
  /** Shared server-only bearer token for the experimental gateway. */
  YOUTUBE_JS_GATEWAY_TOKEN?: string;
  AUTH_EMAIL_FROM?: string;
  ALLOWED_ORIGIN?: string;
  /** Optional Workers KV namespace used as the provider-response cache (recommended on workers.dev). */
  METADATA_CACHE?: KVNamespace;
  /** TMDB API Read Access Token stored as a Cloudflare Worker secret. */
  TMDB_ACCESS_TOKEN?: string;
  /** Platform-level section switches; independent from provider switches. */
  MOVIES_SECTION_ENABLED?: string;
  ANIME_SECTION_ENABLED?: string;
  /** Enable TMDB-powered Movies discovery/search only after credentials and provider terms are approved. */
  MOVIES_TMDB_ENABLED?: string;
  /** Explicit owner approval for the provider's applicable licence, caching, and attribution terms. */
  MOVIES_TMDB_TERMS_APPROVED?: string;
  /** Enable admin-only incremental D1 ingestion. Requires MOVIES_TMDB_TERMS_APPROVED=true. */
  MOVIES_INGESTION_ENABLED?: string;
}

type Variables = { requestId: string };
type AppContext = Context<{ Bindings: Bindings; Variables: Variables }>;
const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use('/api/*', async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  await next();
});

app.use('/api/*', async (c, next) => {
  const origin = c.env.ALLOWED_ORIGIN;
  if (origin) {
    return cors({ origin, allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization'], credentials: true })(c, next);
  }
  await next();
});

app.use('/api/v1/me', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  await next();
});
app.use('/api/v1/me/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  await next();
});

function ok<T>(c: Context<{ Bindings: Bindings; Variables: Variables }>, data: T, meta: Record<string, unknown> = {}) {
  return c.json({ success: true, data, meta: { requestId: c.get('requestId'), ...meta } });
}

function fail(c: Context<{ Bindings: Bindings; Variables: Variables }>, status: 400 | 401 | 403 | 404 | 429 | 500 | 503, code: string, message: string) {
  return c.json({ success: false, error: { code, message }, meta: { requestId: c.get('requestId') } }, status);
}

const youtubeRouteGuard = async (c: AppContext, next: Next) => {
  if (c.env.YOUTUBE_ENABLED !== 'true') {
    return fail(c, 404, 'YOUTUBE_DISABLED', 'YouTube is temporarily unavailable.');
  }
  await next();
};
app.use('/api/v1/youtube', youtubeRouteGuard);
app.use('/api/v1/youtube/*', youtubeRouteGuard);
app.use('/api/v1/auth/youtube', youtubeRouteGuard);
app.use('/api/v1/auth/youtube/*', youtubeRouteGuard);

/** Keep Anime independently deployed while exposing its UI and API on Kairo's origin. */
async function proxyAnimeRequest(c: AppContext, stripUiPrefix = false): Promise<Response> {
  if (c.env.ANIME_SECTION_ENABLED === 'false') {
    return fail(c, 503, 'SECTION_DISABLED', 'Anime is disabled by platform configuration.');
  }
  const service = c.env.ANIME_SERVICE;
  if (!service) return fail(c, 503, 'ANIME_UNAVAILABLE', 'Anime is temporarily unavailable.');
  const target = new URL(c.req.url);
  if (stripUiPrefix) target.pathname = target.pathname.replace(/^\/anime(?=\/|$)/, '') || '/';
  return service.fetch(new Request(target.toString(), c.req.raw));
}

app.all('/anime', (c) => proxyAnimeRequest(c, true));
app.all('/anime/*', (c) => proxyAnimeRequest(c, true));
app.all('/api/anime', (c) => proxyAnimeRequest(c));
app.all('/api/anime/*', (c) => proxyAnimeRequest(c));

registerAuthRoutes(app);
registerYouTubeMediaRoutes(app);
registerYouTubeInnerTubeRoutes(app);

const moviesSectionGuard = async (c: AppContext, next: Next) => {
  if (c.env.MOVIES_SECTION_ENABLED === 'false') {
    return fail(c, 503, 'SECTION_DISABLED', 'Movies is disabled by platform configuration.');
  }
  await next();
};
app.use('/api/v1/movies/*', moviesSectionGuard);
app.use('/api/v1/media/*', moviesSectionGuard);
app.use('/api/v1/me/movies/*', moviesSectionGuard);
app.use('/api/v1/me/tv/*', moviesSectionGuard);

function moviesProviderEnabled(c: AppContext): boolean {
  return c.env.MOVIES_TMDB_ENABLED === 'true' && c.env.MOVIES_TMDB_TERMS_APPROVED === 'true';
}

/** Public, read-only platform inventory. It never returns provider credentials. */
app.get('/api/v1/platform/sections', async (c) => {
  c.header('Cache-Control', 'public, max-age=30');
  const moviesEnabled = c.env.MOVIES_SECTION_ENABLED !== 'false';
  const moviesProviderIsEnabled = moviesProviderEnabled(c);
  const moviesProviderConfigured = moviesProviderIsEnabled && Boolean(c.env.TMDB_ACCESS_TOKEN?.trim());
  const moviesCatalogueStatus = !moviesProviderIsEnabled ? 'disabled' : moviesProviderConfigured ? 'enabled' : 'unavailable';

  const youtubeEnabled = c.env.YOUTUBE_ENABLED === 'true';
  const youtubeConfigured = Boolean(c.env.YOUTUBE_DATA_API_KEY?.trim());
  const youtubeStatus = !youtubeEnabled ? 'disabled' : youtubeConfigured ? 'enabled' : 'unavailable';

  const animeEnabled = c.env.ANIME_SECTION_ENABLED !== 'false';
  let animeAvailable = false;
  if (animeEnabled && c.env.ANIME_SERVICE) {
    try {
      const response = await c.env.ANIME_SERVICE.fetch(new Request('https://anime.internal/api/health', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      }));
      const payload = await response.json().catch(() => null) as { success?: boolean; data?: { status?: string } } | null;
      animeAvailable = response.ok && payload?.success === true && payload.data?.status === 'ok';
    } catch {
      animeAvailable = false;
    }
  }

  return ok(c, {
    sections: [
      {
        id: 'movies',
        label: 'Movies',
        enabled: moviesEnabled,
        status: moviesEnabled ? 'enabled' : 'disabled',
        catalogueLabel: 'TMDB catalogue',
        catalogueStatus: !moviesEnabled ? 'disabled' : moviesCatalogueStatus,
      },
      {
        id: 'anime',
        label: 'Anime',
        enabled: animeEnabled,
        status: !animeEnabled ? 'disabled' : animeAvailable ? 'enabled' : 'unavailable',
      },
      {
        id: 'youtube',
        label: 'YouTube',
        enabled: youtubeEnabled,
        status: youtubeStatus,
      },
    ],
  });
});

function movieCatalog(c: AppContext) {
  const provider = createTmdbMovieProvider(fetch, c.env.TMDB_ACCESS_TOKEN);
  return createMovieCatalogService(provider, createCache(c.env));
}

function mediaCatalog(c: AppContext) {
  const provider = createTmdbMediaProvider(fetch, c.env.TMDB_ACCESS_TOKEN);
  return createMediaCatalogService(provider, createCache(c.env));
}

function movieProviderFailure(c: AppContext, error: unknown) {
  if (error instanceof ProviderError) {
    if (error.kind === 'not_found') return fail(c, 404, 'MOVIE_NOT_FOUND', 'The requested movie was not found.');
    if (error.kind === 'rate_limited') {
      c.header('Retry-After', String(error.retryAfterSeconds ?? 60));
      return fail(c, 429, 'MOVIE_PROVIDER_RATE_LIMITED', 'The movie metadata provider is rate limiting requests.');
    }
    if (error.kind === 'invalid_response') return fail(c, 503, 'MOVIE_PROVIDER_INVALID_RESPONSE', 'The movie metadata provider returned an unexpected response.');
  }
  logError(c, 'movies_provider_failed', error);
  return fail(c, 503, 'MOVIES_UNAVAILABLE', 'Movie discovery is temporarily unavailable.');
}

const MOVIE_LIST_KINDS: MovieListKind[] = [
  'trending_day', 'trending_week', 'popular', 'top_rated', 'upcoming', 'now_playing',
];

app.get('/api/v1/movies/discover', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const kindRaw = c.req.query('kind') ?? 'trending_week';
  if (!MOVIE_LIST_KINDS.includes(kindRaw as MovieListKind)) return fail(c, 400, 'VALIDATION_ERROR', 'kind must be trending_day, trending_week, popular, top_rated, upcoming, or now_playing.');
  const page = boundedInt(c.req.query('page'), 1, 1, 500);
  const yearRaw = c.req.query('year');
  let year: number | undefined;
  if (yearRaw !== undefined) {
    const parsedYear = boundedInt(yearRaw, 2000, 1800, 2200);
    if (parsedYear === null) return fail(c, 400, 'VALIDATION_ERROR', 'year must be 1800–2200.');
    year = parsedYear;
  }
  if (page === null) return fail(c, 400, 'VALIDATION_ERROR', 'page must be 1–500.');
  const genreIds = (c.req.query('genres') ?? '').split(',').map((value) => value.trim()).filter((value) => /^\d{1,8}$/.test(value)).slice(0, 10);
  const language = c.req.query('language');
  if (language && !/^[a-z]{2,3}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must be a 2–3 character ISO language code.');
  const query: MovieDiscoverQuery = {
    kind: kindRaw as MovieListKind,
    page,
    ...(year === undefined ? {} : { year }),
    ...(genreIds.length ? { genreIds } : {}),
    ...(language ? { originalLanguage: language } : {}),
    includeAdult: c.req.query('include_adult') === 'true',
  };
  try {
    const result = await movieCatalog(c).discover(query);
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, globalCatalogue: true });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

app.get('/api/v1/movies/search', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 1 || q.length > 120) return fail(c, 400, 'VALIDATION_ERROR', 'q must contain 1–120 characters.');
  const page = boundedInt(c.req.query('page'), 1, 1, 500);
  const yearRaw = c.req.query('year');
  let year: number | undefined;
  if (yearRaw !== undefined) {
    const parsedYear = boundedInt(yearRaw, 2000, 1800, 2200);
    if (parsedYear === null) return fail(c, 400, 'VALIDATION_ERROR', 'year must be 1800–2200.');
    year = parsedYear;
  }
  const language = c.req.query('language');
  if (page === null) return fail(c, 400, 'VALIDATION_ERROR', 'page must be 1–500.');
  if (language && !/^[a-z]{2}-[A-Z]{2}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must use the format en-US.');
  try {
    const result = await movieCatalog(c).search({
      query: q,
      page,
      ...(year === undefined ? {} : { year }),
      ...(language ? { language } : {}),
      includeAdult: c.req.query('include_adult') === 'true',
    });
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, globalCatalogue: true });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

app.get('/api/v1/movies/genres', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const language = c.req.query('language') ?? 'en-US';
  if (!/^[a-z]{2}-[A-Z]{2}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must use the format en-US.');
  try {
    const result = await movieCatalog(c).genres(language);
    return ok(c, { items: result.data }, { provider: 'tmdb', cache: result.cache });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

const MEDIA_TYPES: MediaQueryType[] = ['all', 'movie', 'tv'];
const MEDIA_LIST_KINDS: MediaListKind[] = [
  'trending_day', 'trending_week', 'popular', 'top_rated',
  'upcoming', 'new_shows', 'now_playing', 'airing_today', 'on_the_air',
];

function mediaTypeParam(value: string | undefined): MediaQueryType | null {
  const type = value ?? 'all';
  return MEDIA_TYPES.includes(type as MediaQueryType) ? type as MediaQueryType : null;
}

function mediaProviderFailure(c: AppContext, error: unknown) {
  if (error instanceof ProviderError) {
    if (error.kind === 'not_found') return fail(c, 404, 'MEDIA_NOT_FOUND', 'The requested title was not found.');
    if (error.kind === 'rate_limited') {
      c.header('Retry-After', String(error.retryAfterSeconds ?? 60));
      return fail(c, 429, 'MEDIA_PROVIDER_RATE_LIMITED', 'The media metadata provider is rate limiting requests.');
    }
    if (error.kind === 'invalid_response') return fail(c, 503, 'MEDIA_PROVIDER_INVALID_RESPONSE', 'The media metadata provider returned an unexpected response.');
  }
  logError(c, 'media_provider_failed', error);
  return fail(c, 503, 'MEDIA_UNAVAILABLE', 'Media discovery is temporarily unavailable.');
}

/** Unified catalogue endpoint. type=all merges the same TMDB page from Movies and TV. */
app.get('/api/v1/media/discover', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const type = mediaTypeParam(c.req.query('type'));
  const kindRaw = c.req.query('kind') ?? 'trending_week';
  if (!type) return fail(c, 400, 'VALIDATION_ERROR', 'type must be all, movie, or tv.');
  if (!MEDIA_LIST_KINDS.includes(kindRaw as MediaListKind)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'kind must be trending_day, trending_week, popular, top_rated, upcoming, new_shows, now_playing, airing_today, or on_the_air.');
  }
  const page = boundedInt(c.req.query('page'), 1, 1, 500);
  const yearRaw = c.req.query('year');
  let year: number | undefined;
  if (yearRaw !== undefined) {
    const parsedYear = boundedInt(yearRaw, 2000, 1800, 2200);
    if (parsedYear === null) return fail(c, 400, 'VALIDATION_ERROR', 'year must be 1800–2200.');
    year = parsedYear;
  }
  if (page === null) return fail(c, 400, 'VALIDATION_ERROR', 'page must be 1–500.');
  const genreIds = (c.req.query('genres') ?? '').split(',').map(value => value.trim()).filter(value => /^\d{1,8}$/.test(value)).slice(0, 10);
  const language = c.req.query('language');
  if (language && !/^[a-z]{2,3}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must be a 2–3 character ISO language code.');
  const query: MediaDiscoverQuery = {
    type,
    kind: kindRaw as MediaListKind,
    page,
    ...(year === undefined ? {} : { year }),
    ...(genreIds.length ? { genreIds } : {}),
    ...(language ? { originalLanguage: language } : {}),
    includeAdult: c.req.query('include_adult') === 'true',
  };
  try {
    const result = await mediaCatalog(c).discover(query);
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, globalCatalogue: true, mediaTypes: type });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

app.get('/api/v1/media/search', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const type = mediaTypeParam(c.req.query('type'));
  if (!type) return fail(c, 400, 'VALIDATION_ERROR', 'type must be all, movie, or tv.');
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 1 || q.length > 120) return fail(c, 400, 'VALIDATION_ERROR', 'q must contain 1–120 characters.');
  const page = boundedInt(c.req.query('page'), 1, 1, 500);
  const yearRaw = c.req.query('year');
  let year: number | undefined;
  if (yearRaw !== undefined) {
    const parsedYear = boundedInt(yearRaw, 2000, 1800, 2200);
    if (parsedYear === null) return fail(c, 400, 'VALIDATION_ERROR', 'year must be 1800–2200.');
    year = parsedYear;
  }
  const language = c.req.query('language');
  if (page === null) return fail(c, 400, 'VALIDATION_ERROR', 'page must be 1–500.');
  if (language && !/^[a-z]{2}-[A-Z]{2}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must use the format en-US.');
  try {
    const result = await mediaCatalog(c).search({
      type,
      query: q,
      page,
      ...(year === undefined ? {} : { year }),
      ...(language ? { language } : {}),
      includeAdult: c.req.query('include_adult') === 'true',
    });
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, globalCatalogue: true, mediaTypes: type });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

app.get('/api/v1/media/genres', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const rawType = c.req.query('type') ?? 'movie';
  if (rawType !== 'movie' && rawType !== 'tv') return fail(c, 400, 'VALIDATION_ERROR', 'type must be movie or tv.');
  const mediaType = rawType as MediaType;
  const language = c.req.query('language') ?? 'en-US';
  if (!/^[a-z]{2}-[A-Z]{2}$/.test(language)) return fail(c, 400, 'VALIDATION_ERROR', 'language must use the format en-US.');
  try {
    const result = await mediaCatalog(c).genres(mediaType, language);
    return ok(c, { items: result.data }, { provider: 'tmdb', cache: result.cache, mediaType });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

app.get('/api/v1/media/tv/:externalId/season/:seasonNumber', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const externalId = c.req.param('externalId');
  const seasonNumber = boundedInt(c.req.param('seasonNumber'), 0, 0, 999);
  if (!/^\d{1,12}$/.test(externalId) || seasonNumber === null) {
    return fail(c, 400, 'VALIDATION_ERROR', 'A valid TV show ID and season number are required.');
  }
  try {
    const result = await mediaCatalog(c).seasonByNumber(externalId, seasonNumber ?? 0);
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, mediaType: 'tv' });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

app.get('/api/v1/media/tv/:externalId/season/:seasonNumber/episode/:episodeNumber', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const externalId = c.req.param('externalId');
  const seasonNumber = boundedInt(c.req.param('seasonNumber'), 0, 0, 999);
  const episodeNumber = boundedInt(c.req.param('episodeNumber'), 0, 0, 9999);
  if (!/^\d{1,12}$/.test(externalId) || seasonNumber === null || episodeNumber === null) {
    return fail(c, 400, 'VALIDATION_ERROR', 'A valid TV show, season and episode identifier are required.');
  }
  try {
    const result = await mediaCatalog(c).episodeByNumber(externalId, seasonNumber, episodeNumber);
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, mediaType: 'tv' });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

app.get('/api/v1/media/:mediaType/:externalId', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const rawType = c.req.param('mediaType');
  if (rawType !== 'movie' && rawType !== 'tv') return fail(c, 400, 'VALIDATION_ERROR', 'mediaType must be movie or tv.');
  try {
    const result = await mediaCatalog(c).byId(rawType as MediaType, c.req.param('externalId'));
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache, mediaType: rawType });
  } catch (error) {
    return mediaProviderFailure(c, error);
  }
});

/** Search only the movies already ingested into D1; this route never contacts a metadata provider. */
app.get('/api/v1/movies/catalogue/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 1 || q.length > 100) return fail(c, 400, 'VALIDATION_ERROR', 'q must contain 1–100 characters.');
  const page = boundedInt(c.req.query('page'), 1, 1, 500);
  const limit = boundedInt(c.req.query('limit'), 20, 1, 50);
  if (page === null || limit === null) return fail(c, 400, 'VALIDATION_ERROR', 'page must be 1–500 and limit must be 1–50.');
  try {
    const result = await searchStoredMovies(c.env.DB, q, page, limit);
    return ok(c, result, { source: 'd1', globalCatalogue: true });
  } catch (error) {
    logError(c, 'movies_catalogue_search_failed', error);
    return fail(c, 503, 'MOVIES_UNAVAILABLE', 'The stored movie catalogue is temporarily unavailable.');
  }
});

/** Bounded, admin-only, one-page-at-a-time ingestion. No provider-wide scraping job is exposed. */
app.post('/api/v1/movies/ingest', async (c) => {
  if (c.env.MOVIES_INGESTION_ENABLED !== 'true' || !moviesProviderEnabled(c)) {
    return fail(c, 503, 'MOVIES_INGESTION_DISABLED', 'Movie ingestion is disabled until the metadata provider terms and persistence rules are approved.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
  if (user.role !== 'admin') return fail(c, 403, 'ADMIN_REQUIRED', 'Administrator access is required.');
  const body: unknown = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(c, 400, 'VALIDATION_ERROR', 'A JSON request body is required.');
  const record = body as Record<string, unknown>;
  const kind = record.kind === undefined ? 'popular' : record.kind;
  if (typeof kind !== 'string' || !MOVIE_LIST_KINDS.includes(kind as MovieListKind)) return fail(c, 400, 'VALIDATION_ERROR', 'Invalid movie list kind.');
  const pageRaw = record.page === undefined ? '1' : String(record.page);
  const page = boundedInt(pageRaw, 1, 1, 10);
  if (page === null) return fail(c, 400, 'VALIDATION_ERROR', 'Ingestion page must be 1–10 per request.');
  const year = typeof record.year === 'number' && Number.isInteger(record.year) && record.year >= 1800 && record.year <= 2200 ? record.year : undefined;
  const genreIds = Array.isArray(record.genreIds) ? record.genreIds.filter((v): v is string => typeof v === 'string' && /^\d{1,8}$/.test(v)).slice(0, 10) : [];
  const language = typeof record.originalLanguage === 'string' && /^[a-z]{2,3}$/.test(record.originalLanguage) ? record.originalLanguage : undefined;
  try {
    const result = await movieCatalog(c).discover({
      kind: kind as MovieListKind,
      page,
      ...(year === undefined ? {} : { year }),
      ...(genreIds.length ? { genreIds } : {}),
      ...(language ? { originalLanguage: language } : {}),
      includeAdult: record.includeAdult === true,
    });
    const fetchedAt = new Date().toISOString();
    let stored = 0;
    for (const movie of result.data.items) {
      await persistMovieSummary(c.env.DB, movie, fetchedAt);
      stored += 1;
    }
    return ok(c, { stored, page, kind, provider: 'tmdb' }, { cache: result.cache, boundedIngestion: true });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

app.post('/api/v1/movies/ingest/:externalId', async (c) => {
  if (c.env.MOVIES_INGESTION_ENABLED !== 'true' || !moviesProviderEnabled(c)) {
    return fail(c, 503, 'MOVIES_INGESTION_DISABLED', 'Movie ingestion is disabled until the metadata provider terms and persistence rules are approved.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
  if (user.role !== 'admin') return fail(c, 403, 'ADMIN_REQUIRED', 'Administrator access is required.');
  const externalId = c.req.param('externalId');
  try {
    const result = await movieCatalog(c).byId(externalId);
    const movieId = await persistMovieDetail(c.env.DB, result.data, new Date().toISOString());
    return ok(c, { id: movieId, slug: movieIdentity(result.data.providerId, result.data.externalId).slug, provider: 'tmdb' }, { cache: result.cache });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

app.get('/api/v1/movies/:externalId', async (c) => {
  if (!moviesProviderEnabled(c)) return fail(c, 503, 'MOVIES_DISABLED', 'Movies metadata is not enabled or its provider terms have not been approved.');
  const externalId = c.req.param('externalId');
  try {
    const result = await movieCatalog(c).byId(externalId);
    return ok(c, result.data, { provider: 'tmdb', cache: result.cache });
  } catch (error) {
    return movieProviderFailure(c, error);
  }
});

app.get('/api/health', (c) => ok(c, { status: 'ok', service: 'kairo-api', environment: c.env.APP_ENV ?? 'unknown' }));

app.get('/api/ready', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    // The main Kairo Worker depends on account and Movies tables, not the Anime schema.
    const result = await c.env.DB.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table'
       AND name IN ('user_profiles', 'sessions', 'movies', 'user_movie_library_refs', 'user_movie_watch_progress', 'user_tv_episode_watch_progress', 'user_tv_show_library_refs')`
    ).all<{ name: string }>();
    const found = new Set((result.results ?? []).map((row) => row.name));
    const required = ['user_profiles', 'sessions', 'movies', 'user_movie_library_refs', 'user_movie_watch_progress', 'user_tv_episode_watch_progress', 'user_tv_show_library_refs'];
    if (required.some((name) => !found.has(name))) {
      logError(c, 'readiness_schema_missing', new Error('required Kairo tables not found'));
      return fail(c, 503, 'DATABASE_SCHEMA_NOT_READY', 'The database is reachable but its Kairo schema is incomplete. Apply migrations.');
    }
    return ok(c, { status: 'ready', database: 'ok', schema: 'ok', cache: c.env.METADATA_CACHE ? 'kv' : 'none' });
  } catch (error) {
    logError(c, 'readiness_failed', error);
    return fail(c, 503, 'DATABASE_UNAVAILABLE', 'The service is not ready.');
  }
});

app.get('/api/v1/me', async (c) => {
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to access your profile.');
  return ok(c, { user });
});

app.get('/api/v1/me/movies/library', async (c) => {
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to access your Movies library.');
  try {
    const result = await c.env.DB.prepare(`
      SELECT provider_id AS providerId, external_id AS externalId, status,
             is_favorite AS isFavorite, rating, added_at AS addedAt, updated_at AS updatedAt
      FROM user_movie_library_refs WHERE user_id = ?
      ORDER BY updated_at DESC LIMIT 200
    `).bind(user.id).all();
    return ok(c, { items: result.results ?? [] }, { count: result.results?.length ?? 0 });
  } catch (error) {
    logError(c, 'movie_library_read_failed', error);
    return fail(c, 503, 'MOVIE_LIBRARY_UNAVAILABLE', 'Your Movies library is temporarily unavailable.');
  }
});

app.post('/api/v1/me/movies/library', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync your Movies library.');
  let body: unknown;
  try { body = await c.req.json(); } catch { return fail(c, 400, 'VALIDATION_ERROR', 'Provide valid JSON.'); }
  if (!body || typeof body !== 'object') return fail(c, 400, 'VALIDATION_ERROR', 'Provide a movie library entry.');
  const value = body as Record<string, unknown>;
  const providerId = typeof value.providerId === 'string' ? value.providerId.trim().toLowerCase() : '';
  const externalId = typeof value.externalId === 'string' ? value.externalId.trim() : '';
  const status = value.status === null || value.status === 'watchlist' || value.status === 'watched' ? value.status : undefined;
  const isFavorite = value.isFavorite;
  const rating = value.rating === null || value.rating === undefined ? null : Number(value.rating);
  if (providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId) ||
      status === undefined || typeof isFavorite !== 'boolean' ||
      (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10))) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The movie library entry is invalid.');
  }
  const now = Date.now();
  try {
    if (status === null && !isFavorite && rating === null) {
      await c.env.DB.prepare(
        'DELETE FROM user_movie_library_refs WHERE user_id = ? AND provider_id = ? AND external_id = ?'
      ).bind(user.id, providerId, externalId).run();
      return ok(c, { removed: true, providerId, externalId });
    }
    await c.env.DB.prepare(`
      INSERT INTO user_movie_library_refs
        (user_id, provider_id, external_id, status, is_favorite, rating, added_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, provider_id, external_id) DO UPDATE SET
        status=excluded.status, is_favorite=excluded.is_favorite,
        rating=excluded.rating, updated_at=excluded.updated_at
    `).bind(user.id, providerId, externalId, status, isFavorite ? 1 : 0, rating, now, now).run();
    return ok(c, { saved: true, providerId, externalId, status, isFavorite, rating, updatedAt: now });
  } catch (error) {
    logError(c, 'movie_library_write_failed', error);
    return fail(c, 503, 'MOVIE_LIBRARY_UNAVAILABLE', 'Could not save this movie to your account.');
  }
});

app.delete('/api/v1/me/movies/library/:providerId/:externalId', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to manage your Movies library.');
  const providerId = c.req.param('providerId').trim().toLowerCase();
  const externalId = c.req.param('externalId').trim();
  if (providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The movie identifier is invalid.');
  }
  try {
    await c.env.DB.prepare(
      'DELETE FROM user_movie_library_refs WHERE user_id = ? AND provider_id = ? AND external_id = ?'
    ).bind(user.id, providerId, externalId).run();
    return ok(c, { removed: true });
  } catch (error) {
    logError(c, 'movie_library_delete_failed', error);
    return fail(c, 503, 'MOVIE_LIBRARY_UNAVAILABLE', 'Could not remove this movie from your account.');
  }
});

app.get('/api/v1/me/tv/library', async (c) => {
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to access your TV list.');
  try {
    const result = await c.env.DB.prepare(`
      SELECT provider_id AS providerId, show_external_id AS externalId, status,
             is_favorite AS isFavorite, added_at AS addedAt, updated_at AS updatedAt
      FROM user_tv_show_library_refs WHERE user_id = ? AND provider_id = ?
      ORDER BY updated_at DESC LIMIT 200
    `).bind(user.id, 'tmdb').all();
    return ok(c, { items: result.results ?? [] }, { count: result.results?.length ?? 0 });
  } catch (error) {
    logError(c, 'tv_show_library_read_failed', error);
    return fail(c, 503, 'TV_LIBRARY_UNAVAILABLE', 'Your TV list is temporarily unavailable.');
  }
});

app.post('/api/v1/me/tv/library', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync your TV list.');
  const body: unknown = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'Provide a TV show library entry.');
  }
  const value = body as Record<string, unknown>;
  const providerId = typeof value.providerId === 'string' ? value.providerId.trim().toLowerCase() : '';
  const externalId = typeof value.externalId === 'string' ? value.externalId.trim() : '';
  const status = value.status === null || value.status === 'watchlist' || value.status === 'watched' ? value.status : undefined;
  const isFavorite = value.isFavorite;
  if (providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId) ||
      status === undefined || typeof isFavorite !== 'boolean') {
    return fail(c, 400, 'VALIDATION_ERROR', 'The TV show library entry is invalid.');
  }
  const now = Date.now();
  try {
    if (status === null && !isFavorite) {
      await c.env.DB.prepare(
        'DELETE FROM user_tv_show_library_refs WHERE user_id = ? AND provider_id = ? AND show_external_id = ?'
      ).bind(user.id, providerId, externalId).run();
      return ok(c, { removed: true, providerId, externalId });
    }
    await c.env.DB.prepare(`
      INSERT INTO user_tv_show_library_refs
        (user_id, provider_id, show_external_id, status, is_favorite, added_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, provider_id, show_external_id) DO UPDATE SET
        status=excluded.status, is_favorite=excluded.is_favorite, updated_at=excluded.updated_at
    `).bind(user.id, providerId, externalId, status, isFavorite ? 1 : 0, now, now).run();
    return ok(c, { saved: true, providerId, externalId, status, isFavorite, updatedAt: now });
  } catch (error) {
    logError(c, 'tv_show_library_write_failed', error);
    return fail(c, 503, 'TV_LIBRARY_UNAVAILABLE', 'Could not save this TV show to your account.');
  }
});

app.delete('/api/v1/me/tv/library/:providerId/:externalId', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to manage your TV list.');
  const providerId = c.req.param('providerId').trim().toLowerCase();
  const externalId = c.req.param('externalId').trim();
  if (providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The TV show identifier is invalid.');
  }
  try {
    await c.env.DB.prepare(
      'DELETE FROM user_tv_show_library_refs WHERE user_id = ? AND provider_id = ? AND show_external_id = ?'
    ).bind(user.id, providerId, externalId).run();
    return ok(c, { removed: true, providerId, externalId });
  } catch (error) {
    logError(c, 'tv_show_library_delete_failed', error);
    return fail(c, 503, 'TV_LIBRARY_UNAVAILABLE', 'Could not remove this TV show from your account.');
  }
});

app.get('/api/v1/me/movies/progress', async (c) => {
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to access your Movies progress.');
  const providerId = c.req.query('providerId');
  const externalId = c.req.query('externalId');
  if ((providerId && providerId !== 'tmdb') || (externalId && !/^\d{1,12}$/.test(externalId)) || Boolean(providerId) !== Boolean(externalId)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'Provide both a valid providerId and externalId, or neither.');
  }
  try {
    const query = externalId
      ? c.env.DB.prepare(`
          SELECT provider_id AS providerId, external_id AS externalId,
                 progress_seconds AS currentTime, duration_seconds AS duration,
                 completed, updated_at AS updatedAt
          FROM user_movie_watch_progress
          WHERE user_id = ? AND provider_id = ? AND external_id = ?
          LIMIT 1
        `).bind(user.id, 'tmdb', externalId)
      : c.env.DB.prepare(`
          SELECT provider_id AS providerId, external_id AS externalId,
                 progress_seconds AS currentTime, duration_seconds AS duration,
                 completed, updated_at AS updatedAt
          FROM user_movie_watch_progress
          WHERE user_id = ?
          ORDER BY updated_at DESC
          LIMIT 100
        `).bind(user.id);
    if (externalId) {
      const item = await query.first();
      return ok(c, { items: item ? [item] : [] }, { count: item ? 1 : 0 });
    }
    const result = await query.all();
    return ok(c, { items: result.results ?? [] }, { count: result.results?.length ?? 0 });
  } catch (error) {
    logError(c, 'movie_progress_read_failed', error);
    return fail(c, 503, 'MOVIE_PROGRESS_UNAVAILABLE', 'Movie playback progress is temporarily unavailable.');
  }
});

app.post('/api/v1/me/movies/progress', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync movie playback progress.');
  const body: unknown = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(c, 400, 'VALIDATION_ERROR', 'Provide movie playback progress.');
  const value = body as Record<string, unknown>;
  const providerId = typeof value.providerId === 'string' ? value.providerId.trim().toLowerCase() : '';
  const externalId = typeof value.externalId === 'string' ? value.externalId.trim() : '';
  const currentTime = Number(value.currentTime);
  const duration = Number(value.duration);
  const completed = value.completed === true;
  const hiddenFromContinue = value.hiddenFromContinue === true;
  const updatedAt = value.updatedAt === undefined ? Date.now() : Number(value.updatedAt);
  if (
    providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId) ||
    !Number.isFinite(currentTime) || currentTime < 0 ||
    !Number.isFinite(duration) || duration <= 0 || duration > 108000 ||
    currentTime > duration + 30 ||
    (value.completed !== undefined && typeof value.completed !== 'boolean') ||
    (value.hiddenFromContinue !== undefined && typeof value.hiddenFromContinue !== 'boolean') ||
    !Number.isSafeInteger(updatedAt) || updatedAt <= 0 || updatedAt > Date.now() + 30000
  ) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The movie playback progress is invalid.');
  }
  const position = completed ? duration : Math.min(currentTime, duration);
  try {
    await c.env.DB.prepare(`
      INSERT INTO user_movie_watch_progress
        (user_id, provider_id, external_id, progress_seconds, duration_seconds, completed, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, provider_id, external_id) DO UPDATE SET
        progress_seconds=excluded.progress_seconds,
        duration_seconds=excluded.duration_seconds,
        completed=excluded.completed,
        updated_at=excluded.updated_at
      WHERE excluded.updated_at >= user_movie_watch_progress.updated_at
    `).bind(user.id, providerId, externalId, position, duration, completed ? 1 : 0, updatedAt).run();
    return ok(c, { saved: true, providerId, externalId, currentTime: position, duration, completed, updatedAt });
  } catch (error) {
    logError(c, 'movie_progress_write_failed', error);
    return fail(c, 503, 'MOVIE_PROGRESS_UNAVAILABLE', 'Could not save movie playback progress.');
  }
});

app.delete('/api/v1/me/movies/progress/:providerId/:externalId', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to manage movie playback progress.');
  const providerId = c.req.param('providerId').trim().toLowerCase();
  const externalId = c.req.param('externalId').trim();
  if (providerId !== 'tmdb' || !/^\d{1,12}$/.test(externalId)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The movie identifier is invalid.');
  }
  try {
    await c.env.DB.prepare(
      'DELETE FROM user_movie_watch_progress WHERE user_id = ? AND provider_id = ? AND external_id = ?'
    ).bind(user.id, providerId, externalId).run();
    return ok(c, { removed: true, providerId, externalId });
  } catch (error) {
    logError(c, 'movie_progress_delete_failed', error);
    return fail(c, 503, 'MOVIE_PROGRESS_UNAVAILABLE', 'Could not remove movie playback progress.');
  }
});


function safeTmdbImageUrl(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 512) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'image.tmdb.org' ||
        !url.pathname.startsWith('/t/p/') || url.pathname.includes('..')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

app.get('/api/v1/me/tv/progress', async (c) => {
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to access your TV playback progress.');

  const showId = c.req.query('showId');
  const seasonRaw = c.req.query('seasonNumber');
  const episodeRaw = c.req.query('episodeNumber');
  const hasFilter = Boolean(showId || seasonRaw !== undefined || episodeRaw !== undefined);
  let seasonNumber: number | null = null;
  let episodeNumber: number | null = null;
  if (hasFilter) {
    seasonNumber = boundedInt(seasonRaw, -1, 0, 999);
    episodeNumber = boundedInt(episodeRaw, -1, 0, 9999);
    if (!showId || !/^\d{1,12}$/.test(showId) || seasonNumber === null || seasonNumber < 0 || episodeNumber === null || episodeNumber < 0) {
      return fail(c, 400, 'VALIDATION_ERROR', 'Provide a valid showId, seasonNumber and episodeNumber together.');
    }
  }

  const columns = `SELECT provider_id AS providerId, show_external_id AS showId,
    season_number AS seasonNumber, episode_number AS episodeNumber,
    hidden_from_continue AS hiddenFromContinue,
    show_title AS showTitle, season_name AS seasonName,
    episode_title AS episodeTitle, poster_url AS posterUrl, still_url AS stillUrl,
    progress_seconds AS currentTime, duration_seconds AS duration,
    completed, updated_at AS updatedAt
    FROM user_tv_episode_watch_progress`;
  try {
    const query = hasFilter
      ? c.env.DB.prepare(columns + `
          WHERE user_id = ? AND provider_id = ? AND show_external_id = ?
            AND season_number = ? AND episode_number = ? LIMIT 1
        `).bind(user.id, 'tmdb', showId, seasonNumber, episodeNumber)
      : c.env.DB.prepare(columns + `
          WHERE user_id = ? AND provider_id = ? AND hidden_from_continue = 0
          ORDER BY updated_at DESC LIMIT 100
        `).bind(user.id, 'tmdb');
    if (hasFilter) {
      const item = await query.first();
      return ok(c, { items: item ? [item] : [] }, { count: item ? 1 : 0 });
    }
    const result = await query.all();
    return ok(c, { items: result.results ?? [] }, { count: result.results?.length ?? 0 });
  } catch (error) {
    logError(c, 'tv_episode_progress_read_failed', error);
    return fail(c, 503, 'TV_PROGRESS_UNAVAILABLE', 'TV playback progress is temporarily unavailable.');
  }
});

app.post('/api/v1/me/tv/progress', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync TV playback progress.');

  const body: unknown = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(c, 400, 'VALIDATION_ERROR', 'Provide TV episode playback progress.');
  }
  const value = body as Record<string, unknown>;
  const providerId = typeof value.providerId === 'string' ? value.providerId.trim().toLowerCase() : 'tmdb';
  const showId = typeof value.showId === 'string' ? value.showId.trim() : '';
  const seasonNumber = Number(value.seasonNumber);
  const episodeNumber = Number(value.episodeNumber);
  const showTitle = typeof value.showTitle === 'string' ? value.showTitle.trim() : '';
  const seasonName = value.seasonName === null || value.seasonName === undefined
    ? null
    : typeof value.seasonName === 'string' ? value.seasonName.trim() : undefined;
  const episodeTitle = typeof value.episodeTitle === 'string' ? value.episodeTitle.trim() : '';
  const posterUrl = safeTmdbImageUrl(value.posterUrl);
  const stillUrl = safeTmdbImageUrl(value.stillUrl);
  const currentTime = Number(value.currentTime);
  const duration = Number(value.duration);
  const completed = value.completed === true;
  const hiddenFromContinue = value.hiddenFromContinue === true;
  const updatedAt = value.updatedAt === undefined ? Date.now() : Number(value.updatedAt);
  if (
    providerId !== 'tmdb' || !/^\d{1,12}$/.test(showId) ||
    !Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
    !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999 ||
    !showTitle || showTitle.length > 200 ||
    seasonName === undefined || (seasonName !== null && seasonName.length > 200) ||
    !episodeTitle || episodeTitle.length > 200 ||
    (value.posterUrl !== null && value.posterUrl !== undefined && value.posterUrl !== '' && posterUrl === null) ||
    (value.stillUrl !== null && value.stillUrl !== undefined && value.stillUrl !== '' && stillUrl === null) ||
    !Number.isFinite(currentTime) || currentTime < 0 ||
    !Number.isFinite(duration) || duration <= 0 || duration > 108000 ||
    currentTime > duration + 30 ||
    (value.completed !== undefined && typeof value.completed !== 'boolean') ||
    (value.hiddenFromContinue !== undefined && typeof value.hiddenFromContinue !== 'boolean') ||
    !Number.isSafeInteger(updatedAt) || updatedAt <= 0 || updatedAt > Date.now() + 30000
  ) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The TV episode playback progress is invalid.');
  }

  const position = completed ? duration : Math.min(currentTime, duration);
  try {
    await c.env.DB.prepare(`
      INSERT INTO user_tv_episode_watch_progress
        (user_id, provider_id, show_external_id, season_number, episode_number,
         show_title, season_name, episode_title, poster_url, still_url, hidden_from_continue,
         progress_seconds, duration_seconds, completed, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, provider_id, show_external_id, season_number, episode_number) DO UPDATE SET
        show_title=excluded.show_title,
        season_name=excluded.season_name,
        episode_title=excluded.episode_title,
        poster_url=excluded.poster_url,
        still_url=excluded.still_url,
        hidden_from_continue=excluded.hidden_from_continue,
        progress_seconds=excluded.progress_seconds,
        duration_seconds=excluded.duration_seconds,
        completed=excluded.completed,
        updated_at=excluded.updated_at
      WHERE excluded.updated_at >= user_tv_episode_watch_progress.updated_at
    `).bind(
      user.id, providerId, showId, seasonNumber, episodeNumber,
      showTitle, seasonName, episodeTitle, posterUrl, stillUrl, hiddenFromContinue ? 1 : 0,
      position, duration, completed ? 1 : 0, updatedAt,
    ).run();
    return ok(c, {
      saved: true, providerId, showId, seasonNumber, episodeNumber,
      currentTime: position, duration, completed, updatedAt,
    });
  } catch (error) {
    logError(c, 'tv_episode_progress_write_failed', error);
    return fail(c, 503, 'TV_PROGRESS_UNAVAILABLE', 'Could not save TV episode playback progress.');
  }
});


app.post('/api/v1/me/tv/progress/:showId/:seasonNumber/:episodeNumber/dismiss', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to update TV Continue Watching.');
  const showId = c.req.param('showId').trim();
  const seasonNumber = boundedInt(c.req.param('seasonNumber'), -1, 0, 999);
  const episodeNumber = boundedInt(c.req.param('episodeNumber'), -1, 0, 9999);
  if (!/^\d{1,12}$/.test(showId) || seasonNumber === null || seasonNumber < 0 ||
      episodeNumber === null || episodeNumber < 0) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The TV episode identifier is invalid.');
  }
  try {
    await c.env.DB.prepare(`
      UPDATE user_tv_episode_watch_progress
      SET hidden_from_continue = 1
      WHERE user_id = ? AND provider_id = ? AND show_external_id = ?
        AND season_number = ? AND episode_number = ?
    `).bind(user.id, 'tmdb', showId, seasonNumber, episodeNumber).run();
    return ok(c, { hidden: true, showId, seasonNumber, episodeNumber });
  } catch (error) {
    logError(c, 'tv_episode_progress_dismiss_failed', error);
    return fail(c, 503, 'TV_PROGRESS_UNAVAILABLE', 'Could not hide this episode from Continue Watching.');
  }
});

app.delete('/api/v1/me/tv/progress/:showId/:seasonNumber/:episodeNumber', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
  if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to manage TV playback progress.');
  const showId = c.req.param('showId').trim();
  const seasonNumber = boundedInt(c.req.param('seasonNumber'), -1, 0, 999);
  const episodeNumber = boundedInt(c.req.param('episodeNumber'), -1, 0, 9999);
  if (!/^\d{1,12}$/.test(showId) || seasonNumber === null || episodeNumber === null) {
    return fail(c, 400, 'VALIDATION_ERROR', 'The TV episode identifier is invalid.');
  }
  try {
    await c.env.DB.prepare(`
      DELETE FROM user_tv_episode_watch_progress
      WHERE user_id = ? AND provider_id = ? AND show_external_id = ?
        AND season_number = ? AND episode_number = ?
    `).bind(user.id, 'tmdb', showId, seasonNumber, episodeNumber).run();
    return ok(c, { removed: true, showId, seasonNumber, episodeNumber });
  } catch (error) {
    logError(c, 'tv_episode_progress_delete_failed', error);
    return fail(c, 503, 'TV_PROGRESS_UNAVAILABLE', 'Could not remove TV episode playback progress.');
  }
});

app.post('/api/v1/auth/logout', async (c) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  try {
    await revokeSession(c.env.DB, c.req.header('Cookie') ?? null);
    c.header('Set-Cookie', clearSessionCookie(new URL(c.req.url).protocol === 'https:'));
    return ok(c, { signedOut: true });
  } catch (error) {
    logError(c, 'auth_logout_failed', error);
    return fail(c, 503, 'AUTH_UNAVAILABLE', 'Could not sign out. Please try again.');
  }
});

app.notFound((c) => fail(c, 404, 'RESOURCE_NOT_FOUND', 'The requested API route was not found.'));
app.onError((error, c) => {
  console.error(JSON.stringify({ event: 'unhandled_worker_error', requestId: c.get('requestId'), message: error.message }));
  return fail(c, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
});

function logError(c: AppContext, event: string, error: unknown) {
  console.error(JSON.stringify({ event, requestId: c.get('requestId'), message: error instanceof Error ? error.message : 'unknown' }));
}


export default app;
