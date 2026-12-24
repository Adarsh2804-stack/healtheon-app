# HealtheonAI

Everything in one repository.

| Folder | What it is |
|---|---|
| `source-code/` | The full source code (React + TypeScript + Vite). See [source-code/README.md](source-code/README.md). |
| `website/` | The same app already built. Upload everything inside this folder to any static host. |
| `documents/` | Product Requirements, UI V2 flows and Roadmap. |

## Run the source

Needs Node.js 20 or newer.

```bash
cd source-code
npm install
npm run dev
```

Then open http://localhost:3000. `npm run build` makes a new website in `source-code/dist`.

Sign in: `superadmin@healtheon.ai`, password `Demo@123`.

Front end only, with demo data. There is no backend; the developer connects it.
`node_modules` is left out on purpose: `npm install` downloads it.
