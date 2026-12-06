"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { clean } = require("../src/clean");

function row(overrides = {}) {
  return {
    date: "2026-10-12",
    service: "payments-api",
    region: "ap-south-1",
    requests: 92895,
    errors: 280,
    p95_ms: 167,
    cost_usd: 92.04,
    ...overrides
  };
}

test("clean applies approved fixes without mutating raw rows", () => {
  const duplicate = row();
  const rawRows = [
    row({ date: "2026-10-20", service: "unknown-api" }),
    row({
      date: "2026-10-19",
      service: "Payments-API",
      requests: 588035,
      errors: 737,
      p95_ms: 46,
      cost_usd: 147.03
    }),
    row({ date: "2026-10-09", service: "search", cost_usd: -130.28, p95_ms: null }),
    duplicate,
    { ...duplicate }
  ];
  const original = structuredClone(rawRows);

  const { rows, fixes } = clean(rawRows);

  assert.deepEqual(rawRows, original);
  assert.deepEqual(rows.map((item) => item.date), [
    "2026-10-09",
    "2026-10-12",
    "2026-10-19"
  ]);
  assert.equal(rows.find((item) => item.date === "2026-10-19").service, "web-gateway");
  assert.equal(rows.find((item) => item.date === "2026-10-09").cost_usd, null);
  assert.equal(rows.find((item) => item.date === "2026-10-09").p95_ms, null);
  assert.deepEqual(fixes.map((fix) => fix.type).sort(), [
    "exact duplicate",
    "negative cost excluded",
    "service relabel",
    "unrecognised service"
  ]);
});

test("clean rejects a non-identical collision on the unique key", () => {
  assert.throws(
    () => clean([row(), row({ errors: 281 })]),
    /Conflicting rows for unique key 2026-10-12\/payments-api\/ap-south-1/
  );
});
