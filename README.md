# garden-designer

A garden and landscape planner. See `garden-designer-brief.md` for the product brief and `garden-designer-plan.md` for the build plan.

## Run the app

The web app lives in `app/` (React + TypeScript + Vite).

```bash
cd app
npm install
npm run dev
```

It runs without a backend; plans then stay on the device. To enable accounts, copy `app/.env.example` to `app/.env.local` and fill in your Supabase project URL and anon key.

Checks: `npm run lint`, `npm test`, `npm run build` (also run in CI on every push).
