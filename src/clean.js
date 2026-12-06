"use strict";

const KNOWN_SERVICES = new Set([
  "auth-api",
  "payments-api",
  "search",
  "notifications",
  "reports",
  "media-resize",
  "web-gateway",
  "ledger"
]);

function rowKey(row) {
  return `${row.date}\u0000${row.service}\u0000${row.region}`;
}

function rowsMatch(left, right) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();

  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) => (
    key === rightKeys[index] && left[key] === right[key]
  ));
}

function isApprovedRelabel(row) {
  return row.date === "2026-10-19"
    && row.service === "Payments-API"
    && row.region === "ap-south-1";
}

function clean(rawRows) {
  if (!Array.isArray(rawRows)) {
    throw new TypeError("rawRows must be an array");
  }

  const fixes = [];
  const uniqueRows = new Map();

  for (const rawRow of rawRows) {
    let row = { ...rawRow };

    if (isApprovedRelabel(row)) {
      fixes.push({
        type: "service relabel",
        date: row.date,
        service: row.service,
        region: row.region,
        field: "service",
        originalValue: row.service,
        replacementValue: "web-gateway",
        reason: "Approved mapping for the missing web-gateway service-day"
      });
      row = { ...row, service: "web-gateway" };
    } else if (!KNOWN_SERVICES.has(row.service)) {
      fixes.push({
        type: "unrecognised service",
        date: row.date,
        service: row.service,
        region: row.region,
        action: "excluded",
        reason: "Service is not one of the eight known services"
      });
      continue;
    }

    if (row.cost_usd < 0) {
      fixes.push({
        type: "negative cost excluded",
        date: row.date,
        service: row.service,
        region: row.region,
        field: "cost_usd",
        originalValue: row.cost_usd,
        replacementValue: null,
        reason: "Negative costs are excluded from cost metrics"
      });
      row = { ...row, cost_usd: null };
    }

    const key = rowKey(row);
    const existing = uniqueRows.get(key);

    if (existing === undefined) {
      uniqueRows.set(key, row);
    } else if (rowsMatch(existing, row)) {
      fixes.push({
        type: "exact duplicate",
        date: row.date,
        service: row.service,
        region: row.region,
        action: "dropped",
        reason: "Duplicate row has identical values"
      });
    } else {
      throw new Error(`Conflicting rows for unique key ${row.date}/${row.service}/${row.region}`);
    }
  }

  const rows = [...uniqueRows.values()].sort((left, right) => (
    left.date.localeCompare(right.date)
    || left.service.localeCompare(right.service)
    || left.region.localeCompare(right.region)
  ));

  return { rows, fixes };
}

module.exports = { KNOWN_SERVICES, clean };
