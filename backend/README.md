# Local mock API contract

Run from the repository root:

```sh
npm run setup
npm run dev
```

The combined command starts Angular on port 4200 and JSON Server 0.17.4 on loopback port 3000. Ctrl+C stops both. Start only the API with `npm run start --prefix backend`.

## Records

| Record | Contract |
| --- | --- |
| Lead | String `id`, `customerName`, `email`, `phone`, `vehicleInterest`, `message`, `source`, `status`, and ISO 8601 UTC `receivedAt` |
| Activity | String `id`, `leadId`, `type`, `notes`, server-assigned ISO 8601 UTC `createdAt`, and server-assigned `salespersonName` |

Seed lead statuses are `new`, `contacted`, and `qualified`. Activity types are `call`, `email`, `sms`, `visit`, and `note`. All seed customers are fictional. Examples include an untouched lead, a contacted lead with multiple follow-ups, and a qualified lead.

## Reads

- `GET /health` returns `{ "status": "ok" }`.
- `GET /leads` defaults to page 1, 20 records, sorted by `receivedAt` descending and `id` ascending for ties.
- `_page` must be a positive safe integer. `_limit` must be an integer from 1 to 100. Invalid values return 400. `X-Total-Count` contains the matching total; an exhausted page returns an empty array.
- Example: `/leads?_page=1&_limit=10&status=new&q=Taylor` combines exact status filtering with JSON Server's case-insensitive full-text search across record fields.
- Override sorting using `_sort=receivedAt,id&_order=desc,asc`. Orders correspond to sort fields. Supported JSON Server query syntax also applies to activity reads.
- `GET /leads/:id` returns the full lead, or 404 for an unknown ID.
- `GET /activities?leadId=lead-2` returns that lead's activities, sorted by `createdAt,id` ascending by default. A known lead without activities returns `[]`; an unknown `leadId` returns 404. Pagination is optional for history.
- `GET /activities/:id` retrieves an activity for duplicate-save reconciliation; unknown IDs return 404.

## Activity creation

```http
POST /activities
Content-Type: application/json

{"id":"submission-123","leadId":"lead-1","type":"call","notes":"Called customer"}
```

`id` must be a nonblank string, `leadId` must reference an existing lead, and trimmed notes must contain 1–2000 characters. The API accepts only the documented activity types. It discards extra fields and assigns its own timestamp and `Demo Salesperson` attribution. A successful durable write returns 201 with the saved record.

| Status | Meaning |
| --- | --- |
| 400 | Invalid activity fields, malformed JSON, or invalid pagination |
| 404 | Unknown lead reference or missing record |
| 405 | Unsupported write method or resource; only activity creation is allowed |
| 409 | Activity ID already exists; no additional record is written |

Generate one ID per submission and reuse it on retry. If a response is lost after saving, read `/activities/:id` after a 409 and compare the saved payload before reporting success. Do not replace a conflicting record.

## Persistence and reset

First startup copies `seed.json` to ignored `db.json` only when the working file is absent. Writes go to `db.json`; ordinary startup never resets it. Browser refreshes and API restarts retain activities. Changes to the seed do not overwrite an existing working database.

To intentionally restore the seed, stop the API and run:

```sh
npm run reset --prefix backend
```

Then restart. Reset overwrites local changes. The mock is intended for one local API process, with no authentication or multi-process transactional guarantees.

## Verification

`npm run test:backend` exercises the HTTP API using an isolated temporary database: lead reads, pagination metadata, filtering, sorting, history ordering, unknown references, malformed input, write validation, duplicate protection, repeated reads, restart persistence, unchanged seed data, and explicit reset. It does not reset the developer's working database.
