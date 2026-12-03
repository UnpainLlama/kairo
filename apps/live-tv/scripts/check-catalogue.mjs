import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const baseUrl = (process.env.LIVE_TV_WORKER_URL || "https://live-tv.unpainllama.workers.dev").replace(/\/$/, "");
const token = process.env.LIVE_TV_DIAGNOSTICS_TOKEN;
if (!token) {
  throw new Error("LIVE_TV_DIAGNOSTICS_TOKEN is required to run the full catalogue check.");
}

const results = [];
let cursor = 0;
let totalEnabled = null;
while (true) {
  const url = new URL("/api/live-tv/check", baseUrl);
  url.searchParams.set("cursor", String(cursor));
  url.searchParams.set("limit", "12");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success !== true) {
    throw new Error(`Live TV diagnostic page ${cursor} failed (HTTP ${response.status}): ${JSON.stringify(body?.error ?? body)}`);
  }
  totalEnabled = body.data.totalEnabled;
  results.push(...body.data.items);
  console.log(`Checked ${results.length}/${totalEnabled} enabled entries`);
  if (body.data.nextCursor === null) break;
  cursor = body.data.nextCursor;
}

const summary = results.reduce((acc, item) => {
  acc[item.status] = (acc[item.status] || 0) + 1;
  return acc;
}, {});
const report = {
  checkedAt: new Date().toISOString(),
  worker: baseUrl,
  totalEnabled,
  checked: results.length,
  summary,
  results,
};

const outputDir = resolve(process.cwd(), "reports");
await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, "live-tv-check.json"), JSON.stringify(report, null, 2));
const columns = ["region", "regionCode", "name", "id", "status", "adapter", "httpStatus", "manifestType", "contentType", "streamHost", "error"];
const escape = (value) => {
  const raw = value == null ? "" : String(value);
  return /[",\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
};
const csv = [columns.join(","), ...results.map((item) => columns.map((column) => escape(item[column])).join(","))].join("\n");
await writeFile(resolve(outputDir, "live-tv-check.csv"), csv + "\n");
console.log(JSON.stringify({ totalEnabled, checked: results.length, summary, jsonReport: "reports/live-tv-check.json", csvReport: "reports/live-tv-check.csv" }, null, 2));
