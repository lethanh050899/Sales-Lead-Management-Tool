# Performance and observability

## Safeguards

The inbox and details components are loaded through lazy routes. Lead components use `OnPush` change detection and signals; inbox rows and timeline entries track stable IDs. Inbox HTTP requests always include `_page` and `_limit`. `LeadsService` normalizes invalid page numbers and caps requested page sizes at 100 even if a caller bypasses route validation. The UI offers 10, 20, and 50 records per page. Initial URL parameters are applied before the first inbox request, and superseded searches are cancelled.

Production builds enforce the budgets in `frontend/angular.json`: initial assets warn at 500 kB and fail above 1 MB; individual component styles warn at 4 kB and fail above 8 kB. Run `npm run build` to enforce them. The ticket 8 production build passes; the browser benchmark below uses development assets and is not a production benchmark.

## Diagnostics contract

`frontend/src/+core/diagnostics/diagnostics.ts` defines `DiagnosticsAdapter`, `DIAGNOSTICS_ADAPTER`, and `SLOW_OPERATION_MS`. Each subscribed API operation emits one terminal event:

| Field | Meaning |
| --- | --- |
| `operation` | Fixed name: `leads.list`, `leads.detail`, `activities.list`, `activities.lookup`, or `activities.save` |
| `durationMs` | Monotonic elapsed time through completion, failure, or cancellation, including read retries and retry delays |
| `outcome` | `success`, `error`, or `cancelled` |
| `correlationId` | Random UUID per operation; passed to the API in `X-Correlation-ID` |
| `slow` | True when elapsed time is at least the configured threshold, default 1000 ms |
| `status`, `errorCode` | Normalized error metadata when an operation fails |

Successful/cancelled operations use console info. Failed or slow operations use console warn. Measurements cover typed API work, not painting the UI. Browser interaction-to-visible timings are measured separately below. A retried read retains its correlation ID and reports its final outcome once. Each deliberate write retry is a new observable operation with a new correlation ID; the activity submission ID remains stable for duplicate prevention.

Console output uses an explicit field allowlist. It excludes URLs, search strings, lead IDs, contact information, customer messages, activity notes, response bodies, and raw exceptions. Backend logs likewise contain fixed operation names, duration, outcome, status, and correlation ID. Incoming correlation headers must match a UUID shape; other values are replaced. The backend returns the correlation ID in its response header so frontend and API logs can be matched. Adapter failures do not break user operations.

## Production integration point

### Console logging flag

Set `diagnostics.consoleEnabled` in `frontend/src/+core/environment`:

- `environment.ts`: development config, defaults to `true`.
- `environment.production.ts`: production config, defaults to `false`.

`npm run dev` uses development settings. `npm run build` uses the production file through Angular `fileReplacements`. To enable production console diagnostics temporarily, set the production flag to `true` and rebuild/redeploy. Set either flag to `false` to suppress all console diagnostic entries, including errors and slow-operation warnings, in that environment. These are build-time settings, not operating-system environment variables.

The flag controls the console adapter only. Correlation headers and custom telemetry adapters continue to work, so production reporting can stay active without browser console output. Backend terminal logs are configured separately.

Replace the default console adapter through Angular application providers, keeping the same event contract:

```ts
{ provide: DIAGNOSTICS_ADAPTER, useClass: ProductionDiagnosticsAdapter },
{ provide: SLOW_OPERATION_MS, useValue: 1000 },
```

Implement `DiagnosticsAdapter.record(event)` to send only the documented fields to your telemetry SDK or collector. Map duration to histograms and outcome/status to counters; retain correlation IDs for logs/traces rather than metric labels. Configure batching and sampling in the adapter, and ensure telemetry transport is not routed through the instrumented lead service. For a real API, forward the correlation header through gateways and include it in server logs. Keep raw payloads and customer information outside diagnostic events.

## Reproduce the 1,000-lead check

Install project dependencies and Chromium as documented in the root README, then run:

```sh
npm run test:performance --prefix frontend
```

The test generates 1,000 fictional leads using `backend/fixtures/generate.cjs`, writes them to a temporary database, and starts a real JSON Server on an ephemeral loopback port. Playwright starts Angular on port 4300 and forwards browser API requests to that temporary server. Both are shut down and temporary data is removed afterward; the developer's database is untouched. Leave port 4300 free. The backend dependencies must be installed with `npm run setup`.

The check asserts bounded list responses and an initial matching total of 1,000. It exercises page navigation, a 50-record page, status filtering, debounced search, details, and activity saving. It captures safe frontend operation events and writes `performance.json` under ignored `frontend/test-results`. That directory is regenerated by subsequent Playwright runs. A committed copy of the measured environment and timings is in [performance-baseline.json](performance-baseline.json).

## Measured local baseline — 2026-11-30

Environment: Windows `10.0.26100`, Intel Core i7-14700KF, Node `24.22.0`, Chromium `159.0.8154.6`, 1280 × 720 viewport. Angular development server, no CPU/network throttling, real local JSON Server with Playwright forwarding. Five sequential inbox/details samples in one browser session; the first inbox sample includes initial navigation and route loading. Timings include browser automation and loopback transport overhead.

| Measurement | Samples (ms) | Median | Range |
| --- | --- | --- | --- |
| Inbox navigation to 10 rendered cards | 210, 149, 161, 156, 149 | 156 ms | 149–210 ms |
| Select lead to visible details form and empty history | 126, 116, 127, 119, 133 | 126 ms | 116–133 ms |
| Submit activity to visible success feedback | 45 | 45 ms | One sample |

Frontend diagnostic API durations across the run were 9.2–40.5 ms for inbox reads, 11.4–42.8 ms for details, and 16.3 ms for the saved activity. All inbox responses contained at most the requested 10 or 50 records; no inbox read fetched the complete collection. These values describe this local test environment, not service-level guarantees. JSON Server still scans and holds its database in memory; a production backend should implement indexed filtering and database pagination.

## Verification coverage

Unit tests cover slow operations, failures, cancellation, telemetry adapter failure isolation, field allowlisting, bounded pagination, correlation propagation, and retry correlation. Backend integration tests verify safe logs with private-looking query/header/body values. Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` for regression and budget checks.
