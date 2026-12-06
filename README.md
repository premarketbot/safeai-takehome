# Service usage dashboard

## Overview

This is a dependency-free operations dashboard for a lead who needs a quick daily view of service reliability, latency, and cost efficiency. It supports a service and date-range filter, shows seven-day comparisons, and calls out services that need attention.

## Run it

Node.js 18 or later is required. The project has zero npm dependencies.

```sh
npm start
```

Open `http://localhost:3000`. Set `PORT` to use a different local port:

```powershell
$env:PORT=4000; npm start
```

Run the test suite with:

```sh
npm test
```

## What the numbers mean

- **Error rate** is total errors divided by total requests.
- **Mean of daily p95** is the arithmetic mean of available daily p95 values. It is not a true p95 across services.
- **Cost per 1k requests** is eligible cost divided by eligible requests, multiplied by 1,000. Rows with an excluded cost do not contribute to either side of this calculation.

Each metric compares the latest seven calendar days with the immediately preceding seven calendar days. A `to` filter moves the comparison end date; a `from` filter only limits displayed rows and totals.

The dashboard flags a service when its current error rate or mean p95 is more than 50% above the previous seven-day result. `Worsening since` uses the error-rate baseline from the seven days before the previous window, then reports the earliest date in the latest uninterrupted run whose daily error rate is more than 1.5 times that baseline. It is omitted when there is not enough baseline history or the latest day is not above the threshold.

## Data quality handling

The source JSON is never edited. Cleaning copies rows, records fixes, and then validates one row per `(date, service, region)`.

- **Approved relabel:** `2026-10-19 / Payments-API / ap-south-1` (`588,035` requests, `737` errors, `46 ms` p95, `$147.03`) is relabeled to `web-gateway`; the documented rationale is that it matches web-gateway's traffic profile and web-gateway has no row that day.
- **Negative cost:** `2026-10-09 / search / ap-southeast-1` (`273,809` requests, `1,695` errors, `248 ms` p95, `-$130.28`) remains an operational row, but its cost is excluded from cost metrics and recorded as a fix.
- **Exact duplicate:** the repeated `2026-10-12 / payments-api / ap-south-1` row (`92,895` requests, `280` errors, `167 ms` p95, `$92.04`) is dropped as an exact duplicate.
- **Unavailable p95:** `2026-10-05 / media-resize / us-east-1` (`56,975` requests, `584` errors, `p95: null`, `$76.88`) and `2026-10-15 / auth-api / ap-south-1` (`179,434` requests, `425` errors, `p95: null`, `$42.26`) stay unavailable and are excluded from latency averages; they are never converted to zero.
- **Source ordering:** `2026-10-25 / ledger / ap-south-1` (`43,261` requests, `109` errors, `141 ms` p95, `$39.57`) appears after `2026-10-26 / payments-api / ap-south-1` (`94,312` requests, `306` errors, `182 ms` p95, `$96.29`) in the source. Cleaned rows are sorted by date.
- **Unrecognised service:** any service outside the eight known service names is recorded as an `unrecognised service` fix and excluded rather than silently appearing as a new service.
- **Unique key protection:** a non-identical collision on `(date, service, region)` throws an error instead of merging rows.

## Architecture

| Area | Responsibility |
| --- | --- |
| `src/clean.js` | Pure data cleaning, fixes, exclusion rules, uniqueness validation, and sorting. |
| `src/metrics.js` | Metric summaries, comparison windows, alert flags, and worsening-run detection. |
| `src/server.js` | Node HTTP handler, API responses, filtering, and local static-page serving. |
| `public/index.html` | Dependency-free dashboard UI and inline SVG trend chart. |
| `test/` | Node built-in test coverage for cleaning, metrics, API, Vercel entrypoints, and client-script parsing. |

## Tests

`npm test` uses Node's built-in test runner. It covers cleaning without source mutation, approved and defensive data-quality behavior, null p95 handling, duplicate and collision handling, comparison formulas, worsening-run detection, the real-data alert, API filtering and errors, Vercel exports, and JavaScript syntax in the dashboard page.

## Known limitations

- The 50% alert threshold is fixed.
- Mean daily p95 is not a statistically valid combined p95.
- The approved relabel is intentionally scoped to one known source row.
- There is no free-text search; filtering is by service and date range.
- The source data is loaded from the repository rather than an automated ingestion pipeline.

## What I'd change next

Make the 50% alert threshold configurable so operations can tailor alerts to each service's reliability and latency expectations.

## Live demo

LINK
