# Sales Lead Management Tool

Angular frontend and a persisted JSON Server mock backend. Use Node.js 24.22+ and npm 11+.

## Start

```sh
npm ci
npm run setup
npm run dev
```

Open http://localhost:4200. API: http://127.0.0.1:3000. Ctrl+C stops both.

## Frontend conventions and checks

TypeScript strict mode and Angular strict templates are enabled. Components keep separate `.ts`, `.spec.ts`, `.html`, and `.scss` files. Use Tailwind utility classes in templates; reserve component SCSS for styles that need it. Global Tailwind CSS is loaded from `frontend/src/styles.css` using `.postcssrc.json`, following the [official Angular integration](https://tailwindcss.com/docs/installation/framework-guides/angular).

- `frontend/src/app/components/leads`: lead feature components.
- `frontend/src/app/components/shared`: shared presentation components.
- `frontend/src/+core/model`: shared domain models and core infrastructure boundary.
- `frontend/src/+state/leads`: lead data access and feature state.

From the repository root:

```sh
npm run lint
npm run format:check
npm test
npm run build
```

Run `npm run format --prefix frontend` to apply Prettier formatting. Angular-aware ESLint checks TypeScript and template accessibility. The test command runs frontend tests once, followed by backend integration tests.

### Lead data and state

`LeadsService` exposes typed paginated lead reads, lead details, ordered activity history, activity lookup, and activity creation. Override the `API_CONFIG` injection token from `src/+core/api/api-config.ts` to change the API base URL or read retry settings. The default uses `/api` and retries a read once after 300 ms for network failures or HTTP 502/503/504. Writes never retry automatically. UI errors use a safe normalized code and message rather than displaying raw backend responses.

`LeadsFacade` is scoped to the component that provides it. Its read-only signals expose explicit idle/loading/success/empty/error states, pagination totals, selected lead details, history, and save results. `search()` debounces requests for 300 ms and immediately cancels older reads. `setQuery()` and `reload()` run immediately. `selectLead()` cancels previous detail/history requests; Angular destruction cancels subscriptions and timers. The inbox consumes facade signals instead of managing HTTP subscriptions.

The details screen calls `selectLead(id)` and its reactive activity form calls `saveActivity({ type, notes })`. Failed saves retain the pending payload and ID. Resubmitting unchanged content reuses that ID; editing type or notes starts a new submission. `retrySave()` is also available to retry the original payload. Conflict responses trigger a lookup and content comparison before accepting an existing save. Selection changes clear pending state; cancellation of a write cannot undo a server-side save, so reopening a lead reloads persisted history. Confirmed saves are merged by ID so a late history read cannot erase them. History retries run independently and preserve draft notes.

## Application scope

The frontend includes a lazy-loaded responsive inbox with debounced search, status filters, page-size selection, pagination, and newest-first lead cards. Loading, empty inbox, no matches, out-of-range page, and retry states are handled. The `/leads/:leadId` route displays full customer/contact information, vehicle interest, original message, source, status, received time, and follow-up history. Timeline entries show type, notes, timestamp, and salesperson, ordered oldest first with activity ID breaking timestamp ties. Only the selected lead's activities are displayed. The page supports direct URLs, reloads, empty histories, separate read errors with retry, and unknown-lead recovery through the preserved inbox link. The activity form supports call, email, SMS, visit, and note entries with required type and 1?2000 trimmed characters of notes. It identifies Demo Salesperson, blocks duplicate clicks while saving, retains input on failure, and resets only after confirmation while announcing the result. Successful entries appear in the timeline immediately and persist through navigation, refresh, and API restart. Tickets and completion status are in [plan.md](plan.md). See [workflow diagrams](docs/workflow.md).

Inbox URLs preserve `q`, `status`, `page`, and `pageSize`, for example `/leads?q=Alex&status=new&page=1&pageSize=10`. Search waits 300 ms before requesting results; changing search, status, or page size resets to page 1. Search updates replace browser history to avoid an entry per keystroke. Selecting a customer name carries the query to the details route, and its back link restores the same inbox view. Page sizes are 10, 20, and 50; invalid URL values fall back to safe defaults. The cards use one column on small screens and two on wider screens, with wrapping controls and visible keyboard focus.

See the [user experience sequence diagram](docs/user-experience-sequence.md) for the detailed request flow.

## API

See the [mock API contract](backend/README.md) for record fields, query defaults, validation, persistence, and reset behavior.

- `GET /health`
- `GET /leads?_page=1&_limit=20&_sort=receivedAt&_order=desc`
- `GET /leads?q=Alex&status=new`
- `GET /leads/lead-1`
- `GET /activities?leadId=lead-1&_sort=createdAt,id&_order=asc,asc`
- `POST /activities` with `{ "id": "unique-id", "leadId": "lead-1", "type": "call", "notes": "Called customer" }`

Activity types: call, email, sms, visit, note. Notes require 1–2000 trimmed characters. The API assigns timestamp and salesperson. Invalid input returns 400, unknown leads 404, duplicate IDs 409. Resolve an uncertain save using the same ID and read `/activities/:id` on a duplicate response.

First startup creates ignored `backend/db.json` from `backend/seed.json`. Writes survive refresh and API restart. Stop the API before intentionally resetting data with `npm run reset --prefix backend`.

## Verify

Console diagnostics are enabled for development and disabled for production builds. Configure `diagnostics.consoleEnabled` in `frontend/src/+core/environment/environment.ts` or `environment.production.ts`, then rebuild for the target environment.

Performance and diagnostics: `npm run test:performance --prefix frontend` exercises 1,000 generated leads against an isolated real mock API. See [performance and observability](docs/performance-observability.md) for measured timings, safe correlation logs, build budgets, and the production adapter integration point.

Browser accessibility and keyboard checks: `npm run test:a11y --prefix frontend` (install Chromium first with `cd frontend` then `npx playwright install chromium`). See [accessibility verification](docs/accessibility.md) for coverage, screenshots, and review limits.

```sh
npm run build
npm run test:backend
```

The integration test uses an isolated temporary database. Lockfiles are committed for each package; use `npm ci --prefix frontend` and `npm ci --prefix backend` for repeatable installs.

Frontend components live in `frontend/src/app/components/leads`; API access lives in `frontend/src/+state/leads/leads.service.ts`. Each component uses separate `.ts`, `.spec.ts`, `.scss`, and `.html` files. Run unit tests with `npm test --prefix frontend -- --watch=false`. The development proxy forwards `/api` to port 3000. Production hosting needs an equivalent proxy and SPA route fallback. API diagnostics record operation, outcome, correlation ID, status, and duration without customer data.

This single-process local mock has no authentication or production concurrency guarantees. Full end-to-end browser tests and the remaining user journeys are future implementation tickets.

## Reset Backend
Changing seed.json alone won’t update existing data. To restore all 34 seeded leads, stop the backend and run.

```sh
npm run reset --prefix backend
npm run start --prefix backend
```

Reset replaces local data, including logged activities.
