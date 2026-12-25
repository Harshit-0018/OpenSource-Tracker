import { checks, type Row } from "./model.ts";
export const username = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;
async function get(path: string) {
  const res = await fetch("https://api.github.com/" + path, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(16000),
  });
  if (!res.ok) throw Error("GitHub " + res.status);
  return res.json();
}
export async function publicSync(login: string) {
  if (!username.test(login)) throw Error("Invalid username");
  const rows = new Map<string, Row>();
  let partial = false,
    limited = false;
  for (const kind of ["author", "assignee", "mentions"]) {
    for (let page = 1; page <= (kind === "author" ? 5 : 1); page++) {
      const q =
        kind + ":" + login + (kind === "assignee" ? " is:issue is:open" : "");
      const result = await get(
        "search/issues?q=" +
          encodeURIComponent(q) +
          "&per_page=100&page=" +
          page +
          "&sort=updated",
      );
      if (result.incomplete_results) partial = true;
      for (const x of result.items) {
        const url = x.html_url,
          repo = url.split("/").slice(3, 5).join("/");
        if (rows.has(url)) continue;
        rows.set(url, {
          url,
          repo,
          date: x.updated_at,
          title: x.title,
          pr: !!x.pull_request,
          personal: repo.split("/")[0].toLowerCase() === login.toLowerCase(),
          assigned: x.assignees?.some(
            (a: any) => a.login.toLowerCase() === login.toLowerCase(),
          ),
          mentioned: kind === "mentions",
          status: x.pull_request?.merged_at
            ? "Merged"
            : x.state === "closed"
              ? "Closed"
              : x.draft
                ? "Draft"
                : "Open",
        });
      }
      if (page * 100 >= result.total_count) break;
      if (page === (kind === "author" ? 5 : 1)) limited = true;
    }
  }
  const list = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
  const active = list
    .filter((r) => !r.mentioned && r.pr && ["Open", "Draft"].includes(r.status))
    .sort((a, b) => Number(a.personal) - Number(b.personal));
  if (active.length > 6) partial = true;
  for (let i = 0; i < Math.min(active.length, 6); i += 2)
    await Promise.all(
      active.slice(i, i + 2).map(async (r) => {
        const number = r.url.split("/").pop(),
          root = "repos/" + r.repo,
          pr = root + "/pulls/" + number;
        const optional = async (path: string) =>
          get(path).catch(() => {
            partial = true;
            return null;
          });
        const [p, reviews, comments] = await Promise.all([
          optional(pr),
          optional(pr + "/reviews?per_page=100"),
          optional(root + "/issues/" + number + "/comments?per_page=100"),
        ]);
        if (p) {
          r.branch =
            p.base.ref +
            (p.base.ref === p.base.repo?.default_branch ? " (default)" : "");
          r.fork = p.base.repo?.fork;
          r.commits = p.commits;
          const match = p.body?.match(
            /\b(?:fix(?:es|ed)?|clos(?:e|es|ed)|resolv(?:e|es|ed))\s+#(\d+)/i,
          );
          if (match) {
            r.issue = "https://github.com/" + r.repo + "/issues/" + match[1];
            r.problem = rows.get(r.issue)?.title || "";
          }
          const runs = await optional(
            root + "/commits/" + p.head.sha + "/check-runs?per_page=100",
          );
          if (runs?.total_count) {
            const failed = runs.check_runs.filter((c: any) =>
              ["failure", "timed_out", "action_required"].includes(
                c.conclusion,
              ),
            );
            r.ci = failed.length
              ? checks(
                  "FAILURE",
                  failed.map((c: any) => c.name),
                )
              : runs.check_runs.some((c: any) => !c.conclusion)
                ? "Running"
                : runs.check_runs.every((c: any) =>
                      ["success", "neutral", "skipped"].includes(c.conclusion),
                    )
                  ? "Passed"
                  : "Incomplete";
          }
        }
        if (reviews && reviews.length < 100) {
          const decisions = new Map();
          for (const e of reviews)
            if (
              e.user?.type === "User" &&
              ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(e.state)
            )
              decisions.set(e.user.login, e);
          const latest =
            [...decisions.values()].find(
              (e) => e.state === "CHANGES_REQUESTED",
            ) || [...decisions.values()].find((e) => e.state === "APPROVED");
          r.review =
            latest?.state === "CHANGES_REQUESTED"
              ? "Changes requested"
              : latest
                ? "Approved"
                : "Pending";
          r.who = latest?.user.login;
        } else partial = true;
        const events = [...(reviews || []), ...(comments || [])].sort((a, b) =>
          (b.submitted_at || b.created_at || "").localeCompare(
            a.submitted_at || a.created_at || "",
          ),
        );
        r.bot = events.find((e) => e.user?.type === "Bot")?.html_url;
        const m = events.find(
          (e) =>
            e.body &&
            e.user?.type === "User" &&
            e.user.login.toLowerCase() !== login.toLowerCase() &&
            ["MEMBER", "OWNER", "COLLABORATOR"].includes(e.author_association),
        );
        if (m) {
          r.feedback = m.user.login + " · " + m.body.slice(0, 220);
          r.discussion = m.html_url;
          r.question =
            m.body.includes("?") &&
            !events
              .slice(0, events.indexOf(m))
              .some((e) => e.user?.login.toLowerCase() === login.toLowerCase());
        }
      }),
    );
  return {
    rows: list,
    sync: new Date().toISOString(),
    warning:
      (limited ? "Search capped. " : "") +
      (partial ? "Some GitHub details unavailable." : ""),
  };
}
