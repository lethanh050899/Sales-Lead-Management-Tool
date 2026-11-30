# Planned user experience sequence

This sequence describes the workflow in [plan.md](../plan.md). The inbox, feature state, HTTP services, lead details/history, and persisted activity form are implemented; full diagnostics remain planned.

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
