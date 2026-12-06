# Implementation plan

1. Add a dependency-free Node application with `npm start` for the dashboard
   and `npm test` for its test suite. The source dataset will remain unchanged.

2. Implement `src/clean.js` as a pure `clean(rawRows)` function returning
   `{ rows, fixes }`. It will copy its input, apply the following documented
   fixes, validate uniqueness, and sort the result by ISO date:
   - Relabel `2026-10-19 / Payments-API / ap-south-1` (588035 requests,
     737 errors, p95 46 ms, $147.03) to `web-gateway`.
   - Drop the second exact copy of `2026-10-12 / payments-api / ap-south-1`
     (92895 requests, 280 errors, p95 167 ms, $92.04).
   - Exclude the `2026-10-09 / search / ap-southeast-1` cost of -$130.28
     from cost metrics, while retaining the operational row and an audit fix.
   - Preserve null latency values as null. They will never be changed to zero.
   - Enforce one row per `(date, service, region)` after cleaning. An
     unexpected, non-exact collision will fail validation rather than being
     silently merged.

   Each action will add a structured entry to `fixes` with the row identity,
   original value, replacement or exclusion, and reason.

3. Build per-service comparisons for the latest seven calendar dates versus
   the immediately preceding seven. Error rate will be `sum(errors) /
   sum(requests)`; p95 will be the arithmetic mean of available daily p95
   values, with its non-null sample count; and cost per 1k requests will use
   only cost-eligible rows in both its cost numerator and request denominator.
   A service is flagged when either current error rate or current p95 is more
   than 50% above its previous-seven-day value (with a defined guard for a
   zero or unavailable baseline).

4. Serve the cleaned data, fixes, and service metrics through a small Node
   API, then present an operations dashboard with summary numbers, a service
   filter, period-over-period comparisons, and visible data-fix notes.

5. Add Node built-in test coverage for: immutability; each explicit fix;
   null-p95 handling; exact duplicate removal; unexpected key collision;
   ordering; comparison formulas; and the over-50% flag rule. Run `npm test`
   after code changes and `npm start` for a smoke check before reporting back.
