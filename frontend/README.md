# frontend

The recruiter UI. Next.js 15 (App Router), React 19, Tailwind, recharts, lucide icons.

Every page is a client component. There is no server-side data fetching and no Next API
route — the browser talks directly to `api-service` with a bearer token. That keeps one
authority for authorisation instead of splitting it across a BFF layer.

## Files

```
frontend/
├── app/
│   ├── layout.tsx                    fonts, global CSS, AuthProvider
│   ├── globals.css                   dark theme tokens, .glass-panel
│   ├── page.tsx                      "/" → redirects by auth state
│   ├── login/page.tsx
│   ├── register/page.tsx
│   ├── dashboard/page.tsx            stats, score distribution, recent jobs
│   ├── jobs/
│   │   ├── page.tsx                  all jobs
│   │   ├── new/page.tsx              create a job
│   │   └── [id]/
│   │       ├── page.tsx              THE MAIN SCREEN: upload, threshold, candidates
│   │       ├── shortlist/page.tsx    threshold → top-N → create → notify
│   │       └── history/page.tsx      past shortlists + delivery status
│   └── candidates/[id]/page.tsx      PDF preview beside the analysis
├── components/
│   ├── AppShell.tsx                  nav + auth guard wrapper
│   ├── Dropzone.tsx                  drag-and-drop file picker
│   └── ui.tsx                        Panel, Button, Field, Alert, pills, Stat…
├── lib/
│   ├── api.ts                        typed client + token storage
│   ├── auth.tsx                      AuthProvider / useAuth
│   ├── types.ts                      mirrors the backend schemas
│   └── format.ts                     dates, bytes, score→colour
├── tailwind.config.ts                ink / accent / sand palette
└── Dockerfile
```

## `lib/` — the foundation

### `lib/types.ts`
TypeScript mirrors of every `api-service` Pydantic schema. **Keep in sync with
`api-service/app/schemas.py`** — this is the contract, and a mismatch here is the most
likely source of a runtime surprise.

### `lib/api.ts`
One typed function per endpoint. Everything routes through `request()`, which:

- attaches the bearer token from `localStorage`,
- sets JSON headers **except** for `FormData` (the browser must set its own multipart
  boundary),
- on **401**, clears the token and redirects to `/login` — so an expired session recovers
  everywhere without per-page handling,
- unwraps FastAPI's `detail` (string or validation array) into a readable message,
- turns a network failure into "Cannot reach the API. Is the backend running?" rather than
  an opaque `TypeError`.

Errors are thrown as `ApiError` with a status, so pages just `catch` and display.

### `lib/auth.tsx`
`AuthProvider` holds the user and exposes `login`, `register`, `logout`.

On mount it calls `/auth/me` rather than trusting the stored token — the token may be
expired, or signed with a previous `JWT_SECRET_KEY`. Until that resolves, `loading` is true
and guards wait, which is what prevents a flash of the login page on refresh.

### `lib/format.ts`
Dates, byte sizes, and the shared score→colour mapping (`scoreTone`, `recommendationTone`)
so a score reads the same everywhere it appears.

## `components/`

### `components/AppShell.tsx`
Wraps every authenticated page: header, nav, and the client-side guard that redirects to
`/login` when there is no user. Add a page to `NAV` to put it in the header.

### `components/Dropzone.tsx`
Drag-and-drop or click-to-browse. `multiple` switches between one file and accumulating
many. Filters non-PDFs client-side and reports what it skipped — the server validates
again by magic bytes, since a client check is a convenience, not a control.

### `components/ui.tsx`
The primitives: `Panel` (frosted card), `Button` (four variants, built-in loading spinner),
`Field`, `Input`, `Textarea`, `Select`, `Alert`, `StatusPill`, `DeliveryPill`, `Stat`,
`EmptyState`, `Spinner`.

`Select` backs the department/location/employment-type pickers on the new-job form: a
dropdown of common values plus an "Other — type manually" option that swaps in a free-text
input, so the list never blocks an unusual title.

## Screens and flow

```
/login  ─┬─► /dashboard ──► /jobs ──► /jobs/new
/register┘        │            │
                  └────────────┴──► /jobs/[id] ─┬─► /jobs/[id]/shortlist ──► notify
                                                ├─► /jobs/[id]/history
                                                └─► /candidates/[id]
```

### `app/page.tsx`
Redirects to `/dashboard` or `/login` once auth resolves.

### `app/dashboard/page.tsx`
Totals, a recharts score-distribution histogram, and recent jobs with their
above-threshold counts.

### `app/jobs/new/page.tsx`
Job details, description as pasted text **or** PDF, and the initial threshold slider.
Department, location and employment type are each a `Select` dropdown of common values with
an "Other — type manually" fallback. Submits as `FormData` because of the optional PDF.

### `app/jobs/[id]/page.tsx` — the main screen
Four things on one page:

1. **Pipeline stats** — total, analysed, above threshold, failed.
2. **Bulk upload** — many PDFs at once; rejections shown with reasons.
3. **Threshold slider** — filters the table **client-side** against already-loaded scores,
   so dragging is instant. It is a live what-if until you press *Save as the job default*.
   `thresholdTouched` prevents a background poll from resetting the slider mid-drag.
4. **Candidate table** — rank, name, role, score, recommendation, status, actions.
   Qualifying rows are tinted. Failed rows show the reason inline, so an unreadable PDF
   explains itself. A completed row with no extracted email shows **"No email found"**
   instead — that candidate can still qualify but will be excluded from any shortlist. A row
   where Gemini didn't run (`llm_available: false`) shows **"AI review unavailable"** instead,
   since its score reflects semantic and skill matching only.

Two extra actions sit alongside the table: **Retag** re-buckets every recommendation against
the current threshold without rescoring (fast, use after moving the slider), and
**Re-analyse all** re-queues every candidate for a full rescore.

**Polling** runs only while `pending + processing > 0` and stops once everything settles.

### `app/jobs/[id]/shortlist/page.tsx`
Four numbered steps, mirroring the two separate decisions:

1. **Quality bar** — who is qualified?
2. **Interview capacity** — optional top-N.
3. **Save** — snapshots the selection.
4. **Notify** — editable subject and body with `{{placeholders}}`.

The preview call is debounced 250 ms so dragging the slider doesn't fire a request per step.

The **left behind** stat is the point of the screen: qualified candidates excluded by the
top-N limit. A separate, always-distinct count — **excluded by missing email** — covers
qualified candidates dropped before the cut because there's no address to notify; they never
consume a slot, so they don't count as "left behind" either.

### `app/jobs/[id]/history/page.tsx`
Past shortlists with the scores **as they stood at selection**, plus per-recipient delivery
status. Polls while any delivery is pending. Each entry has its own **Notify** button to
send or retry that one recipient, alongside "Notify all" for the whole batch.

### `app/candidates/[id]/page.tsx`
Split view: the rendered PDF beside the analysis.

The preview is an `<iframe>`, and an iframe request cannot carry an `Authorization` header —
so the page first fetches a short-lived, candidate-scoped token from
`/candidates/{id}/file-token`, then points the iframe at
`/candidates/{id}/file?token=…`.

Alongside it: extracted contact details, the overall score with its three-signal breakdown
(semantic / skills / AI), summary, category chart, matching and missing skills, strengths
and weaknesses, and the full analysis history when a candidate has been re-analysed.

When `evaluation.llm_available` is `false`, a warning panel explains that Gemini couldn't be
reached and the score reflects semantic and skill matching only — the same signal shown as
the terser "AI review unavailable" pill on the job's candidate table.

## Styling

Dark theme. Tokens in `globals.css`, palette in `tailwind.config.ts`:

| Token | Use |
|---|---|
| `ink-950/900/800` | Backgrounds |
| `accent-500/600/100` | Primary actions, qualifying candidates |
| `sand-500` | Warnings, "left behind" |
| `emerald` / `rose` | Success / failure |
| `.glass-panel` | Frosted card surface, used by `Panel` |

Fonts: Space Grotesk (`font-display`) for headings, Manrope (`font-body`) for text.

Score colours come from `scoreTone()` — don't hand-roll thresholds in a component, or the
same score will read differently on two screens.

## Local development

```bash
docker compose -f docker-compose.dev.yml up frontend
```

Or on the host:

```bash
npm install
npm run dev
```

Checks:

```bash
npx tsc --noEmit     # types
npm run lint
npm run build        # production build
```

## Configuration

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | API origin the **browser** calls. **Baked in at build time**, not read at runtime. |
| `API_INTERNAL_URL` | API origin the **Next.js server** rewrites `/api/:path*` to (`next.config.ts`). Defaults to `http://localhost:8000`. |

Because `NEXT_PUBLIC_API_BASE_URL` is compiled into the bundle, the production `Dockerfile`
takes it as a build `ARG`. Changing it requires a rebuild, not a restart.

If you change the frontend's port, change **`FRONTEND_ORIGIN`** too — otherwise CORS on
`api-service` will reject the browser's requests.

## Gotchas

- **`EACCES` on `.next`** — created as root by an earlier container run:
  `sudo rm -rf .next`. The dev compose mounts an anonymous volume there to prevent it
  recurring.
- **Everything is `"use client"`** — pages read `localStorage` and hold state. Adding a
  server component means finding another way to authenticate the request.
- **Session in `localStorage`** — deliberate, and it means XSS would expose the token. An
  httpOnly cookie would be stronger; it needs CSRF protection and a same-site story for the
  cross-origin API, which is why it isn't here yet.
