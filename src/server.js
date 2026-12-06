"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { clean, KNOWN_SERVICES } = require("./clean");
const { buildComparison, buildServiceMetrics, summarise } = require("./metrics");

const DATA_PATH = path.join(__dirname, "..", "data", "service-usage.json");
const INDEX_PATH = path.join(__dirname, "..", "public", "index.html");
const RELABEL_REASON = "Row 2026-10-19 Payments-API matches web-gateway's traffic profile (588k requests, 46 ms p95) and web-gateway has no row that day";

function rowDetails(row) {
  return {
    date: row.date,
    service: row.service,
    region: row.region,
    requests: row.requests,
    errors: row.errors,
    p95_ms: row.p95_ms,
    cost_usd: row.cost_usd
  };
}

function dataNotes(rawRows) {
  return {
    missingP95: rawRows.filter((row) => row.p95_ms === null).map(rowDetails),
    outOfDateOrder: rawRows.flatMap((row, index) => (
      index > 0 && row.date < rawRows[index - 1].date
        ? [{ row: rowDetails(row), follows: rowDetails(rawRows[index - 1]) }]
        : []
    ))
  };
}

function prepareData(rawRows) {
  const cleaned = clean(rawRows);

  return {
    ...cleaned,
    fixes: cleaned.fixes.map((fix) => (
      fix.type === "service relabel" ? { ...fix, reason: RELABEL_REASON } : fix
    )),
    notes: dataNotes(rawRows)
  };
}

const cachedData = prepareData(require("../data/service-usage.json"));

function loadData(dataPath = DATA_PATH) {
  return prepareData(JSON.parse(fs.readFileSync(dataPath, "utf8")));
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

function handler(request, response, data = cachedData) {
  try {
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
        trendRows: comparisons,
        latestDate: data.rows.at(-1)?.date || null,
        totals: summarise(rows),
        fixes: data.fixes,
        notes: data.notes,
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
  } catch (error) {
    sendJson(response, 500, {
      error: error instanceof Error ? error.message : "Internal server error"
    });
  }
}

function createServer(data = cachedData) {
  return http.createServer((request, response) => handler(request, response, data));
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(port, () => {
    console.log(`Service usage dashboard: http://localhost:${port}`);
  });
}

module.exports = { comparisonRows, createServer, dataNotes, filteredRows, handler, loadData };
