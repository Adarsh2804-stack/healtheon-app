# HealtheonAI — frontend (standalone)

This is the HealtheonAI web app, front end only. There is **no server and no backend**:
all the sample data lives in the browser (`src/demo`), and nothing is sent over the network.

**Ask Healtheon** (header button, or Ctrl+J) is a ChatGPT-style assistant on every page: say what
you want done and the right AI teammate does it, asking before anything changes. The header
search finds any record by ID, patient name or MRN across every teammate.

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with a demo account:

- Email: `superadmin@healtheon.ai`
- Password: `Demo@123`

Every user on the Users page can sign in with the same password; what they see follows
their role.

## Build a static site

```bash
npm run build
```

This writes a static site to `dist/`. Upload it to any web server or static host; no special
routing rules are needed. To try it locally:

```bash
npm run preview
```

## Demo users (password `Demo@123` for all)

| Email | Sees |
|---|---|
| superadmin@healtheon.ai | Admin dashboard (users, branches, integrations, activity), every page |
| receptionist@healtheon.ai | EVA only |
| coding@healtheon.ai | Cody only |
| priorauth@healtheon.ai | Ari only |
| claims@healtheon.ai | Clara only |
| paymentposting@healtheon.ai | Remy (remittance) only |
| denials@healtheon.ai | Victor only |
| intelligence@healtheon.ai | Revenue Intelligence + RCM Pipeline, read-only, own dashboard |
| biller@healtheon.ai, coder@healtheon.ai, patientaccess@healtheon.ai | Several teammates: combined dashboard |

There is no sign-up: an administrator invites people and gives them a role and a branch.

## Where things are

- `src/styles/tokens.css`, `src/index.css`, `tailwind.config.ts` — theme (royal blue, Poppins)
- `src/components/layout` — sidebar, header, page frame
- `src/components/common/Pager.tsx`, `SubTabs.tsx` — pagination and sub-tabs used on every page
- `src/admin` — users, roles and permissions (`data.ts`, `store.ts`), dashboards (`pages/Overview.tsx`)
- `src/tasks/todo.ts` — Tasks: built from the records waiting on a person, per role
- `src/assistant` — Ask Healtheon, global search, and the access guardrails (`guard.ts`)
- `src/demo` — the demo data layer: `registry.ts` (routes and helpers), `localApi.ts` (plugs into
  the app's HTTP clients), `routes/*.ts` (demo data per area). Each teammate's records also live
  in its own store (`src/eva`, `src/cody`, `src/ari`, `src/clara`, `src/remy`, `src/victor`).

## Connecting a real backend

Everything the screens need comes from the `src/api` clients and the teammate stores listed above.
Point the clients at the real API (remove the `demoAdapter` in `src/api/client.ts`, `ariClient.ts`, `authClient.ts` and `victorClient.ts`) and replace the
store functions (`list`, `statusOf`, and the actions such as approve or send) with API calls. The
screens and the permission checks (`useMe().can`) stay as they are.

Admin settings, users and each teammate's records are kept in the browser's local
storage, so changes survive a reload in the demo.
