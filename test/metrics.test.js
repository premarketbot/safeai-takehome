"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { clean } = require("../src/clean");
const { buildServiceMetrics } = require("../src/metrics");

function dateAt(offset) {
  const date = new Date("2026-01-01T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

test("metrics use the latest input date and flag rises over fifty percent", () => {
  const rows = Array.from({ length: 14 }, (_, index) => ({
    date: dateAt(index),
    service: "search",
    region: "ap-southeast-1",
    requests: 1000,
    errors: index < 7 ? 10 : 20,
    p95_ms: index === 13 ? null : (index < 7 ? 100 : 160),
    cost_usd: index === 13 ? null : 10
  }));

  const [metric] = buildServiceMetrics(rows);

  assert.deepEqual(metric.windows, {
    current: { start: "2026-01-08", end: "2026-01-14" },
    previous: { start: "2026-01-01", end: "2026-01-07" }
  });
  assert.equal(metric.current.errorRate, 0.02);
  assert.equal(metric.current.p95Ms, 160);
  assert.equal(metric.current.p95SampleCount, 6);
  assert.equal(metric.current.costPer1kRequests, 10);
  assert.deepEqual(metric.flagReasons, ["error rate", "p95"]);
  assert.equal(metric.flagged, true);
});

test("search is flagged when metrics use the cleaned real dataset", () => {
  const dataPath = path.join(__dirname, "..", "data", "service-usage.json");
  const rawRows = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const { rows } = clean(rawRows);
  const search = buildServiceMetrics(rows).find((metric) => metric.service === "search");

  assert.equal(search.flagged, true);
  assert.deepEqual(search.flagReasons, ["error rate", "p95"]);
  assert.deepEqual(search.windows, {
    current: { start: "2026-10-24", end: "2026-10-30" },
    previous: { start: "2026-10-17", end: "2026-10-23" }
  });
  assert.deepEqual(search.baselineWindow, {
    start: "2026-10-10",
    end: "2026-10-16"
  });
  assert.ok(Math.abs(search.baseline.errorRate - 0.005892852653543505) < 0.000001);
  assert.equal(search.worseningSince, "2026-10-21");
});

test("worsening since starts after a normal day breaks the run", () => {
  const rows = Array.from({ length: 21 }, (_, index) => ({
    date: dateAt(index),
    service: "search",
    region: "ap-southeast-1",
    requests: 1000,
    errors: index === 14 || index >= 16 ? 20 : 10,
    p95_ms: 100,
    cost_usd: 1
  }));

  const [metric] = buildServiceMetrics(rows);

  assert.deepEqual(metric.baselineWindow, {
    start: "2026-01-01",
    end: "2026-01-07"
  });
  assert.equal(metric.baseline.errorRate, 0.01);
  assert.equal(metric.worseningSince, "2026-01-17");
});
