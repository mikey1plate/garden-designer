# garden-designer

A garden and landscape planner. See `garden-designer-brief.md` for the product brief and `garden-designer-plan.md` for the build plan.

## Run the app

The web app lives in `app/` (React + TypeScript + Vite).

```bash
cd app
npm install
npm run dev
```

Gardens save automatically on the device, so the app works without a backend.

### Accounts and sync (optional)

1. Create a Supabase project.
2. In the SQL editor, run `supabase/migrations/0001_plans.sql`. It creates the `plans` table, and each gardener can only read and change their own gardens.
3. Under Authentication, keep email sign-in on and add your app's address (for example `http://localhost:5173`) to the allowed redirect URLs.
4. Copy `app/.env.example` to `app/.env.local` and fill in the project URL and anon key.

Signed-in gardeners get their gardens on every device. When the same garden was edited in two places, the most recent edit wins.

Checks: `npm run lint`, `npm test`, `npm run build` (also run in CI on every push).
