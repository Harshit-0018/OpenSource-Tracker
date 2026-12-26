import { NextRequest, NextResponse } from "next/server";
import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { github } from "../../github";
import { cronAllowed, validDevice, syncGuard } from "../../cloud";
export const maxDuration = 60;
const e = process.env,
  base = e.APP_URL || "http://localhost:3000";
const opts = {
  httpOnly: true,
  secure: base.startsWith("https:"),
  sameSite: "lax" as const,
  path: "/",
};
const random = () => randomBytes(32).toString("hex");
function seal(data: object) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(e.ENCRYPTION_KEY!, "hex"),
      iv,
    );
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(data)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function unseal(value: string) {
  const b = Buffer.from(value, "base64"),
    d = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(e.ENCRYPTION_KEY!, "hex"),
      b.subarray(0, 12),
    );
  d.setAuthTag(b.subarray(-16));
  return JSON.parse(
    Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(),
  );
}
async function db(filter: string, method = "GET", data?: object) {
  const key = e.SUPABASE_SERVICE_ROLE_KEY!;
  const r = await fetch(e.SUPABASE_URL + "/rest/v1/trackers" + filter, {
    method,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error();
  const rows = await r.json();
  if (!rows.length && method !== "GET") throw Error();
  return rows[0];
}
async function exchange(google: boolean, params: Record<string, string>) {
  const r = await fetch(
    google
      ? "https://oauth2.googleapis.com/token"
      : "https://github.com/login/oauth/access_token",
    {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        ...params,
        client_id: (google ? e.GOOGLE_CLIENT_ID : e.GH_CLIENT_ID)!,
        client_secret: (google ? e.GOOGLE_CLIENT_SECRET : e.GH_CLIENT_SECRET)!,
      }),
    },
  );
  const body = await r.json();
  if (!body.access_token) throw Error();
  return body;
}
async function mail(refresh_token: string) {
  const t = await exchange(true, {
    refresh_token,
    grant_type: "refresh_token",
  });
  async function get(path: string) {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/" + path,
      {
        headers: { Authorization: "Bearer " + t.access_token },
        cache: "no-store",
      },
    );
    if (!r.ok) throw Error();
    return r.json();
  }
  const label = (await get("labels")).labels.find(
    (l: any) => l.name === "OpenSourceTracker",
  );
  if (!label) throw Error();
  const list = await get(
    "messages?labelIds=" +
      encodeURIComponent(label.id) +
      "&maxResults=30&q=" +
      encodeURIComponent(
        "{from:notifications@github.com from:summerofcode-noreply@google.com}",
      ),
  );
  return Promise.all(
    (list.messages || []).map(async (m: any) => {
      const h = await get(
        "messages/" +
          m.id +
          "?format=metadata&metadataHeaders=Subject&fields=internalDate,payload(headers),threadId",
      );
      const subject = h.payload?.headers?.[0]?.value || "Notification";
      const category = /approved/i.test(subject)
        ? "Approval"
        : /changes requested|requested changes/i.test(subject)
          ? "Changes requested"
          : /assigned/i.test(subject)
            ? "Assignment"
            : /merged/i.test(subject)
              ? "Merge"
              : /failed|failure/i.test(subject)
                ? "CI alert"
                : /summer of code|gsoc/i.test(subject)
                  ? "GSoC"
                  : /^re:/i.test(subject)
                    ? "Reply"
                    : "Notification";
      return {
        title: category + " · " + subject,
        date: new Date(+h.internalDate).toISOString(),
        url: "https://mail.google.com/mail/u/0/#all/" + h.threadId,
      };
    }),
  );
}
async function synchronize(row: any, background: boolean) {
  const cred = unseal(row.credentials);
  const result = await github(cred.gh, row.profile.login);
  let messages = row.mail;
  if (cred.gmail)
    try {
      messages = await mail(cred.gmail);
    } catch {
      result.warning += " Gmail refresh failed. Check label and authorization.";
    }
  const profile = {
    ...result,
    login: row.profile.login,
    sync: new Date().toISOString(),
  };
  await db(syncGuard(row), "PATCH", {
    profile,
    mail: messages,
    ...(background ? { background_at: profile.sync } : {}),
  });
  return { ...profile, mail: messages };
}
async function handle(req: NextRequest) {
  const op = req.nextUrl.pathname.split("/").pop()!,
    q = req.nextUrl.searchParams;
  const json = (x: object, status = 200) =>
    NextResponse.json(x, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (req.method === "POST" && req.headers.get("origin") !== base)
    return json({}, 403);
  if (
    op === "cron" &&
    (req.method !== "GET" ||
      !cronAllowed(e.CRON_SECRET, req.headers.get("authorization")))
  )
    return json({}, 401);
  if (
    !e.GH_CLIENT_ID ||
    !e.SUPABASE_URL ||
    !e.ENCRYPTION_KEY ||
    !e.GH_CLIENT_SECRET ||
    !e.SUPABASE_SERVICE_ROLE_KEY
  )
    return json({ configured: false }, op === "me" ? 200 : 503);
  if (op === "cron") {
    if (!e.ALLOWED_LOGIN || !/^[a-z0-9-]+$/i.test(e.ALLOWED_LOGIN))
      return json({}, 503);
    const target = await db(
      "?profile->>login=ilike." +
        e.ALLOWED_LOGIN +
        "&credentials=not.is.null&session_hash=not.is.null",
    );
    if (!target) return json({ skipped: true });
    await synchronize(target, true);
    return json({ ok: true });
  }
  const sid = req.cookies.get("ost")?.value || random(),
    hash = createHash("sha256").update(sid).digest("hex"),
    device = (() => {
      try {
        return unseal(sid);
      } catch {
        return null;
      }
    })(),
    filter =
      "?session_hash=eq." +
      (validDevice(device) ? device.generation : random());
  const google = op === "google" || op === "gmail",
    redirect_uri = base + "/api/" + (google ? "gmail" : "callback");
  const home = NextResponse.redirect(base);
  if (op === "login" || op === "google") {
    if (
      google &&
      (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET || !(await db(filter)))
    )
      return json({ error: "Configure Google and sign in first" }, 400);
    const state = random(),
      url = new URL(
        google
          ? "https://accounts.google.com/o/oauth2/v2/auth"
          : "https://github.com/login/oauth/authorize",
      );
    url.search = new URLSearchParams({
      state,
      redirect_uri,
      client_id: google ? e.GOOGLE_CLIENT_ID! : e.GH_CLIENT_ID!,
      ...(google
        ? {
            scope: "https://www.googleapis.com/auth/gmail.readonly",
            response_type: "code",
            access_type: "offline",
            prompt: "consent",
          }
        : {}),
    }).toString();
    const r = NextResponse.redirect(url);
    r.cookies.set(
      "flow",
      seal({ state, hash, google, expires: Date.now() + 600000 }),
      { ...opts, maxAge: 600 },
    );
    r.cookies.set("ost", sid, { ...opts, maxAge: 2592000 });
    return r;
  }
  if (op === "callback" || op === "gmail") {
    const f = unseal(req.cookies.get("flow")!.value);
    if (
      f.state !== q.get("state") ||
      f.hash !== hash ||
      f.google !== google ||
      f.expires < Date.now()
    )
      return json({}, 403);
    home.cookies.delete("flow");
    const token = await exchange(google, {
      code: q.get("code")!,
      redirect_uri,
      grant_type: "authorization_code",
    });
    if (google) {
      const row = await db(filter);
      if (!token.refresh_token) throw Error();
      await db(syncGuard(row), "PATCH", {
        auth_version: row.auth_version + 1,
        mail: [],
        profile: { ...row.profile, sync: null },
        credentials: seal({
          ...unseal(row.credentials),
          gmail: token.refresh_token,
        }),
      });
    } else {
      const user = await fetch("https://api.github.com/user", {
        headers: { Authorization: "Bearer " + token.access_token },
        cache: "no-store",
      }).then((r) => r.json());
      if (
        !user.id ||
        (e.ALLOWED_LOGIN &&
          user.login.toLowerCase() !== e.ALLOWED_LOGIN.toLowerCase())
      )
        return json({ error: "Account not allowed" }, 403);
      const old = await db("?id=eq." + user.id),
        generation = old?.session_hash || random();
      const identity = {
        session_hash: generation,
        credentials: seal({
          ...(old?.credentials ? unseal(old.credentials) : {}),
          gh: token.access_token,
        }),
        profile: { ...old?.profile, login: user.login },
        auth_version: (old?.auth_version || 0) + 1,
      };
      if (old)
        await db(
          "?id=eq." + user.id + "&auth_version=eq." + old.auth_version,
          "PATCH",
          identity,
        );
      else await db("", "POST", { id: user.id, ...identity });
      home.cookies.set(
        "ost",
        seal({ kind: "device", generation, expires: Date.now() + 2592000000 }),
        { ...opts, maxAge: 2592000 },
      );
    }
    return home;
  }
  const row = await db(filter);
  if (!row) return json({ configured: true }, 401);
  const cred = unseal(row.credentials);
  if (op === "me")
    return json({
      ...row.profile,
      notes: row.notes,
      mail: row.mail,
      google: !!cred.gmail,
      revision: row.revision,
      backgroundAt: row.background_at,
      gmailReady: !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
      cronReady: !!(
        e.CRON_SECRET &&
        e.CRON_SECRET.length >= 32 &&
        e.ALLOWED_LOGIN?.toLowerCase() === row.profile.login.toLowerCase()
      ),
    });
  if (req.method !== "POST") return json({}, 405);
  if (op === "sync") {
    return json(await synchronize(row, false));
  }
  if (op === "notes") {
    const { key, value, revision } = await req.json();
    if (
      typeof key !== "string" ||
      !value ||
      Object.values(value).some((v) => typeof v !== "string")
    )
      return json({}, 400);
    if (revision !== row.revision) return json({ error: "Reload notes" }, 409);
    await db(filter + "&revision=eq." + revision, "PATCH", {
      revision: revision + 1,
      notes: { ...row.notes, [key]: value },
    });
  } else if (op === "unlink")
    await db(syncGuard(row), "PATCH", {
      auth_version: row.auth_version + 1,
      credentials: seal({ gh: cred.gh }),
      mail: [],
    });
  else if (op === "logout" || op === "delete") {
    if (op === "delete") await db(filter, "DELETE");
    else
      await db(filter, "PATCH", {
        session_hash: null,
        auth_version: row.auth_version + 1,
        background_at: null,
        credentials: null,
        mail: [],
      });
  } else return json({}, 404);
  return json({ ok: true });
}
export async function GET(req: NextRequest) {
  try {
    return await handle(req);
  } catch {
    return NextResponse.json(
      { error: "Request failed. Check credentials or retry." },
      { status: 502 },
    );
  }
}
export const POST = GET;
