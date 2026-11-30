# Sales Lead Management Tool

Angular and Tailwind frontend with a locally persisted JSON Server backend for reviewing dealership website leads and recording follow-ups.

## Start from a fresh checkout

Use Node.js 24.22.0 or newer supported Node 24 releases and npm 11+. CI uses Node.js 24.22.0. Run these commands in the repository root:

```sh
npm ci
npm run setup
npm run dev
```

Open http://localhost:4200. The API listens on http://127.0.0.1:3000. Press Ctrl+C to stop both servers. Lockfiles are committed for the root, backend, and frontend; setup uses `npm ci` for each application.

To start them in separate terminals:

```sh
npm run start --prefix backend
npm run start --prefix frontend
```

If a port is already in use, stop the existing development process before starting another. After changing a database file externally, restart the backend to reload its in-memory data.

## User experience

- Browse responsive, newest-first lead cards. Search is debounced by 300 ms; status filters and page-size changes reset the page. The default is 10 leads per page, with 20 and 50 also available.
- Open a lead to see customer contact information, vehicle interest, original message, source, status, received time, and chronological follow-up history. Timestamp ties use stable activity IDs.
- Log a call, email, SMS, visit, or note as Demo Salesperson. Type is required; trimmed notes require 1–2000 characters. Saving disables duplicate submissions, retains input on failure, and updates the timeline and clears the form only after confirmation.
- Reload or reopen the lead to see persisted activities. Retrying unchanged content reuses its submission ID; an uncertain save is reconciled through a duplicate response and activity lookup. Editing the content starts a new submission.
- Inbox query parameters `q`, `status`, `page`, and `pageSize` survive the details/back round trip. Unknown leads, empty results, and read failures provide recovery actions.

API status values remain lowercase (`new`, `contacted`, `qualified`). Pure presentation pipes render New, Contacted, and Qualified with distinct badge colors. Keyboard navigation includes skip-to-main, route heading focus, visible focus outlines, and first-invalid-field focus.

## Architecture and conventions

| Location | Responsibility |
| --- | --- |
| `frontend/src/app/components/leads` | Lazy-loaded inbox and lead details; nested activity form |
| `frontend/src/app/components/shared` | Shared presentation components |
| `frontend/src/+state/leads` | Typed HTTP service and component-scoped facade state |
| `frontend/src/+core/model` | Lead, activity, API, and diagnostics contracts |
| `frontend/src/+core/api` | Injectable API configuration and normalized errors |
| `frontend/src/+core/environment` | Build-time environment settings |
| `frontend/src/+core/diagnostics` | Injectable diagnostics and console adapter |
| `backend` | JSON Server, validation, seed/reset tooling, and API integration tests |
| `frontend/e2e` | Browser journey, accessibility, and performance checks |

Components use separate `.ts`, `.spec.ts`, `.html`, and `.scss` files, with initialization in `ngOnInit`. Strict TypeScript and template checks are enabled. Tailwind utilities define layout and styles; component SCSS is available for specific styles. Components use OnPush, signals, and stable tracked IDs. Components consume facade state; `LeadsService` owns API access and bounded read retries. Superseded reads and component subscriptions are cancelled. Writes never retry automatically.

The development proxy maps `/api` to the local backend. `API_CONFIG` controls the API base URL and retry settings. See the [workflow diagrams](docs/workflow.md), [sequence diagram](docs/user-experience-sequence.md), and [implementation plan](plan.md).

## Data and reset

The API creates ignored `backend/db.json` from `backend/seed.json` only if the working file does not exist. Writes survive browser refreshes and backend restarts. The seed contains 34 fictional leads; existing working files can contain a different count. Changing the seed does not reset existing data.

To intentionally replace local data, stop the backend and run:

```sh
npm run reset --prefix backend
npm run start --prefix backend
```

Reset discards local changes, including logged activities. See the [API contract](backend/README.md) for fields, pagination, filters, ordering, validation, and duplicate-ID semantics.

## Run all checks

After installing dependencies, install Chromium once:

```sh
cd frontend
npx playwright install chromium
cd ..
npm run verify
```

On Linux CI, use `npx playwright install --with-deps chromium` from `frontend` to install browser system dependencies too. Browser checks start a separate Angular server on port 4300, which must be free. They use temporary backend databases or intercepted fictional fixtures and never reset the developer's working database. They stop their test servers afterward.

| Command from repository root | Checks |
| --- | --- |
| `npm run lint` | TypeScript, templates, browser tests, and Playwright config |
| `npm run format:check` | Frontend Prettier formatting |
| `npm test` | Frontend unit/state tests and backend HTTP integration tests |
| `npm run build` | Production compilation and bundle budgets |
| `npm run test:e2e` | All browser journey, accessibility, and 1,000-lead performance checks |
| `npm run test:journey --prefix frontend` | Real-backend persistence and failure-recovery journeys |
| `npm run test:a11y --prefix frontend` | Keyboard and axe checks at desktop and 320px widths |
| `npm run test:performance --prefix frontend` | Generated 1,000-lead real-API benchmark |

Use `npm run format --prefix frontend` to apply formatting. Browser HTML reports are in `frontend/playwright-report`; screenshots, traces, and performance JSON are in `frontend/test-results`. Open the HTML report with `npx playwright show-report` from `frontend`. These directories are ignored and regenerated on subsequent runs.

## CI and verification coverage

[GitHub Actions](.github/workflows/ci.yml) runs on pushes, pull requests, and manual dispatch. It installs locked dependencies and Chromium, then runs lint, formatting, unit/API tests, production build, and every browser test. Browser reports are uploaded for seven days, including failure screenshots and traces. The workflow validates changes and does not deploy.

Unit tests cover validation, state transitions, stale-request cancellation, error normalization, bounded retries, stable submission IDs, and sanitized diagnostics. API integration tests prove durable writes across a server restart, input validation, duplicate protection, pagination, explicit reset, and safe logs. Real-API browser tests prove inbox → details → log activity → refresh, navigation and server restart persistence, empty data, unknown leads, read-error recovery, rejected-save recovery, and a lost response after a committed save without duplication.

The workflow's commands are verified locally; the hosted CI result is available only after pushing the workflow and viewing its Actions run.

## Diagnostics and performance

Open browser Developer Tools → Console and filter `[diagnostics]` in development. Events contain operation, duration, outcome, correlation ID, slow flag, and normalized failure metadata. Match the correlation ID to backend terminal logs. Customer contact information, search terms, messages, and activity notes are excluded.

Set `diagnostics.consoleEnabled` under `frontend/src/+core/environment`: development defaults to on, production to off through Angular file replacements. Rebuild to change deployed settings. Custom telemetry adapters remain independent of console output.

See [performance and observability](docs/performance-observability.md) for adapter integration, build budgets, and the [measured baseline](docs/performance-baseline.json). See [accessibility verification](docs/accessibility.md) for browser and visual review coverage and screen-reader testing limits.

## Limitations and real API migration

This demonstration uses fictional data, a single-process JSON-file store, and a fixed demo salesperson. It has no authentication, multi-process transaction guarantees, automated website lead ingestion, or deployment pipeline. The generated-dataset benchmark measures local development behavior, not production service-level targets.

Follow the [real API migration guide](docs/real-api-migration.md) to adapt endpoints and pagination, inject production API configuration, introduce authentication and server-side attribution, preserve transactional duplicate protection, add indexed storage, and integrate production telemetry. Production hosting must proxy `/api` and provide SPA fallback for direct details URLs; the Angular development proxy is not a production host configuration.
