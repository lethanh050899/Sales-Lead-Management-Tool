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

For future details and activity screens, call `selectLead(id)`, `saveActivity({ type, notes })`, and `retrySave()`. Failed saves retain the pending payload and ID; the form should retain its input until `saveState` reports success. Conflict responses trigger a lookup and content comparison before accepting an existing save. Selection changes clear pending state; cancellation of a write cannot undo a server-side save, so reopening a lead reloads persisted history. Confirmed saves are merged by ID so a late history read cannot erase them.

## Application scope

The frontend includes a lazy-loaded responsive inbox with debounced search, status filters, page-size selection, pagination, and newest-first lead cards. Loading, empty inbox, no matches, out-of-range page, and retry states are handled. The `/leads/:leadId` route displays full customer/contact information, vehicle interest, original message, source, status, received time, and follow-up history. Timeline entries show type, notes, timestamp, and salesperson, ordered oldest first with activity ID breaking timestamp ties. Only the selected lead's activities are displayed. The page supports direct URLs, reloads, empty histories, separate read errors with retry, and unknown-lead recovery through the preserved inbox link. The activity entry form remains ticket 6 in [plan.md](plan.md). See [workflow diagrams](docs/workflow.md).

Inbox URLs preserve `q`, `status`, `page`, and `pageSize`, for example `/leads?q=Alex&status=new&page=1&pageSize=10`. Search waits 300 ms before requesting results; changing search, status, or page size resets to page 1. Search updates replace browser history to avoid an entry per keystroke. Selecting a customer name carries the query to the details route, and its back link restores the same inbox view. Page sizes are 10, 20, and 50; invalid URL values fall back to safe defaults. The cards use one column on small screens and two on wider screens, with wrapping controls and visible keyboard focus.

## Planned user experience sequence

This sequence describes the target workflow in [plan.md](plan.md). Feature state, HTTP services, and lead details/history are implemented; the activity form and full diagnostics remain planned.

```mermaid
sequenceDiagram
    actor Sales as Salesperson
    participant UI as Angular components
    participant State as Leads feature state
    participant Service as Typed HTTP services
    participant API as Mock API
    participant DB as Local db.json
    participant Logs as Sanitized diagnostics

    Note over Service,API: Development requests use the /api proxy
    Sales->>UI: Open inbox, search, filter, or change page
    UI->>State: Load leads with query parameters
    State->>UI: Show loading state
    State->>Service: Request newest leads, paginated
    Note over State,Service: Debounce search and cancel stale read requests
    Service->>API: GET /leads with query, status, page, and sort
    API->>DB: Read matching page
    DB-->>API: Leads and total count
    API-->>Service: 200 leads and pagination metadata
    Service-->>State: Typed results
    State-->>UI: Render leads or empty state

    Sales->>UI: Select lead or open /leads/:leadId directly
    UI->>State: Load selected lead and activity history
    par Lead details
        State->>Service: Get lead by ID
        Service->>API: GET /leads/:leadId
        API->>DB: Look up lead
        DB-->>API: Lead or not found
        API-->>Service: 200 lead or 404
        Service-->>State: Lead result
    and Activity history
        State->>Service: Get activities for lead
        Service->>API: GET /activities with leadId and chronological sort
        API->>DB: Read activities ordered by createdAt and id
        DB-->>API: Ordered activities
        API-->>Service: 200 activities
        Service-->>State: Activity history
    end
    alt Lead exists
        State-->>UI: Show full details and oldest-to-newest timeline
    else Unknown lead
        State-->>UI: Show not-found state with inbox link
    end
    Note over UI,Service: Read failures show recoverable errors with a retry action

    Sales->>UI: Choose activity type, enter notes, submit
    UI->>UI: Validate reactive form
    alt Invalid input
        UI-->>Sales: Show inline validation feedback
    else Valid input
        UI->>State: Save activity with stable submission ID
        State-->>UI: Show saving state and disable duplicate submission
        State->>Service: Create activity
        Service->>API: POST /activities
        API->>API: Validate payload, lead reference, and unique ID
        alt Valid new activity
            API->>API: Assign UTC timestamp and demo salesperson
            API->>DB: Persist activity
            DB-->>API: Write complete
            API-->>Service: 201 saved activity
            Service-->>State: Server-confirmed activity
            State-->>UI: Append to timeline, clear form, announce success
        else Invalid payload or unknown lead
            API-->>Service: 400 or 404
            Service-->>State: Normalized error
            State-->>UI: Retain input and show actionable error
        else Duplicate submission ID
            API-->>Service: 409 conflict
            Service->>API: GET /activities/:id
            API->>DB: Read existing activity
            DB-->>API: Saved activity
            API-->>Service: Existing activity
            Service-->>State: Reconcile saved content with submission
            State-->>UI: Confirm matching save or retain input on mismatch
        else Save failure or uncertain network outcome
            API--xService: Error or no response
            Service-->>State: Save failed or outcome uncertain
            State-->>UI: Retain input and allow deliberate retry
            Note over State,API: Retry uses the same submission ID to avoid duplicates
        end
    end

    Sales->>UI: Refresh or reopen lead
    UI->>State: Reload details and activity history
    State->>Service: Request persisted history
    Service->>API: GET /activities for lead
    API->>DB: Read saved activities
    DB-->>API: History including saved follow-up
    API-->>Service: 200 activities
    Service-->>State: Persisted history
    State-->>UI: Render chronological timeline
    Note over API,DB: Data survives browser refresh and local API restart
    Note over State,Logs: Planned telemetry records operation, duration, outcome, and correlation ID
    State-->>Logs: Load and save diagnostics without customer data or notes
```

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

```sh
npm run build
npm run test:backend
```

The integration test uses an isolated temporary database. Lockfiles are committed for each package; use `npm ci --prefix frontend` and `npm ci --prefix backend` for repeatable installs.

Frontend components live in `frontend/src/app/components/leads`; API access lives in `frontend/src/+state/leads/leads.service.ts`. Each component uses separate `.ts`, `.spec.ts`, `.scss`, and `.html` files. Run unit tests with `npm test --prefix frontend -- --watch=false`. The development proxy forwards `/api` to port 3000. Production hosting needs an equivalent proxy and SPA route fallback. API diagnostics record method, resource, status, and duration without customer data.

This single-process local mock has no authentication or production concurrency guarantees. Full end-to-end browser tests and the remaining user journeys are future implementation tickets.
