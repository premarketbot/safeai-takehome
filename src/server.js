"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { clean, KNOWN_SERVICES } = require("./clean");
const { buildComparison, buildServiceMetrics, summarise } = require("./metrics");

const DATA_PATH = path.join(__dirname, "..", "data", "service-usage.json");
const INDEX_PATH = path.join(__dirname, "..", "public", "index.html");

function loadData(dataPath = DATA_PATH) {
  const rawRows = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  return clean(rawRows);
}

function filteredRows(rows, searchParams) {
  const service = searchParams.get("service") || "";
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";

  return rows.filter((row) => (
    (!service || row.service === service)
    && (!from || row.date >= from)
    && (!to || row.date <= to)
  ));
}

function comparisonRows(rows, searchParams) {
  const service = searchParams.get("service") || "";
  const to = searchParams.get("to") || "";

  return rows.filter((row) => (
    (!service || row.service === service)
    && (!to || row.date <= to)
  ));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function createServer(data = loadData()) {
  return http.createServer((request, response) => {
    if (request.method !== "GET") {
      response.writeHead(405, { allow: "GET" });
      response.end("Method not allowed");
      return;
    }

    const url = new URL(request.url, "http://localhost");

    if (url.pathname === "/api/services") {
      sendJson(response, 200, { services: [...KNOWN_SERVICES].sort() });
      return;
    }

    if (url.pathname === "/api/summary") {
      const rows = filteredRows(data.rows, url.searchParams);
      const comparisons = comparisonRows(data.rows, url.searchParams);
      sendJson(response, 200, {
        filters: {
          service: url.searchParams.get("service") || null,
          from: url.searchParams.get("from") || null,
          to: url.searchParams.get("to") || null
        },
        rows,
        totals: summarise(rows),
        fixes: data.fixes,
        overall: buildComparison(comparisons),
        metrics: buildServiceMetrics(comparisons)
      });
      return;
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(fs.readFileSync(INDEX_PATH));
      return;
    }

    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(port, () => {
    console.log(`Service usage dashboard: http://localhost:${port}`);
  });
}

module.exports = { comparisonRows, createServer, filteredRows, loadData };
