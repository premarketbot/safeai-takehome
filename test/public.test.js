"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

test("the dashboard's inline JavaScript parses", () => {
  const indexPath = path.join(__dirname, "..", "public", "index.html");
  const html = fs.readFileSync(indexPath, "utf8");
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

  assert.doesNotThrow(() => new Function(script));
});
