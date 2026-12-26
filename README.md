I built this because I couldn’t keep track of my PR history, comments, and merges while working on several issues at once. OpenSource Tracker started as a personal project to keep my contribution records in one place.

# OpenSource Tracker

[**Open the dashboard**](https://open-source-tracker-nu.vercel.app/) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Run locally](#run-locally) · [Contribute](CONTRIBUTING.md)

[![CI](https://github.com/Harshit-0018/OpenSource-Tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Harshit-0018/OpenSource-Tracker/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## What I kept losing track of

- **Where did the maintainer reply?** I’d remember the discussion but have to reopen the issue, the PR and several notifications to find the exact comment.
- **Whose turn was it?** Some PRs needed a change from me. Others were waiting for review. Both looked like open work when I scanned the list.
- **Did it actually merge upstream?** An approval, a draft in my fork and a merge into the project’s default branch meant very different things for my record.
- **What did I test?** By the time I wanted to describe a contribution on my résumé, I could find the patch more easily than I could remember how I verified it.
- **What should I work on today?** I wanted to keep several conversations open while focusing on one contribution at a time.

Now I start with the suggested action, follow the link back to GitHub and write down what I changed while it’s still fresh. I can export that journal as Markdown or CSV when I’m preparing for GSoC or updating my résumé.

## Screenshots

These screenshots show the deployed website in **demo mode**. The contributions are fictional. To see your own public activity, [open the dashboard](https://open-source-tracker-nu.vercel.app/), enter your GitHub username and select **Track live GitHub**.

### Overview

The top action tells me where to start. The cards separate submitted PRs, approvals and merges so I can see what’s still in progress.

![Light dashboard with summary cards, one suggested action and recent contributions](docs/images/overview.png)

### Contributions

I can narrow the list by repository, status or date, then scroll across to the linked issue, discussion and journal.

![Dark contribution log with search, date filters, checks and review decisions](docs/images/contributions.png)

### GSoC preparation

I keep mentor names, warm-up tasks, deadlines and policy links beside the relevant contributions. Participation starts as **Unverified**. I check the official program page myself, and I write my own proposal.

![GSoC tracker with an expanded organization and preparation notes](docs/images/planner.png)

## Architecture

The same Next.js interface supports three ways to use the tracker. The public website works without a server-side account. A self-hosted installation can add private storage and optional email notifications.

| Mode | Data source | Where notes live | Refresh |
| --- | --- | --- | --- |
| Demo | Fictional examples | Current browser | Static |
| Public GitHub | GitHub REST API, called directly from the browser | Current browser, per username | On load, manually and every 35 minutes while visible |
| Connected | GitHub OAuth and GraphQL through Next.js | Supabase PostgreSQL | On sign-in when stale, manually and every 15 minutes while visible |

```mermaid
flowchart TD
  UI[Next.js dashboard] -->|Public profile| REST[GitHub REST API]
  UI -->|Demo and public notes| Local[Browser storage]
  UI -->|Connected session| API[Next.js route handlers]
  API -->|OAuth| GH[GitHub GraphQL API]
  API -->|Optional read-only access| Mail[Gmail metadata]
  API -->|PostgREST| DB[(Supabase PostgreSQL)]
```

### How a contribution becomes a next action

1. **Collect.** [Public REST](app/public.ts) and [connected GraphQL](app/github.ts) collect authored work, assignments and mentions. The importer uses the GitHub URL to avoid counting the same item twice.
2. **Interpret.** The importer separates review decisions from merge state, distinguishes bots from people and checks the target branch. It uses check names to classify failures, so an ambiguous failure still needs inspection.
3. **Prioritize.** [The ranking rules](app/model.ts) put requested changes and failing tests ahead of pending reviews. An assigned issue with a linked active PR doesn’t become a second task. Personal repositories stay out of the suggested queue.
4. **Display.** [The dashboard](app/page.tsx) renders the queue, filters, journal and planner with React, TypeScript, Tailwind CSS and a Radix/CVA button. GitHub remains the source of truth. The tracker never posts comments, opens PRs or merges changes.

### Coverage and limits

Public mode searches up to 500 recent authored items, 100 open assignments and 100 mentions. It samples reviews, comments and checks for up to six active PRs, prioritizing upstream work. Anonymous GitHub rate limits can delay refreshes. A dash means a value is unavailable or doesn’t apply.

Connected mode searches up to 1,000 results per category and samples the latest 15 comments and reviews, one closing issue and up to 40 check contexts per PR. Neither mode provides a complete archive of inline threads, standalone commits or private repositories. Closing the browser stops browser polling. The owner can enable scheduled server refreshes below.

A public profile link identifies a username only. Anyone using the same browser profile can read locally saved notes. Export your journal before clearing browser storage.

## Run locally

Use Node.js 24 and npm. Start with no credentials for the fictional demo.

```sh
git clone https://github.com/Harshit-0018/OpenSource-Tracker.git
cd OpenSource-Tracker
npm ci
npm test
npm run dev
```

Open http://localhost:3000. Demo notes stay in that browser. Once OAuth is configured, choose **Connect GitHub** to load your own account. Demo notes never migrate into a connected account.

## Cloud setup

For the hosted project, set APP_URL to `https://open-source-tracker-nu.vercel.app`. Add the production callbacks `/api/callback` for GitHub and `/api/gmail` for Google to that origin. Keep all credentials in the Vercel production environment.

- Run both SQL migrations in order. Existing installations need only 002. Sign in again after upgrading. Use the same GitHub account on each device. Public notes remain local. Reload before editing on another device. A stale save is rejected to protect newer changes.
- Set ALLOWED_LOGIN to the owner's GitHub login. Generate a separate CRON_SECRET with `openssl rand -hex 32`. Deploy vercel.json to schedule the owner account at 01:00 UTC daily (around 06:30 IST). The job authenticates with a bearer secret and refreshes GitHub plus connected Gmail while the browser is closed. Check Settings for the last successful background GitHub update and any Gmail warning. A disconnected account is skipped.
- In Settings, connect GitHub first and then Gmail after configuring Google and the notification label. Disconnecting GitHub signs out every device and stops background updates. Stored notes survive until account deletion.

### Configure a personal installation

1. Create a Supabase project. Run `supabase/migrations/001_tracker.sql` once in the SQL editor. This enables row-level security and denies access to browser roles. The server uses PostgREST with the legacy service_role JWT. Keep this powerful key server-side.
2. Copy `.env.example` to `.env.local`. Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Set APP_URL to the exact origin with no trailing slash. Set ALLOWED_LOGIN to your GitHub login to restrict access. Leaving it blank permits any GitHub user to create a separate workspace.
3. Run `openssl rand -hex 32` and save the result as ENCRYPTION_KEY in your private environment. Keep a secure backup. Tokens use AES-256-GCM. To rotate this key, clear credentials and session_hash for all rows first and reconnect.
4. Under GitHub developer settings register a dedicated OAuth App with your origin as homepage and `http://localhost:3000/api/callback` as the local callback. Set GH_CLIENT_ID and GH_CLIENT_SECRET. No additional scopes are requested. Use separate apps for development and production.
5. Restart the server, sign in, and compare a PR, its checks and reviewer with GitHub. Refresh manually or leave the dashboard visible for 15 minutes. A failed GitHub sync preserves the last snapshot. Sessions expire after 30 days.

## Optional Gmail

Create a Google Cloud project, enable Gmail API, configure consent and test users, and register a web OAuth client. Add `http://localhost:3000/api/gmail` as an authorized redirect and set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Use the corresponding HTTPS URL in production. Check Google's verification requirements before sharing a deployment.

Create the Gmail label **OpenSourceTracker** and apply it only to relevant messages. In Settings connect Gmail and sync. Google grants mailbox-wide gmail.readonly access for the search. The server searches only that label for notifications@github.com or summerofcode-noreply@google.com. It requests subject metadata for up to 30 matches, saving a categorized subject, timestamp and link. Bodies and attachments are never requested. Subject classification is approximate and often cannot distinguish approvals or replies. GitHub determines contribution status. Links use Gmail account slot 0.

## Deploy on Vercel

Push this source alone to your own repository. Import the repository as a Next.js project, select Node 24, and use the included build command via npm run build. Set production environment values in Vercel, including APP_URL with the final HTTPS domain. Register the production OAuth callback URLs above, then redeploy. Keep preview environments disconnected or give them separate credentials. Check sign-in, synchronization, notes after reload, export and disconnect with a test account. Vercel runs the daily job when configured.

## How to read the dashboard

- Submitted includes non-draft authored PRs, including personal repositories. Merge rate divides merged by submitted. Open excludes drafts. Approval is independent of merge state. Organization counts group external owners, which can include individuals.
- One suggested action appears above the table. Check failures are classified from job names. Investigate ambiguous failures before editing code. Questions use a question mark and recent response order. No automatic follow-ups.
- Under Contributions, scroll across for journal entries. Markdown and CSV include merged PRs and saved journals. Export regularly. Saved notes persist across syncs, and conflicting edits require a reload.
- Removing an organization hides its planning entry. Add its login again to restore it. GitHub history remains intact. Customize default targets in app/model.ts. Participation starts unverified. Check an official 2027 page personally and record the evidence URL before selecting verified. The app validates the domain only.
- Settings can clear stored tokens or delete your database row. Revoke OAuth grants separately at GitHub and Google. Exports and local demo notes remain under your control. Notes, feedback and subjects are private database fields, not end-to-end encrypted.

## Verification

Run `npm test` for deterministic unit and mocked integration tests. Run `npm run build` for production compilation and type checking. GitHub Actions runs both without secrets. Provider consent, live API compatibility and deployment require separate smoke tests.

MIT licensed. See CONTRIBUTING.md.

