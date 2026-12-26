export type Row = {
  url: string;
  repo: string;
  title: string;
  date: string;
  status: string;
  pr: boolean;
  assigned?: boolean;
  issue?: string;
  problem?: string;
  review?: string;
  who?: string;
  feedback?: string;
  discussion?: string;
  question?: boolean;
  ci?: string;
  branch?: string;
  personal?: boolean;
  fork?: boolean;
  commits?: number;
  bot?: string;
  mentioned?: boolean;
};
export type Notes = Record<string, Record<string, string>>;
export type Data = {
  login: string;
  rows: Row[];
  sync?: string;
  notes: Notes;
  mail?: { url: string; title: string; date: string }[];
  google?: boolean;
  revision?: number;
  backgroundAt?: string;
  gmailReady?: boolean;
  cronReady?: boolean;
  warning?: string;
};
export const targets = ["Elixpo", "Frappe", "Precogly", "FOSSASIA"];
export const repos = ["blogs.elixpo", "erpnext", "precogly", "eventyay"];
export const idea = "Portable LixBlogs (Import and Export)";
export const org = (r: Row) => r.repo.split("/")[0].toLowerCase();
export function action(r: Row, all: Row[]) {
  if (["Merged", "Closed"].includes(r.status) || r.personal) return "";
  if (r.review === "Changes requested") return "Address requested changes";
  if (r.ci === "Tests failed") return "Inspect failing tests";
  if (r.ci === "CI failed") return "Investigate CI failure";
  if (r.question) return "Answer maintainer question";
  if (
    r.assigned &&
    !r.pr &&
    !all.some((p) => p.issue === r.url && p.status !== "Closed")
  )
    return "Plan assigned issue";
  if (r.status === "Draft") return "Finish draft";
  if (r.status === "Open" && r.pr && r.review !== "Approved")
    return r.review ? "Monitor review" : "Check review status";
  return "";
}
export function priorities(rows: Row[]) {
  const order = [
    "Address",
    "Inspect",
    "Investigate",
    "Answer",
    "Plan",
    "Finish",
    "Check",
    "Monitor",
  ];
  return rows
    .map((r) => ({ r, a: action(r, rows) }))
    .filter((x) => x.a)
    .sort(
      (x, y) =>
        order.indexOf(x.a.split(" ")[0]) - order.indexOf(y.a.split(" ")[0]),
    );
}
export function stats(rows: Row[]) {
  let p = rows.filter((r) => r.pr && r.status !== "Draft"),
    open = p.filter((r) => r.status === "Open"),
    merged = p.filter((r) => r.status === "Merged").length;
  return {
    Submitted: p.length,
    Open: open.length,
    Merged: merged,
    Approved: p.filter((r) => r.review === "Approved").length,
    "Awaiting review": open.filter((r) => r.review === "Pending").length,
    "Changes requested": open.filter((r) => r.review === "Changes requested")
      .length,
    "Assigned issues": rows.filter(
      (r) => !r.pr && r.assigned && r.status === "Open",
    ).length,
    "Merge rate": p.length ? Math.round((100 * merged) / p.length) + "%" : "—",
    Organizations: new Set(
      rows.filter((r) => !r.personal && !r.mentioned).map(org),
    ).size,
  };
}
export function checks(state: string, names: string[]) {
  if (["FAILURE", "ERROR"].includes(state))
    return names.some((n) => /\b(test|tests|pytest|jest|vitest|e2e)\b/i.test(n))
      ? "Tests failed"
      : names.length &&
          names.every((n) => /label|stale|triage|welcome/i.test(n))
        ? "Automation failed"
        : "CI failed";
  return state === "SUCCESS" ? "Passed" : state ? "Running" : "—";
}
export function exportRows(rows: string[][], csv: boolean) {
  const lines = rows.map((row) =>
    row
      .map((s) =>
        csv
          ? '"' +
            (/^[\s]*[=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          : s.replaceAll("|", "&#124;").replace(/\r?\n/g, "<br>"),
      )
      .join(csv ? "," : " | "),
  );
  if (!csv) lines.splice(1, 0, rows[0].map(() => "---").join(" | "));
  return lines.join("\r\n");
}
