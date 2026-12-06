"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { clean } = require("./clean");
const { buildServiceMetrics } = require("./metrics");

const dataPath = path.join(__dirname, "..", "data", "service-usage.json");
const rawRows = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const { rows, fixes } = clean(rawRows);
const metrics = buildServiceMetrics(rows);

console.log(`Data layer ready: ${rows.length} cleaned rows, ${fixes.length} fixes, ${metrics.length} services.`);
