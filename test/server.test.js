"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const { createServer } = require("../src/server");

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

test("GET /api/summary filters rows and metrics by service", async () => {
  const server = createServer();
  await listen(server);

  try {
    const port = server.address().port;
    const response = await getJson(port, "/api/summary?service=search");

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.filters.service, "search");
    assert.ok(response.body.rows.length > 0);
    assert.ok(response.body.rows.every((row) => row.service === "search"));
    assert.deepEqual(response.body.metrics.map((metric) => metric.service), ["search"]);
    assert.ok(Array.isArray(response.body.fixes));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
