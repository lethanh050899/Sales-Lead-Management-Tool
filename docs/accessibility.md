# Accessibility and responsive verification

## Implemented behavior

- A keyboard-visible skip link moves focus directly to the main landmark.
- Route changes between inbox and details focus the page heading. Search/filter query changes keep focus in the active control.
- Interactive controls have visible focus outlines; buttons and form controls have a minimum height of 44 CSS pixels.
- Inputs have associated visible labels. Validation errors are linked with `aria-describedby` and invalid fields expose `aria-invalid`. Submitting invalid activity data focuses the first invalid field.
- Loading and result states use status announcements; failed requests use alerts. The activity form has a persistent polite live region for saving and success feedback.
- Lead badges include readable status labels as well as distinct colors. Secondary text uses a darker slate color after the initial browser audit found insufficient contrast on the page background.
- Cards, filters, contact fields, and timeline entries wrap into a single column on narrow screens. Long notes wrap while preserving line breaks.

## Run browser checks

After installing dependencies, run from the repository root:

```sh
cd frontend
npx playwright install chromium
npm run test:a11y
```

Playwright starts a separate Angular server on port 4300 and stops it afterward. Leave that port free. API requests are intercepted with fictional fixtures, so the tests do not modify `backend/db.json` or need a running backend. Traces are retained on failure. Screenshots are written to ignored `frontend/test-results`.

The checks use Chromium and axe-core with WCAG 2 A/AA, 2.1 AA, and 2.2 AA rules. At 1280px and 320px they test keyboard navigation through skip link, search, lead selection, activity type, notes, and save. They verify route focus, visible keyboard outline, saved feedback, timeline update, refresh, and absence of horizontal overflow. Additional scans cover no matches, unknown leads, invalid forms, and failed saves with retained notes.

## Review result

The browser checks pass with zero axe violations in the tested states. Manual visual inspection of the desktop and 320px details screenshots confirmed readable labels, wrapping contact information, form hints, success feedback, and chronological timeline entries without clipping or overlap. The 320px viewport also exercises the reflow width expected when a 1280px desktop viewport is zoomed to 400 percent; actual browser zoom and other browser engines were not separately tested.

Automated audits and visual inspection do not verify speech output. A live screen-reader review with NVDA or VoiceOver remains useful before release; no claim of full accessibility certification is made.
