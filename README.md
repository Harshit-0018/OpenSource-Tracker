# OpenSource Tracker

A private dashboard for public GitHub contributions. Review your current task, inspect CI, open the original discussion and keep a technical journal. The GSoC planner stores your own research and deadlines. It does not generate proposals or write to GitHub.

## Run locally

Use Node.js 24 and npm. Start with no credentials for the fictional demo.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:3000. Demo notes stay in that browser. Once OAuth is configured, choose **Connect GitHub** to load your own account. Demo notes never migrate into a connected account.

## Configure a personal installation

1. Create a Supabase project. Run `supabase/migrations/001_tracker.sql` once in the SQL editor. This enables row-level security and denies access to browser roles. The server uses PostgREST with the legacy service_role JWT. Keep this powerful key server-side.
2. Copy `.env.example` to `.env.local`. Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Set APP_URL to the exact origin with no trailing slash. Set ALLOWED_LOGIN to your GitHub login to restrict access. Leaving it blank permits any GitHub user to create a separate workspace.
3. Run `openssl rand -hex 32` and save the result as ENCRYPTION_KEY in your private environment. Keep a secure backup. Tokens use AES-256-GCM. To rotate this key, clear credentials and session_hash for all rows first and reconnect.
4. Under GitHub developer settings register a dedicated OAuth App with your origin as homepage and `http://localhost:3000/api/callback` as the local callback. Set GH_CLIENT_ID and GH_CLIENT_SECRET. No additional scopes are requested. Use separate apps for development and production.
5. Restart the server, sign in, and compare a PR, its checks and reviewer with GitHub. Refresh manually or leave the dashboard visible for 15 minutes. A failed GitHub sync preserves the last snapshot. Only the latest login session for each account stays active.

## Optional Gmail

Create a Google Cloud project, enable Gmail API, configure consent and test users, and register a web OAuth client. Add `http://localhost:3000/api/gmail` as an authorized redirect and set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Use the corresponding HTTPS URL in production. Check Google's verification requirements before sharing a deployment.

Create the Gmail label **OpenSourceTracker** and apply it only to relevant messages. In Settings connect Gmail and sync. Google grants mailbox-wide gmail.readonly access for the search. The server searches only that label for notifications@github.com or summerofcode-noreply@google.com. It requests subject metadata for up to 30 matches, saving a categorized subject, timestamp and link. Bodies and attachments are never requested. Subject classification is approximate and often cannot distinguish approvals or replies. GitHub determines contribution status. Links use Gmail account slot 0.

## Deploy on Vercel

Push this source alone to your own repository. Import the repository as a Next.js project, select Node 24, and use the included build command via npm run build. Set production environment values in Vercel, including APP_URL with the final HTTPS domain. Register the production OAuth callback URLs above, then redeploy. Keep preview environments disconnected or give them separate credentials. Check sign-in, synchronization, notes after reload, export and disconnect with a test account. No cron service is required.

## How to read the dashboard

- Submitted includes non-draft authored PRs, including personal repositories. Merge rate divides merged by submitted. Open excludes drafts. Approval is independent of merge state. Organization counts group external owners, which can include individuals.
- One suggested action appears above the table. Check failures are classified from job names. Investigate ambiguous failures before editing code. Questions use a question mark and recent response order. No automatic follow-ups.
- Under Contributions, scroll across for journal entries. Markdown and CSV include merged PRs and saved journals. Export regularly. Saved notes persist across syncs, and simultaneous edits from different tabs can overwrite one another.
- Removing an organization hides its planning entry. Add its login again to restore it. GitHub history remains intact. Customize default targets in app/model.ts. Participation starts unverified. Check an official 2027 page personally and record the evidence URL before selecting verified. The app validates the domain only.
- Settings can clear stored tokens or delete your database row. Revoke OAuth grants separately at GitHub and Google. Exports and local demo notes remain under your control. Notes, feedback and subjects are private database fields, not end-to-end encrypted.

## Architecture and limits

Next.js App Router, TypeScript, Tailwind and a locally adapted shadcn-style Radix/CVA button. The server route owns sessions, OAuth, PostgREST and synchronization. app/github.ts normalizes GraphQL and app/model.ts contains ranking, statistics and export rules.

The primary data source is GitHub public search, capped at 1,000 per category. Mentions appear in activity. Each result samples the latest 15 comments and reviews, first linked closing issue and up to 40 check contexts. Commit counts and links cover tracked PRs only. Inline threads, standalone commits, private repositories and comprehensive event history are outside the current importer. Large accounts may encounter timeouts or API limits. The feed displays latest activity per item. Sync replaces the cached snapshot. Save journal entries for long-term retention.

## Verification

Run `npm test` for deterministic unit and mocked integration tests. Run `npm run build` for production compilation and type checking. GitHub Actions runs both without secrets. Provider consent, live API compatibility and deployment require separate smoke tests.

MIT licensed. See CONTRIBUTING.md.

## Public GitHub mode

Enter a GitHub login on Overview or bookmark the site with #github=YOUR-LOGIN. No OAuth, database, ChatGPT session or server secret is needed for this mode. The browser remembers the last profile and stores its journal and planner locally. Use a trusted browser profile. The link does not authenticate an account. Other devices do not receive your notes.

Opening the page fetches public data directly from GitHub. While visible it refreshes every 35 minutes. Sync now also runs a refresh. Search covers up to 500 recent authored items, 100 assigned open issues and 100 mentions. Reviews, comments, closing references and check runs are sampled for six active PRs with upstream prioritized. Counts for reviews reflect sampled results only. Anonymous API limits may temporarily delay updates, especially on shared networks. No background monitoring or email access runs in this mode.
