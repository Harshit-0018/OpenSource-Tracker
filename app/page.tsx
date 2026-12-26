"use client";
import { publicSync, username } from "./public";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  GitPullRequest,
  Building2,
  GraduationCap,
  Bell,
  Settings,
  RefreshCw,
  Moon,
  Sun,
  GitMerge,
  ArrowUpRight,
  Search,
  GitBranch,
  CheckCircle2,
  Clock,
  MessageSquare,
  Target,
  Percent,
  ArrowRight,
  PanelLeft,
  Activity,
} from "lucide-react";
import { Button } from "../components/ui/button";
import {
  type Data,
  type Row,
  targets,
  repos,
  idea,
  stats,
  priorities,
  org,
  action,
  exportRows,
} from "./model";
const pages = [
  "Overview",
  "Contributions",
  "Organizations",
  "GSoC Tracker",
  "Notifications",
  "Settings",
];
const icons = [
  LayoutDashboard,
  GitPullRequest,
  Building2,
  GraduationCap,
  Bell,
  Settings,
];
const historyFields = [
  "Problem solved",
  "Solution implemented",
  "Technologies",
  "Technical learning",
  "Testing performed",
  "Maintainer feedback",
  "Resume achievement",
];
const fields = [
  "Project idea",
  "Mentors",
  "Warm-up tasks",
  "Requirements",
  "AI usage policy",
  "Proposal progress (%)",
  "Deadline",
  "Official evidence URL",
  "Useful links",
  "Personal notes",
];
const demo: Data = {
  login: "demo",
  notes: {},
  rows: [
    "atlas/engine",
    "studio/web",
    "orchid/docs",
    "studio/cli",
    "atlas/ui",
    "atlas/engine",
  ].map((repo, i) => ({
    repo,
    url: "https://github.com/example/sample/pull/" + (120 - i),
    pr: i !== 3,
    assigned: i === 3,
    title: [
      "Handle missing import fields",
      "Improve keyboard navigation",
      "Document local setup",
      "Add JSON export",
      "Fix menu alignment",
      "Cache query results",
    ][i],
    date: "2026-12-2" + (5 - i),
    review: ["Changes requested", "Pending", "Approved", "", "Approved", ""][i],
    status: ["Open", "Open", "Merged", "Open", "Merged", "Draft"][i],
    ci: i === 3 ? "—" : "Passed",
    who: i === 0 ? "sample-reviewer" : "",
    feedback: i === 0 ? "Please add an empty file test." : "",
  })),
};
const day = (d?: string) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const num = (url: string) => "#" + url.split("/").pop();
const unique = (a: string[]) => Array.from(new Set(a)).sort();
function badge(s = "—") {
  return (
    <span
      className={
        "tag " +
        (/Merged/.test(s)
          ? "purple"
          : /Approved|Passed|Open/.test(s)
            ? "green"
            : /failed|Changes/.test(s)
              ? "red"
              : /Pending/.test(s)
                ? "amber"
                : "")
      }
    >
      {s}
    </span>
  );
}
async function api(op: string, body?: object) {
  const res = await fetch(
    "/api/" + op,
    body ? { method: "POST", body: JSON.stringify(body) } : {},
  );
  const data = await res.json();
  if ((!res.ok && op !== "me") || data.error) throw Error();
  return data;
}
export default function Page() {
  const [data, set] = useState<Data>(),
    [mode, modeSet] = useState("Loading"),
    [page, go] = useState(0),
    [dark, theme] = useState(false),
    [busy, spin] = useState(false),
    [error, msg] = useState(""),
    [configured, config] = useState(false),
    [filters, F] = useState(["", "", "", "", "", ""]),
    [selected, select] = useState(""),
    [collapsed, toggle] = useState(false);
  const direct = mode === "Public",
    live = mode === "GitHub",
    sample = mode === "Demo",
    offline = mode === "Snapshot";
  async function refresh(user = direct ? data?.login : undefined) {
    spin(true);
    msg("");
    try {
      const res = user ? await publicSync(user) : await api("sync", {});
      if (!res.rows) throw Error();
      set((d) => ({ ...d!, ...res }));
    } catch {
      if (user)
        msg(
          "Public sync failed. Check your username or retry after GitHub’s rate limit resets. Last successful data retained.",
        );
      else
        msg(
          "Sync failed. Last saved data retained. Reconnect GitHub or retry.",
        );
    } finally {
      spin(false);
    }
  }
  useEffect(() => {
    theme(localStorage.theme === "dark");
    const snap = (window as any).__snapshot;
    if (snap) {
      modeSet("Snapshot");
      set({
        ...snap,
        notes: JSON.parse(localStorage.getItem("notes-" + snap.login) || "{}"),
      });
      return;
    }
    api("me")
      .then((d) => {
        if (d.login) {
          modeSet("GitHub");
          set({ rows: [], ...d });
          if (!d.sync || Date.now() - Date.parse(d.sync) > 900000) refresh();
        } else {
          config(d.configured);
          const params = new URLSearchParams(location.hash.slice(1));
          const user = (
            params.get("github") ||
            localStorage.getItem("publicLogin") ||
            ""
          ).trim();
          if (username.test(user)) {
            localStorage.setItem("publicLogin", user);
            modeSet("Public");
            set({
              login: user,
              rows: [],
              notes: JSON.parse(
                localStorage.getItem("publicNotes-" + user.toLowerCase()) ||
                  "{}",
              ),
            });
            refresh(user);
            return;
          }
          modeSet("Demo");
          set({
            ...demo,
            notes: JSON.parse(localStorage.getItem("notes-demo") || "{}"),
          });
        }
      })
      .catch(() => msg("Could not load workspace. Reload to retry."));
  }, []);
  useEffect(() => {
    if (live || direct) {
      const timer = setInterval(
        () => {
          if (!document.hidden && !busy) refresh();
        },
        direct ? 2100000 : 900000,
      );
      return () => clearInterval(timer);
    }
  }, [live, direct, busy]);
  if (!data) return <main>{error || "Opening tracker…"}</main>;
  const { login, notes, rows, sync } = data;
  const work = rows.filter((r) => !r.mentioned),
    queue = priorities(work),
    top = queue[0];
  const orgs = unique([
    ...targets.map((t) => t.toLowerCase()),
    ...work.filter((r) => !r.personal).map(org),
    ...Object.keys(notes)
      .filter((k) => k.startsWith("@"))
      .map((k) => k.slice(1)),
  ])
    .filter((o) => notes["@" + o]?.hidden !== "yes")
    .sort((a, b) => Number(b === "elixpo") - Number(a === "elixpo"));
  const due = orgs
    .map((o) => ({ o, d: notes["@" + o]?.Deadline }))
    .filter((x) => x.d && x.d >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => a.d.localeCompare(b.d));
  async function save(key: string, value: Record<string, string>) {
    const n = { ...notes, [key]: value };
    try {
      if (live) {
        if (!(await api("notes", { key, value, revision: data?.revision })).ok)
          throw Error();
      } else
        localStorage.setItem(
          direct ? "publicNotes-" + login.toLowerCase() : "notes-" + login,
          JSON.stringify(n),
        );
      set((d) => ({
        ...d!,
        notes: n,
        ...(live ? { revision: (data?.revision || 0) + 1 } : {}),
      }));
      msg("Saved.");
      return true;
    } catch {
      msg("Save failed. Copy your edits and reload to check for newer notes.");
      return false;
    }
  }
  function nav(i: number) {
    go(i);
    select("");
    msg("");
    F(["", "", "", "", "", ""]);
    window.scrollTo(0, 0);
  }
  function link(url: string | undefined, label: string) {
    return url && !sample && /^https:\/\//.test(url) ? (
      <a href={url} target="_blank" rel="noreferrer">
        {label}
      </a>
    ) : (
      label
    );
  }
  function download(csv: boolean) {
    const urls = unique([
      ...work.filter((r) => r.status === "Merged").map((r) => r.url),
      ...Object.keys(notes).filter((k) => k.startsWith("https:")),
    ]);
    const text = exportRows(
      [
        ["GitHub link", "Contribution", ...historyFields],
        ...urls.map((u) => [
          u,
          notes[u]?.title || work.find((r) => r.url === u)?.title || "",
          ...historyFields.map(
            (f) =>
              notes[u]?.[f] ??
              (f === "Maintainer feedback"
                ? work.find((r) => r.url === u)?.feedback || ""
                : f === "Problem solved"
                  ? work.find((r) => r.url === u)?.problem || ""
                  : ""),
          ),
        ]),
      ],
      csv,
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "history." + (csv ? "csv" : "md");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const [q, o, repo, status, from, to] = filters;
  const filtered = work.filter(
    (r) =>
      (!q ||
        [r.repo, r.title, r.url, r.problem, r.issue, num(r.url)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())) &&
      (!o || org(r) === o) &&
      (!repo || repo === r.repo) &&
      (!status || [r.status, r.review, r.ci].includes(status)) &&
      (!from || r.date >= from) &&
      (!to || r.date.slice(0, 10) <= to),
  );
  function change(i: number, v: string) {
    F(filters.map((f, j) => (i === j ? v : f)));
  }
  function table(full: boolean) {
    return (
      <section>
        <header>
          <h2>{full ? "Contribution log" : "Recent contributions"}</h2>
          {full ? (
            <div className="flex gap-2">
              <Button onClick={() => download(false)}>Markdown</Button>
              <Button onClick={() => download(true)}>CSV</Button>
            </div>
          ) : (
            <button onClick={() => nav(1)}>
              View all <ArrowRight />
            </button>
          )}
        </header>
        {full && (
          <div className="filters">
            <label>
              <Search />
              <input
                placeholder="Search contributions"
                value={q}
                onChange={(e) => change(0, e.target.value)}
              />
            </label>
            {[
              unique(work.map(org)),
              unique(work.map((r) => r.repo)),
              unique(
                work
                  .flatMap((r) => [r.status, r.review || "", r.ci || ""])
                  .filter(Boolean),
              ),
            ].map((list, i) => (
              <select
                key={i}
                value={filters[i + 1]}
                onChange={(e) => change(i + 1, e.target.value)}
              >
                <option value="">
                  {["All organizations", "All repositories", "All statuses"][i]}
                </option>
                {list.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ))}
            {[from, to].map((v, i) => (
              <label key={i}>
                {i ? "To" : "From"}
                <input
                  type="date"
                  value={v}
                  onChange={(e) => change(i + 4, e.target.value)}
                />
              </label>
            ))}
            <button onClick={() => nav(1)}>Reset</button>
          </div>
        )}
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Repository",
                  "Contribution",
                  "Status",
                  "Checks",
                  "Review",
                  "Updated",
                  ...(full
                    ? ["Linked issue", "Activity", "Next action", "History"]
                    : []),
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(full ? filtered : work.slice(0, 5)).map((r) => (
                <tr key={r.url}>
                  <td>
                    {link("https://github.com/" + r.repo, r.repo)}
                    <small>
                      {r.personal ? "Personal · " : ""}
                      {r.fork ? "Fork " : ""}
                      {r.branch}
                    </small>
                  </td>
                  <td>
                    <div className="subject">{link(r.url, r.title)}</div>
                    <small>
                      {r.pr ? "PR" : "Issue"} {num(r.url)}{" "}
                      {r.assigned ? " · Assigned" : ""}{" "}
                      {r.commits != null &&
                        link(
                          r.url + "/commits",
                          " · " + r.commits + " commits",
                        )}
                    </small>
                  </td>
                  <td>{badge(r.status)}</td>
                  <td>
                    {r.pr && !sample && r.ci && r.ci !== "—" ? (
                      <a
                        href={r.url + "/checks"}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {badge(r.ci)}
                      </a>
                    ) : (
                      badge(r.ci)
                    )}
                  </td>
                  <td>
                    {badge(r.review)}
                    <small>{r.who}</small>
                  </td>
                  <td>{day(r.date)}</td>
                  {full && (
                    <>
                      <td>
                        {r.issue
                          ? link(r.issue, num(r.issue) + " " + r.problem)
                          : "—"}
                      </td>
                      <td>
                        <div className="subject">{r.feedback}</div>
                        {link(r.discussion || r.url, "Discussion")}{" "}
                        {r.bot && link(r.bot, "Bot")}
                      </td>
                      <td>{action(r, work) || "—"}</td>
                      <td>
                        <button
                          onClick={() => {
                            select(r.url);
                            window.scrollTo(0, 0);
                          }}
                        >
                          Journal
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p>No matching contributions.</p>}
      </section>
    );
  }
  function editor(key: string, gs: boolean) {
    const row = work.find((r) => r.url === key),
      n = notes[key] || {};
    return (
      <form
        key={key}
        onSubmit={async (e) => {
          e.preventDefault();
          const value = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Record<string, string>;
          if (
            (await save(key, {
              ...value,
              title: row?.title || n.title || "",
            })) &&
            !gs
          )
            select("");
        }}
      >
        {(gs ? fields : historyFields).map((f) => {
          const v =
            n[f] ??
            (f === "Project idea" && key === "@elixpo"
              ? idea
              : f === "Problem solved"
                ? row?.problem || row?.title
                : f === "Maintainer feedback"
                  ? row?.feedback
                  : "");
          return (
            <label key={f}>
              {f}
              {f === "Deadline" || f.includes("%") || f.includes("URL") ? (
                <input
                  name={f}
                  type={
                    f === "Deadline"
                      ? "date"
                      : f.includes("%")
                        ? "number"
                        : "url"
                  }
                  min="0"
                  max="100"
                  defaultValue={v}
                />
              ) : (
                <textarea name={f} defaultValue={v} />
              )}
            </label>
          );
        })}
        {gs && (
          <label>
            Participation
            <select name="verified" defaultValue={n.verified}>
              <option>Unverified</option>
              <option>Verified by me</option>
            </select>
          </label>
        )}
        <Button variant="default">Save notes</Button>
      </form>
    );
  }
  function feed() {
    return (
      <section>
        <header>
          <h2>Recent activity</h2>
          <Activity />
        </header>
        {[...rows, ...(data.mail || [])]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, page === 0 ? 5 : undefined)
          .map(
            (
              r: Partial<Row> & { url: string; title: string; date: string },
            ) => (
              <div className="event" key={r.url}>
                <GitBranch />
                <div>
                  {link(
                    ("discussion" in r && r.discussion) || r.url,
                    ("feedback" in r && r.feedback) || r.title,
                  )}
                  <small>
                    {"repo" in r
                      ? (r.mentioned ? "Mention · " : "") +
                        r.repo +
                        " · " +
                        r.status
                      : "Gmail"}{" "}
                    · {day(r.date)}
                  </small>
                </div>
              </div>
            ),
          )}
      </section>
    );
  }
  const focus = top?.r;
  const archived = Object.keys(notes).filter(
    (u) => u.startsWith("https:") && !work.some((r) => r.url === u),
  );
  return (
    <div className={(dark ? "dark " : "") + (collapsed ? "mini" : "")}>
      <aside>
        <strong>
          <GitBranch />
          <span>OpenSource Tracker</span>
        </strong>
        <nav>
          {pages.map((p, i) => {
            const Icon = icons[i];
            return (
              <button
                title={p}
                key={p}
                className={page === i ? "active" : ""}
                onClick={() => nav(i)}
              >
                <Icon />
                <span>{p}</span>
              </button>
            );
          })}
        </nav>
        <footer>
          <b>{login[0].toUpperCase()}</b>
          <span>
            @{login}
            <small>{mode} workspace</small>
          </span>
        </footer>
      </aside>
      <main>
        <header>
          <div className="flex items-center gap-3">
            <button
              className="hide"
              aria-label="Toggle sidebar"
              onClick={() => toggle(!collapsed)}
            >
              <PanelLeft />
            </button>
            <h1>{pages[page]}</h1>
          </div>
          <div className="flex gap-3 items-center">
            <button
              aria-label="Theme"
              onClick={() => {
                localStorage.theme = dark ? "light" : "dark";
                theme(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {live || direct ? (
              <Button disabled={busy} onClick={() => refresh()}>
                <RefreshCw />
                {busy ? "Syncing…" : "Sync now"}
              </Button>
            ) : configured ? (
              <Button asChild variant="default">
                <a href="/api/login">Connect GitHub</a>
              </Button>
            ) : null}
          </div>
        </header>
        <p>
          {sample
            ? "Demo · Fictional sample data · Notes saved locally"
            : direct
              ? "Public GitHub · Refreshes every 35 min while visible · Local notes · Reviews and checks sampled on open PRs"
              : offline
                ? "Public GitHub snapshot · Offline · Notes saved locally · Reviews and checks sampled for open PRs only · Approval total unavailable"
                : "GitHub · Public contributions"}{" "}
          {sync && " · Last sync " + new Date(sync).toLocaleString()}{" "}
          {data.warning}
        </p>
        {(sample || direct) && (page === 0 || page === 5) && (
          <form
            className="filters"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("login"),
              ).trim();
              if (!username.test(name)) {
                msg("Enter a valid GitHub username.");
                return;
              }
              location.hash = "github=" + name;
              location.reload();
            }}
          >
            <input
              name="login"
              aria-label="GitHub username"
              placeholder="GitHub username"
              required
              defaultValue={direct ? login : ""}
            />
            <Button variant="default">
              {direct ? "Switch profile" : "Track live GitHub"}
            </Button>
            {direct && (
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem("publicLogin");
                  location.hash = "";
                  location.reload();
                }}
              >
                Return to demo
              </button>
            )}
          </form>
        )}
        {error && <p role="status">{error}</p>}
        {page === 0 && (
          <>
            <div className="metrics">
              {Object.entries(stats(work)).map(([k, v], i) => {
                const Icon = [
                  GitPullRequest,
                  GitBranch,
                  GitMerge,
                  CheckCircle2,
                  Clock,
                  MessageSquare,
                  Target,
                  Percent,
                  Building2,
                ][i];
                return (
                  <section key={k}>
                    <Icon />
                    <small>{k}</small>
                    <b>
                      {(!sync && (live || direct)) ||
                      ((offline || direct) && k === "Approved")
                        ? "—"
                        : v}
                    </b>
                  </section>
                );
              })}
            </div>
            <section className="focus">
              <header>
                <h2>
                  <Target /> What should I do next?
                </h2>
                <small>1 active at a time</small>
              </header>
              {focus ? (
                <div className="line">
                  <div>
                    <b>
                      {top.a} ·{" "}
                      {link(focus.url, focus.repo + " " + num(focus.url))}
                    </b>
                    <p>{focus.feedback || focus.title}</p>
                  </div>
                  <Button
                    variant="default"
                    onClick={() => {
                      nav(1);
                      F([focus.url, "", "", "", "", ""]);
                    }}
                  >
                    View task <ArrowUpRight />
                  </Button>
                </div>
              ) : (
                <p>No upstream actions identified.</p>
              )}
              {due.length > 0 && (
                <button onClick={() => nav(3)}>
                  {due[0].o} deadline · {due[0].d}
                </button>
              )}
            </section>
            {table(false)}
          </>
        )}
        {page === 1 && (
          <>
            {selected && (
              <section>
                <header>
                  <h2>Contribution journal · {num(selected)}</h2>
                  <button onClick={() => select("")}>Close</button>
                </header>
                {editor(selected, false)}
              </section>
            )}
            {table(true)}
            {archived.length > 0 && (
              <section>
                <h2>Archived journal</h2>
                {archived.map((u) => (
                  <button
                    key={u}
                    onClick={() => {
                      select(u);
                      window.scrollTo(0, 0);
                    }}
                  >
                    {notes[u].title || u}
                  </button>
                ))}
              </section>
            )}
          </>
        )}
        {(page === 0 || page === 4) && (
          <div className="bottom">
            {feed()}
            <section>
              <header>
                <h2>Action queue</h2>
                <Target />
              </header>
              {queue.slice(0, page === 0 ? 4 : undefined).map(({ a, r }) => (
                <div key={r.url} className="event">
                  <ArrowRight />
                  <div>
                    {link(r.url, a)}
                    <small>
                      {r.repo} {num(r.url)}
                    </small>
                  </div>
                </div>
              ))}
              {due.map((x) => (
                <p key={x.o}>
                  {x.o} · {x.d}
                </p>
              ))}
            </section>
          </div>
        )}
        {page === 2 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const o = String(
                new FormData(e.currentTarget).get("org"),
              ).toLowerCase();
              save("@" + o, { ...notes["@" + o], hidden: "no" });
              e.currentTarget.reset();
            }}
          >
            <input
              name="org"
              pattern="[a-zA-Z0-9\-]+"
              required
              placeholder="GitHub organization"
            />
            <Button>Add organization</Button>
          </form>
        )}
        {page === 3 && (
          <p>
            GSoC 2027 · Verify participation against the official program before
            marking it verified. Proposal writing stays with you.
          </p>
        )}
        {(page === 2 || page === 3) &&
          orgs.map((o) => {
            const list = work.filter((r) => org(r) === o),
              s = stats(list),
              key = "@" + o,
              n = notes[key] || {},
              i = targets.findIndex((t) => t.toLowerCase() === o);
            return (
              <section key={o}>
                <header>
                  <h2>
                    {targets[i] || o} {repos[i] && " / " + repos[i]}
                  </h2>
                  {page === 2 ? (
                    <button onClick={() => save(key, { ...n, hidden: "yes" })}>
                      Remove
                    </button>
                  ) : (
                    badge(
                      n.verified === "Verified by me" &&
                        /^https:\/\/summerofcode\.withgoogle\.com\//.test(
                          n["Official evidence URL"],
                        )
                        ? n.verified
                        : "Unverified",
                    )
                  )}
                </header>
                <p>
                  {s.Submitted} submitted · {s.Open} open · {s.Merged} merged ·{" "}
                  {s["Assigned issues"]} assigned · {s["Merge rate"]} merge rate
                </p>
                {page === 3 && (
                  <>
                    <p>
                      {n[fields[0]] || (i === 0 ? idea : "No project selected")}{" "}
                      · {n[fields[5]] || 0}% ready {n.Deadline}{" "}
                      {n[fields[7]] && link(n[fields[7]], "Evidence")}
                    </p>
                    <details>
                      <summary>Preparation notes and contributions</summary>
                      {list
                        .filter((r) => r.status === "Merged" || r.assigned)
                        .map((r) => (
                          <p key={r.url}>{link(r.url, r.title)}</p>
                        ))}
                      {editor(key, true)}
                    </details>
                  </>
                )}
              </section>
            );
          })}
        {page === 5 && (
          <section>
            <h2>Integrations and privacy</h2>
            <p>
              {offline
                ? "Offline snapshot. Use the Next.js app for synchronization."
                : sample
                  ? "Configure server environment variables to enable GitHub OAuth."
                  : "GitHub public data · Automatic sync while visible."}
            </p>
            <p>
              Totals include personal PRs. Approval counts cover known reviews.
              A dash indicates unavailable or inapplicable data.
            </p>
            {!live && !offline && (
              <section>
                <h2>Cloud sync</h2>
                <p>
                  {configured
                    ? "Sign in on each device with the same GitHub account. Local notes remain on this browser."
                    : "Cloud storage, Gmail and daily sync need server setup. Your current notes stay in this browser."}
                </p>
                {configured ? (
                  <Button asChild>
                    <a href="/api/login">Connect GitHub</a>
                  </Button>
                ) : (
                  <a href="https://github.com/Harshit-0018/OpenSource-Tracker#cloud-setup">
                    Setup instructions
                  </a>
                )}
              </section>
            )}
            {live && (
              <>
                <h2>Cloud sync</h2>
                <p>
                  Notes saved to Supabase. Reload to see edits from another
                  device. Disconnecting GitHub signs out all devices.
                </p>
                <p>
                  Daily sync ·{" "}
                  {data.cronReady ? "Configured" : "Setup required"} · Last
                  background update{" "}
                  {data.backgroundAt
                    ? new Date(data.backgroundAt).toLocaleString()
                    : "None recorded"}
                </p>
                <p>
                  Gmail ·{" "}
                  {data.google
                    ? "Connected"
                    : data.gmailReady
                      ? "Available"
                      : "Google OAuth setup required"}
                </p>
                <p>
                  Optional Gmail reads subject metadata from GitHub and GSoC
                  senders under the OpenSourceTracker label. Disconnecting
                  GitHub clears both stored tokens. Revoke grants in provider
                  settings.
                </p>
                {data.gmailReady && !data.google && (
                  <Button asChild>
                    <a href="/api/google">Connect Gmail</a>
                  </Button>
                )}
                {(data.google
                  ? ["unlink", "logout", "delete"]
                  : ["logout", "delete"]
                ).map((op) => (
                  <Button
                    key={op}
                    onClick={async () => {
                      if (confirm("Confirm " + op + "?"))
                        try {
                          await api(op, {});
                          location.reload();
                        } catch {
                          msg("Request failed");
                        }
                    }}
                  >
                    {op === "unlink"
                      ? "Disconnect Gmail"
                      : op === "logout"
                        ? "Disconnect GitHub"
                        : "Delete all data"}
                  </Button>
                ))}
              </>
            )}
            {!live && (
              <Button
                onClick={() => {
                  localStorage.removeItem(
                    direct
                      ? "publicNotes-" + login.toLowerCase()
                      : "notes-" + login,
                  );
                  location.reload();
                }}
              >
                Clear local notes
              </Button>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
