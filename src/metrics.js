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

function getWindows(rows) {
  const dates = [...new Set(rows.map((row) => row.date))].sort();
  if (dates.length === 0) {
    return null;
  }

  const currentEnd = dates.at(-1);
  return {
    current: { start: addDays(currentEnd, -6), end: currentEnd },
    previous: { start: addDays(currentEnd, -13), end: addDays(currentEnd, -7) }
  };
}

function buildComparison(rows) {
  const windows = getWindows(rows);
  if (!windows) {
    return null;
  }

  const current = summarise(rows.filter((row) => (
    row.date >= windows.current.start && row.date <= windows.current.end
  )));
  const previous = summarise(rows.filter((row) => (
    row.date >= windows.previous.start && row.date <= windows.previous.end
  )));

  return {
    windows,
    current,
    previous,
    changes: {
      errorRatePercent: percentageChange(current.errorRate, previous.errorRate),
      p95Percent: percentageChange(current.p95Ms, previous.p95Ms),
      costPer1kRequestsPercent: percentageChange(
        current.costPer1kRequests,
        previous.costPer1kRequests
      )
    }
  };
}

function buildServiceMetrics(rows) {
  if (!Array.isArray(rows)) {
    throw new TypeError("rows must be an array");
  }

  const services = [...new Set(rows.map((row) => row.service))].sort();

  return services.map((service) => {
    const serviceRows = rows.filter((row) => row.service === service);
    const comparison = buildComparison(serviceRows);
    const flagReasons = [];

    if (risesOverFiftyPercent(comparison.current.errorRate, comparison.previous.errorRate)) {
      flagReasons.push("error rate");
    }
    if (risesOverFiftyPercent(comparison.current.p95Ms, comparison.previous.p95Ms)) {
      flagReasons.push("p95");
    }

    return {
      service,
      ...comparison,
      flagged: flagReasons.length > 0,
      flagReasons
    };
  });
}

module.exports = { buildComparison, buildServiceMetrics, summarise };
