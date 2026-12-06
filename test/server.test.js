"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");
const { createServer, handler } = require("../src/server");

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
}

function getJson(port, path) {
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => resolve({ statusCode: response.statusCode, body: JSON.parse(body) }));
    }).on("error", reject);
  });
}

test("Vercel entry exports the local handler and rewrites API routes only", () => {
  const configuration = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));

  assert.equal(require("../api/index"), handler);
  assert.equal(require("../src/index"), handler);
  assert.equal(configuration.functions, undefined);
  assert.deepEqual(configuration.rewrites, [{ source: "/api/(.*)", destination: "/api/index" }]);
});

test("services do not require request data and summary errors return JSON", async () => {
  const server = createServer(null);
  await listen(server);

  try {
    const port = server.address().port;
    const services = await getJson(port, "/api/services");
    const summary = await getJson(port, "/api/summary");

    assert.equal(services.statusCode, 200);
    assert.deepEqual(services.body.services, [
      "auth-api", "ledger", "media-resize", "notifications", "payments-api", "reports", "search", "web-gateway"
    ]);
    assert.equal(summary.statusCode, 500);
    assert.equal(typeof summary.body.error, "string");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("GET /api/summary keeps comparisons through to while from limits shown rows", async () => {
  const server = createServer();
  await listen(server);

  try {
    const port = server.address().port;
    const response = await getJson(
      port,
      "/api/summary?service=search&from=2026-10-24&to=2026-10-30"
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.filters.service, "search");
    assert.equal(response.body.rows.length, 7);
    assert.ok(response.body.rows.every((row) => (
      row.service === "search" && row.date >= "2026-10-24" && row.date <= "2026-10-30"
    )));
    assert.equal(response.body.totals.requests, 1564182);
    assert.deepEqual(response.body.metrics.map((metric) => metric.service), ["search"]);
    assert.equal(response.body.metrics[0].flagged, true);
    assert.deepEqual(response.body.metrics[0].flagReasons, ["error rate", "p95"]);
    assert.deepEqual(response.body.metrics[0].windows.previous, {
      start: "2026-10-17",
      end: "2026-10-23"
    });
    assert.deepEqual(response.body.metrics[0].baselineWindow, {
      start: "2026-10-10",
      end: "2026-10-16"
    });
    assert.equal(response.body.metrics[0].worseningSince, "2026-10-21");
    assert.ok(Array.isArray(response.body.fixes));
    assert.equal(
      response.body.fixes.find((fix) => fix.type === "service relabel").reason,
      "Row 2026-10-19 Payments-API matches web-gateway's traffic profile (588k requests, 46 ms p95) and web-gateway has no row that day"
    );
    assert.deepEqual(response.body.notes.missingP95.map((row) => [row.date, row.service]), [
      ["2026-10-05", "media-resize"],
      ["2026-10-15", "auth-api"]
    ]);
    assert.deepEqual(response.body.notes.outOfDateOrder.map((note) => [
      note.row.date,
      note.row.service,
      note.follows.date,
      note.follows.service
    ]), [["2026-10-25", "ledger", "2026-10-26", "payments-api"]]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
