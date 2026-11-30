# Sales lead workflow

Inbox loading and the mock API are implemented. Details and activity form screens are planned.

```mermaid
flowchart TD
    A[Open Angular app] --> B[Lead inbox]
    B --> C[GET paginated leads via typed HTTP service]
    C --> D[Mock API]
    D --> E[(Local db.json)]
    E --> F[Display newest leads]
    D -->|Read failure| G[Error and retry]
    G --> B
    F --> H[Select lead - planned UI]
    H --> I[GET lead and chronological activities]
    I --> J[Show details and timeline]
    J --> K[Enter activity - planned UI]
    K --> L{Valid form?}
    L -->|No| K
    L -->|Yes| M[POST activity with stable submission ID]
    M --> N{API validation}
    N -->|Invalid| O[Show error and retain input]
    O --> K
    N -->|Duplicate ID| P[Read existing activity and reconcile]
    N -->|Valid| Q[Assign timestamp and salesperson]
    Q --> R[Persist activity to db.json]
    R --> S[Update timeline and clear form]
    P --> S
    S --> T[Refresh or reopen lead]
    T --> I
```

```mermaid
flowchart LR
    UI[Angular :4200] -->|/api| Proxy[Development proxy]
    Proxy --> API[JSON Server :3000]
    API --> DB[(backend/db.json)]
    Seed[seed.json] -->|First start or explicit reset| DB
    API --> Logs[Request timing and status logs]
```
