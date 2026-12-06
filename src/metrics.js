"use strict";

function addDays(date, days) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function percentageChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }

  return ((current - previous) / previous) * 100;
}

function risesOverFiftyPercent(current, previous) {
  return Number.isFinite(current)
    && Number.isFinite(previous)
    && previous > 0
    && current > previous * 1.5;
}

function summarise(rows) {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  const p95Rows = rows.filter((row) => Number.isFinite(row.p95_ms));
  const costRows = rows.filter((row) => Number.isFinite(row.cost_usd) && row.cost_usd >= 0);
  const p95Ms = p95Rows.length === 0
    ? null
    : p95Rows.reduce((sum, row) => sum + row.p95_ms, 0) / p95Rows.length;
  const costPer1kRequests = costRows.length === 0
    ? null
    : (costRows.reduce((sum, row) => sum + row.cost_usd, 0)
      / costRows.reduce((sum, row) => sum + row.requests, 0)) * 1000;

  return {
    requests,
    errors,
    errorRate: requests === 0 ? null : errors / requests,
    p95Ms,
    p95SampleCount: p95Rows.length,
    costPer1kRequests,
    costSampleCount: costRows.length
  };
}

function buildServiceMetrics(rows) {
  if (!Array.isArray(rows)) {
    throw new TypeError("rows must be an array");
  }

  const dates = [...new Set(rows.map((row) => row.date))].sort();
  if (dates.length === 0) {
    return [];
  }

  const currentEnd = dates.at(-1);
  const currentStart = addDays(currentEnd, -6);
  const previousEnd = addDays(currentEnd, -7);
  const previousStart = addDays(currentEnd, -13);
  const services = [...new Set(rows.map((row) => row.service))].sort();

  return services.map((service) => {
    const serviceRows = rows.filter((row) => row.service === service);
    const current = summarise(serviceRows.filter((row) => (
      row.date >= currentStart && row.date <= currentEnd
    )));
    const previous = summarise(serviceRows.filter((row) => (
      row.date >= previousStart && row.date <= previousEnd
    )));
    const flagReasons = [];

    if (risesOverFiftyPercent(current.errorRate, previous.errorRate)) {
      flagReasons.push("error rate");
    }
    if (risesOverFiftyPercent(current.p95Ms, previous.p95Ms)) {
      flagReasons.push("p95");
    }

    return {
      service,
      windows: {
        current: { start: currentStart, end: currentEnd },
        previous: { start: previousStart, end: previousEnd }
      },
      current,
      previous,
      changes: {
        errorRatePercent: percentageChange(current.errorRate, previous.errorRate),
        p95Percent: percentageChange(current.p95Ms, previous.p95Ms),
        costPer1kRequestsPercent: percentageChange(
          current.costPer1kRequests,
          previous.costPer1kRequests
        )
      },
      flagged: flagReasons.length > 0,
      flagReasons
    };
  });
}

module.exports = { buildServiceMetrics };
