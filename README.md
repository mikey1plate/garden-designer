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

5. **Email and password (default).** Under **Authentication → Sign In / Providers → Email**, turn **off** "Confirm email" so creating an account signs you in straight away without sending any email. With it off, a forgotten password can't be reset and addresses aren't verified, so turn it back on, with your own email sender, before real users arrive.
6. **Emailed code (optional second way to sign in).** It uses a 6-digit code typed into the app, which works on phones where email links often get used up before you tap them. In **Authentication → Emails → Templates**, edit **both** the **Magic Link** and **Confirm signup** templates (a first-time sign-in uses Confirm signup) and replace the body with:

```html
<h2>Your Garden Designer sign-in code</h2>
<p>Enter this code in the app:</p>
<p style="font-size:24px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
<p>It expires in one hour. If you didn't ask for it, you can ignore this email.</p>
```

Leaving out `{{ .ConfirmationURL }}` means there is no link for a mail app to open in advance. The code length and lifetime are set under **Authentication → Providers → Email** (the app accepts 6 to 10 digits).

Signed-in gardeners get their gardens on every device. When the same garden was edited in two places, the most recent edit wins.

Checks: `npm run lint`, `npm test`, `npm run build` (also run in CI on every push).
