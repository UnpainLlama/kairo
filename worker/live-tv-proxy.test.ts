import { describe, expect, it } from "vitest";
import app from "./index";

const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

async function request(url: string, env: Record<string, unknown>) {
  return app.fetch(new Request(url), env as never, executionContext);
}

describe("Kairo Live TV Service Binding proxy", () => {
  it("forwards /api/live-tv requests without changing the API path", async () => {
    const service = {
      fetch: async (incoming: Request) => new Response(new URL(incoming.url).pathname),
    };
    const response = await request("https://kairo.test/api/live-tv/health", { LIVE_TV_SERVICE: service });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("/api/live-tv/health");
  });

  it("redirects the legacy /live-tv entry point to the public /tv interface", async () => {
    const response = await request("https://kairo.test/live-tv", { LIVE_TV_SERVICE: { fetch: async () => new Response("unexpected") } });
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://kairo.test/tv");
  });

  it("redirects nested legacy Live TV UI paths to /tv", async () => {
    const response = await request("https://kairo.test/live-tv/channels", {});
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://kairo.test/tv");
  });

  it("returns a clear unavailable response when the binding is missing", async () => {
    const response = await request("https://kairo.test/api/live-tv/health", {});
    expect(response.status).toBe(503);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("LIVE_TV_UNAVAILABLE");
  });
});
