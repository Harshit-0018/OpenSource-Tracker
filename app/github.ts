import { checks, type Row } from "./model.ts";
const common = `url title updatedAt closed repository{ nameWithOwner isFork defaultBranchRef{name} }
comments(last:15){nodes{author{login __typename} authorAssociation bodyText url createdAt}}`;
const query = `query($q:String!,$cursor:String){
 search(type:ISSUE,query:$q,first:20,after:$cursor){
 issueCount pageInfo{endCursor hasNextPage}
 nodes{
 ... on Issue{${common}}
 ... on PullRequest{${common} isDraft merged baseRefName reviewDecision
 closingIssuesReferences(first:1){nodes{url title}}
 reviews(last:15){nodes{author{login __typename} authorAssociation state bodyText url createdAt}}
 commits(last:1){totalCount nodes{commit{statusCheckRollup{state contexts(first:40){nodes{... on CheckRun{name conclusion} ... on StatusContext{context state}}}}}}}
 }
 }
 }
}`;
export function normalize(x: any, login: string): Row {
  const pr = "merged" in x,
    repo = x.repository.nameWithOwner;
  const events = [...x.comments.nodes, ...(x.reviews?.nodes || [])].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const people = events.filter((e) => e.author?.__typename === "User");
  const feedback = people.find(
    (e) =>
      e.author.login !== login &&
      ["OWNER", "MEMBER", "COLLABORATOR"].includes(e.authorAssociation) &&
      e.bodyText,
  );
  const review = people.find((e) =>
    ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(e.state),
  );
  const roll = x.commits?.nodes[0]?.commit.statusCheckRollup,
    issue = x.closingIssuesReferences?.nodes[0];
  const decision = x.reviewDecision || review?.state;
  return {
    repo,
    url: x.url,
    title: x.title,
    date: x.updatedAt,
    pr,
    status: x.merged
      ? "Merged"
      : x.closed
        ? "Closed"
        : x.isDraft
          ? "Draft"
          : "Open",
    personal: repo.split("/")[0].toLowerCase() === login.toLowerCase(),
    fork: x.repository.isFork,
    issue: issue?.url,
    problem: issue?.title,
    review: pr
      ? decision === "APPROVED"
        ? "Approved"
        : decision === "CHANGES_REQUESTED"
          ? "Changes requested"
          : "Pending"
      : undefined,
    who: review?.author.login,
    feedback:
      feedback &&
      feedback.author.login + " · " + feedback.bodyText.slice(0, 220),
    discussion: feedback?.url || events[0]?.url,
    bot: events.find((e) => e.author?.__typename === "Bot")?.url,
    question:
      feedback?.bodyText.includes("?") &&
      !people.some(
        (e) => e.author.login === login && e.createdAt > feedback.createdAt,
      ),
    commits: x.commits?.totalCount,
    branch: pr
      ? x.baseRefName +
        (x.repository.defaultBranchRef?.name === x.baseRefName
          ? " (default)"
          : "")
      : "",
    ci: checks(
      roll?.state,
      roll?.contexts.nodes
        .filter((c: any) =>
          ["FAILURE", "ERROR"].includes(c.conclusion || c.state),
        )
        .map((c: any) => c.name || c.context) || [],
    ),
  };
}
export async function github(token: string, login: string) {
  let rows = new Map<string, Row>(),
    limited = false;
  await Promise.all(
    ["is:pr author", "is:issue author", "is:issue assignee", "mentions"].map(
      async (kind) => {
        let cursor = null;
        do {
          const res: any = await fetch("https://api.github.com/graphql", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              query,
              variables: {
                q: kind + ":" + login + " is:public sort:updated-desc",
                cursor,
              },
            }),
            cache: "no-store",
          }).then((r) => r.json());
          if (res.errors || !res.data) throw Error("GitHub unavailable");
          const page = res.data.search;
          limited ||= page.issueCount > 1000;
          for (const x of page.nodes) {
            if (!x?.url) continue;
            const r = normalize(x, login),
              old = rows.get(r.url);
            rows.set(r.url, {
              ...r,
              assigned: old?.assigned || kind.endsWith("assignee"),
              mentioned: kind === "mentions" ? (old?.mentioned ?? true) : false,
            });
          }
          cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
        } while (cursor);
      },
    ),
  );
  return {
    rows: [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)),
    warning: limited ? "GitHub search capped at 1,000 per category." : "",
  };
}
