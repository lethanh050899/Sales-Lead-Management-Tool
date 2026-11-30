# Replacing the mock API

## Existing boundary

Components consume `LeadsFacade`; it calls `LeadsService` for HTTP requests. Shared API, lead, activity, and diagnostics contracts live in `frontend/src/+core/model`. Keep that boundary when introducing a real backend so component templates do not depend on storage or transport details.

## Migration steps

1. Implement lead list, lead lookup, activity history, activity lookup, and activity creation endpoints. Use [backend/README.md](../backend/README.md) as the current contract. Keep lowercase lead statuses and activity types on the wire; label/color pipes handle UI presentation.
2. In `LeadsService`, adapt real API query names and response envelopes to `LeadPage`, `Lead`, and `Activity`. The current list uses JSON Server's `_page`, `_limit`, `_sort`, `_order`, `q`, and `status`, and reads total count from `X-Total-Count`. A real API can use a JSON count field instead; normalize it in the service.
3. Override `API_CONFIG` in Angular application providers to choose a base URL and bounded read retry settings. Prefer a same-origin `/api` reverse proxy. If cross-origin, configure CORS for `X-Correlation-ID`, authorization headers, and the total-count response header. Environment-specific frontend settings belong under `+core/environment`; do not put secrets in browser bundles.
4. Add authentication and lead-level authorization on the backend. Obtain salesperson attribution from the authenticated identity instead of `Demo Salesperson`. Assign timestamps on the server and return ISO 8601 UTC values. Use stable string IDs for route and timeline identity.
5. Make activity creation transactional and duplicate-safe. Enforce a unique submission ID or idempotency key and lead foreign key. For a lost response followed by a retry, either return the original saved record or retain the current 409 plus lookup contract. Never create a second record for the same submission ID. Match lookup content before confirming success.
6. Preserve validation and normalized error behavior: 400/422 for invalid input, 404 for missing leads, 409 for conflicting IDs, and transient status codes for temporary failures. Read retry is bounded; do not introduce unconditional automatic POST retries. A write already committed on the server cannot be undone by cancelling a browser request.
7. Replace JSON-file storage with indexed database queries and server-side pagination, filtering, and deterministic ordering. Order activity history by creation time and stable ID. JSON Server's whole-file, single-process behavior is for the local demo.
8. Configure a production diagnostics adapter through `DIAGNOSTICS_ADAPTER`. Preserve the allowlisted event schema and correlation headers. Production console diagnostics default to off; telemetry can remain enabled independently. See [performance and observability](performance-observability.md).
9. Update backend contract tests and run `npm run verify`. Keep real-backend journey tests for refresh, restart persistence, rejected writes, and lost-response reconciliation. Add deployment-specific authentication, concurrency, and migration checks before switching traffic.

## Hosting

`npm run build` produces `frontend/dist/frontend/browser`. Serve those assets with SPA fallback to `index.html` for direct `/leads/:leadId` URLs. Route `/api` to the real backend before applying the SPA fallback. The Angular development proxy does not configure production hosting. No deployment is performed by this repository's CI workflow.
