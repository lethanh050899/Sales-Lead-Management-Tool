# Sales Lead Management Tool — Implementation Plan

## Goal

Build a lightweight Angular web application that demonstrates how dealership salespeople review incoming website leads, inspect customer and vehicle information, and record follow-up activities that remain available after a page refresh.

## Scope and technical approach

- Use Angular with TypeScript, standalone components, reactive forms, and feature-based organization. Choose a supported Angular version when implementation starts and pin dependencies.
- Provide a lead inbox and a routed details page at `/leads/:leadId`, with a chronological activity timeline and an activity logging form.
- Mock the backend with a local JSON server and a seeded JSON database. Persist activity writes to the database file across browser refreshes and local server restarts. Keep the seed separate from the working database and offer an explicit reset command.
- Place all HTTP access behind typed services and an API configuration boundary so a real backend can replace the mock without changing presentation components.
- Use a small feature-level state layer for loading, selected lead, filters, and mutations. Add a larger state library only if application complexity warrants it.
- Include realistic fictional customer data. Authentication, production deployment, automated lead ingestion, and multi-user synchronization are outside this demonstration's scope.

## User experience

1. Open the inbox to see leads ordered by newest received first, with customer name, vehicle interest, source, status, and received time.
2. Search and filter the inbox, then select a lead to open its full details.
3. Review customer contact information, vehicle interest, original message, and follow-up activities ordered oldest to newest with timestamps and salesperson attribution.
4. Choose an activity type, enter notes, and submit. Show saving feedback, then display the saved activity in the timeline.
5. Refresh the page or reopen the lead to verify the activity remains available. If saving fails, retain the form contents and allow a deliberate retry.

## Data and API contract

| Entity | Fields |
| --- | --- |
| Lead | `id`, `customerName`, `email`, `phone`, `vehicleInterest`, `message`, `source`, `status`, `receivedAt` |
| Activity | `id`, `leadId`, `type`, `notes`, `createdAt`, `salespersonName` |

- Use stable string identifiers and ISO 8601 UTC timestamps; display timestamps in the user's local timezone.
- Start with activity types `call`, `email`, `sms`, `visit`, and `note`; validate required type and trimmed notes with a documented length limit.
- Support paginated lead reads with search, status filtering, and deterministic sorting; lead lookup by ID; activities filtered by lead ID and ordered by creation time; and activity creation.
- Document concrete endpoint paths and query syntax against the selected mock server version. Return a not-found response for unknown leads and reject invalid activity payloads at the mock boundary.
- Generate an activity ID once per submission and reject duplicate IDs at the mock boundary, making retries safe without creating duplicate entries.

## Implementation tickets

### 1. Establish Angular project and development workflow

**Status:** Complete. Strict TypeScript and templates, lazy routing, Angular-aware ESLint, Prettier, unit test scripts, feature/shared/core folders, and Tailwind PostCSS styling are configured. Verification commands and local startup are documented in `README.md`.

**Work:** Inspect any existing project conventions, scaffold or adapt the Angular application, configure strict TypeScript, routing, linting, formatting, and test scripts. Define feature folders for leads, shared UI, and core infrastructure. Document local startup commands.

**Acceptance criteria:** A fresh checkout can install dependencies and start the application using documented commands. The application shell renders, and build, lint, and initial test commands pass.

**Dependencies:** None.

### 2. Implement mock API, seed data, and durable local storage

**Status:** Complete. API contract and reset instructions are in `backend/README.md`. Verified with `npm run test:backend` using an isolated database, including restart persistence and explicit reset.

**Work:** Configure the local JSON server, a representative fictional dataset, separate seed and working database files, reset tooling, and a combined development startup command. Implement and document the data contract, pagination, filtering, sorting, input validation, and duplicate-ID handling.

**Acceptance criteria:** API requests can list and retrieve leads, list a lead's activities, and create a valid activity. Invalid requests and unknown lead references fail predictably. Saved activities survive refreshes and mock server restarts. Reset restores seed data only when explicitly invoked.

**Dependencies:** Ticket 1.

### 3. Build typed data access and feature state

**Status:** Complete. Typed models, injectable API configuration, normalized errors, paginated reads, component-scoped facade state, stale-request cancellation, debounced search, bounded transient read retries, and deliberate save retries with stable IDs are implemented. Focused HTTP, state, and component tests verify the behavior.

**Work:** Add domain models, injectable API configuration, typed HTTP services, and feature state for list queries, detail reads, activity reads, and saves. Normalize errors for the UI, cancel stale search requests, and clean up subscriptions. Retry only appropriate transient read failures; preserve submission IDs for deliberate write retries.

**Acceptance criteria:** Components access data through services. Loading, success, empty, and error states are explicit. A stale request cannot overwrite newer search results. Focused tests cover error mapping and request/state behavior.

**Dependencies:** Tickets 1–2.

### 4. Implement the lead inbox

**Status:** Complete. Responsive Tailwind cards, debounced search, status filters, page-size selection, pagination, distinct empty/error states, and details-route navigation are implemented. URL query parameters survive the details/back round trip. Routed interaction tests verify controls, recovery, and query restoration. The details route currently provides a navigation shell; full details and history remain ticket 5.

**Work:** Build responsive lead rows or cards with customer, vehicle, source, status, and received time. Add debounced search, status filters, pagination, newest-first ordering, and navigation to details. Preserve list query parameters when returning from a lead.

**Acceptance criteria:** Users can browse, search, filter, and page through leads on mobile and desktop. Loading, empty inbox, no matches, and recoverable API errors have usable states. Selecting a lead opens the correct details route.

**Dependencies:** Ticket 3.

### 5. Implement lead details and activity timeline

**Status:** Complete. Full lead information, local-time chronological history with ID tie-breaking, selected-lead filtering, loading/empty/error/not-found states, retries, and preserved inbox navigation are implemented. Routed HTTP tests verify direct navigation, recreation at the same URL, stale request cancellation, timeline ordering, and recovery.

**Work:** Render complete lead information and an oldest-to-newest activity timeline. Include activity type, notes, timestamp, and salesperson attribution. Add empty timeline, loading, error, unknown lead, and back-navigation states.

**Acceptance criteria:** Direct navigation and page refresh at a valid details URL work. Activities belong to the selected lead and have deterministic chronological ordering, including timestamp ties. Unknown leads show a clear recovery route to the inbox.

**Dependencies:** Ticket 3; integrate with Ticket 4.

### 6. Implement persisted activity logging

**Status:** Complete. A separate reactive activity-form component validates type and trimmed notes, identifies the demo salesperson, disables inputs during saves, retains failed submissions, announces outcomes, and resets only after confirmation. Unchanged retries reuse the submission ID and reconcile duplicates. UI tests cover logging, timeline updates, navigation, validation, and failures; backend integration tests verify restart persistence.

**Work:** Add a reactive form with activity type and notes, inline validation, and a clearly identified demo salesperson. Disable duplicate submissions while saving, retain input on failure, and append the server-confirmed activity on success. Reset the form only after a successful save and announce the outcome accessibly.

**Acceptance criteria:** A salesperson can log a follow-up and see it in the timeline without a full page reload. The entry survives navigation, refresh, and mock server restart. Invalid input is blocked, failed saves retain input, and retrying a submission does not create duplicates.

**Dependencies:** Tickets 2–3 and 5.

### 7. Complete accessibility and responsive interaction

**Status:** Complete. Added skip navigation, route heading focus, consistent visible keyboard focus, minimum control height, first-invalid-field focus, and corrected muted-text contrast. Chromium keyboard flows and axe WCAG A/AA scans pass at desktop and 320px widths, with no horizontal overflow. Manual visual review and verification scope are documented in `docs/accessibility.md`.

**Work:** Refine consistent spacing, typography, status labels, focus states, form feedback, and layouts. Ensure semantic structure, keyboard navigation, accessible labels, sufficient contrast, and screen-reader announcements for loading and save outcomes.

**Acceptance criteria:** The inbox-to-save flow works with keyboard-only input and narrow screens, with visible focus and readable content. Automated accessibility checks and a manual review find no critical issues in the core flow.

**Dependencies:** Tickets 4–6.

### 8. Add performance safeguards and observability

**Status:** Complete. Lazy routes, OnPush components, stable row identity, bounded inbox requests, injectable sanitized diagnostics, correlation propagation, and passing build budgets are verified. An isolated real-API browser check exercises 1,000 generated leads. Test environment, measured timings, adapter integration, and limitations are documented in `docs/performance-observability.md` and `docs/performance-baseline.json`.

**Work:** Lazy-load the leads feature, use stable row identity and efficient Angular change detection, and keep list requests paginated. Add sanitized structured error reporting with operation, duration, outcome, and correlation ID. Record inbox/detail load times and activity-save outcomes through an injectable diagnostics adapter; use console output for the demo and document a production telemetry integration point.

**Acceptance criteria:** A generated dataset of at least 1,000 leads remains paginated and usable. No request fetches the complete lead collection for inbox rendering. Build size budgets are configured and pass. Slow or failed requests produce useful diagnostics without logging customer contact information, messages, or activity notes. Document the test environment and measured load timings.

**Dependencies:** Tickets 3–6.

### 9. Verify the complete experience and document handover

**Status:** Complete. `npm run verify` passes locally: lint, formatting, 62 frontend tests, 2 backend integration tests, production build budgets, and 10 browser checks. Real-backend journeys prove navigation/refresh/restart persistence and safe recovery after rejected saves or lost responses. GitHub Actions and report artifacts are configured; hosted CI confirmation awaits the first push/run. Startup, architecture, reset, diagnostics, limitations, and real API migration are documented in `README.md` and `docs/real-api-migration.md`.

**Work:** Add focused unit tests for validation and state transitions, API integration checks for durable writes and invalid requests, and end-to-end tests for inbox → details → log activity → refresh. Exercise empty data, unknown leads, read failures, save failures, and safe retries. Add CI for build, lint, and automated checks, plus a README covering architecture, startup, database reset, diagnostics, limitations, and migration to a real API.

**Acceptance criteria:** Required checks pass in CI. The main user journey proves persistence through refresh, and an integration check proves persistence through server restart. Failure cases provide recovery without losing entered notes. A new developer can run and verify the demo using the README.

**Dependencies:** Tickets 1–8.

### 10. Bugfix: temporarily hide unreliable lead status UI

**Problem:** Lead status is not working reliably. Temporarily hide its display and filter selection until the underlying behavior is corrected and verified.

**Status:** Complete as a temporary UI workaround. Status badges are hidden in inbox cards and lead details, and the status dropdown is hidden. The underlying status issue remains unresolved.

**Work:** Hide status badges and the status filter from visual display and keyboard/screen-reader navigation. Reflow the remaining search and page-size controls. Preserve existing status data and API behavior for future restoration. Update browser checks to avoid interacting with the hidden dropdown; exercise API filtering through URL parameters where needed.

**Acceptance criteria:** Users see no lead status badge in the inbox or details and cannot select the status filter. Hidden controls receive no keyboard focus. Search, page-size selection, pagination, lead navigation, and activity logging continue to work on desktop and narrow screens. Existing status data is retained. Restore the status UI only after a separate fix verifies the underlying behavior.

**Verification:** Unit tests, backend checks, lint, formatting, production build, and browser/accessibility checks pass. The performance check passes using URL-based filtering instead of the hidden dropdown.

**Dependencies:** Tickets 4–7 and 9.

### AI Collaboration Narrative
- **Guidance strategy:** How the developer translated the requirements into small implementation tickets, provided acceptance criteria, and guided architectural choices and repository conventions. Include the Angular frontend, persisted mock API, component file structure, shared models, and environment-controlled diagnostics.
- **AI as a coworker across roles:** Describe how the developer used role-based discussions with AI to define related work, while retaining responsibility for scope, decisions, and acceptance. These are collaboration perspectives, not a claim that separate people or AI agents participated.
  - **BA/PO perspective:** Clarify salespeople's needs, map the inbox-to-follow-up journey, define scope and priorities, and split requirements into tickets with testable acceptance criteria. Explain how the developer reviewed the proposed work against the original business goal.
  - **QA perspective:** Identify normal flows, edge cases, and failure scenarios; turn acceptance criteria into unit, API, and browser checks; and use findings to define corrective work. Examples include pagination mismatches, unknown leads, lost save responses, retained notes, and duplicate prevention.
  - **Tech Lead perspective:** Discuss architecture and implementation tradeoffs, define component/service/state boundaries and shared models, and identify work for scalability, reliability, accessibility, performance, and observability. Explain how the developer refined conventions such as separate component files, lifecycle initialization, and environment-controlled logging.
  - **Connecting the roles:** Show how business requirements informed technical tasks, QA findings fed back into ticket refinement, and the developer evaluated AI suggestions before accepting changes. Use examples supported by the project history rather than inventing role-specific conversations.
- **Verification and refinement:** How generated changes were reviewed against requirements and tested before acceptance. Describe concrete refinements, such as correcting the page-size/API mismatch, retaining activity submission IDs on retries, and fixing accessibility contrast and focus issues.
- **Final code quality:** How strict typing, service/state boundaries, linting, formatting, unit tests, API integration tests, browser journeys, accessibility checks, performance measurements, and build budgets supported the final result. Distinguish local verification from hosted CI results and state remaining review limits.

**Acceptance criteria:** The README contains the named section with specific examples from this project. It accurately describes the collaboration and verification evidence, identifies developer decisions and AI assistance, and avoids claiming reviews or CI runs that did not occur. The narrative should be reviewed by the developer to ensure it reflects their own experience.

### Core business logic test suite

Maintain a repeatable suite that validates observable business behavior:

- **Lead discovery:** Pagination bounds and total counts, search/status filtering, newest-first sorting, safe query defaults, and cancellation of stale requests.
- **Lead details and history:** Correct selected-lead association, unknown-lead handling, empty histories, chronological ordering, and deterministic timestamp ties.
- **Activity validation:** Required supported activity type, nonblank trimmed notes, the 2000-character limit, and valid lead references.
- **Saving and retries:** Duplicate-submit prevention, stable submission IDs for unchanged retries, duplicate conflict reconciliation, retained input on failure, and timeline updates/form reset only after confirmed success.
- **Persistence:** Saved activities survive navigation, browser refresh, and an API restart; normal startup preserves data, and reset restores the seed only when explicitly invoked.

Use focused unit/state tests for validation and transitions, HTTP integration tests for API rules and durable storage, and real-backend browser tests for the complete inbox-to-save journey and failure recovery. Isolate test data from the developer's working database.

**Acceptance criteria:** Tests assert expected results and failure behavior rather than merely mirroring implementation. `npm test` runs the unit/API suites, `npm run test:e2e` runs browser checks, and `npm run verify` runs the full validation pipeline. CI executes these checks and retains browser failure reports. Document coverage and any gaps in the README; verify the hosted CI outcome once a run is available.

## Definition of done

- All three core requirements work together: lead inbox, complete lead details with chronological history, and persisted follow-up logging.
- The experience supports responsive layouts, keyboard access, explicit loading/error states, and recovery from failed saves.
- Typed boundaries, feature organization, pagination, safe mutation handling, and sanitized diagnostics address maintainability, scalability, performance, reliability, and observability.
- Build, lint, relevant automated tests, and documented manual checks pass; mock-environment limitations are clear.
