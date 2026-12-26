// Cloudflare Pages Function: /api/publish-route
// Verifies the caller's Supabase Admin JWT, then commits route page + thumbnail
// updates atomically to GitHub using the server-side env.GITHUB_TOKEN secret.
// Zero secrets are ever stored in client code or browser localStorage.

const SUPABASE_URL = "https://nzoylzpbmrskhmrkgwxp.supabase.co";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56b3lsenBibXJza2htcmtnd3hwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4NTkzNDQsImV4cCI6MjA5NzQzNTM0NH0.TSxm-Lb_QVQnoKFJn4tRGAUib4Mosiu7xayCbWWeMFs";
const DEFAULT_ADMIN_EMAIL = "nkspandit063@gmail.com";
const DEFAULT_OWNER = "bandikuitaxi";
const DEFAULT_REPO = "Bandikui-Taxi";
const DEFAULT_BRANCH = "main";
const DEFAULT_BASE_SITE_URL = "https://bandikuitaxi.github.io/Bandikui-Taxi";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const ROUTE_FILE_RE = /^routes\/bandikui-to-[a-z0-9][a-z0-9-]{0,59}-taxi\.html$/;
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMG_B64_LEN = 480000; // ~350 KB decoded binary
const MAX_HTML_LEN = 120000;

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function b64ToUtf8(b64) {
  const bin = atob(String(b64 || "").replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}

function getRepoConfig(env) {
  return {
    token: String((env && env.GITHUB_TOKEN) || "").trim(),
    owner: String((env && env.GITHUB_OWNER) || DEFAULT_OWNER).trim(),
    repo: String((env && env.GITHUB_REPO) || DEFAULT_REPO).trim(),
    branch: String((env && env.GITHUB_BRANCH) || DEFAULT_BRANCH).trim(),
    adminEmail: String((env && env.ADMIN_EMAIL) || DEFAULT_ADMIN_EMAIL).trim().toLowerCase(),
    supabaseUrl: String((env && env.SUPABASE_URL) || SUPABASE_URL).trim().replace(/\/$/, ""),
    supabaseAnon: String((env && env.SUPABASE_ANON_KEY) || DEFAULT_ANON_KEY).trim(),
    baseSiteUrl: String((env && env.SITE_BASE_URL) || DEFAULT_BASE_SITE_URL).trim().replace(/\/$/, ""),
  };
}

async function verifyAdmin(request, cfg) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Missing Supabase Admin session token" };
  }
  const jwt = auth.slice(7).trim();
  if (jwt.length < 20) {
    return { ok: false, status: 401, error: "Invalid session token" };
  }
  const r = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: cfg.supabaseAnon,
      Authorization: `Bearer ${jwt}`,
    },
  });
  if (!r.ok) {
    return { ok: false, status: 401, error: "Supabase session expired or invalid — please re-login" };
  }
  const user = await r.json();
  const email = String((user && user.email) || "").trim().toLowerCase();
  if (!email || email !== cfg.adminEmail) {
    return { ok: false, status: 403, error: "Admin account required" };
  }
  return { ok: true, email };
}

async function ghApi(cfg, path, opts = {}) {
  const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`;
  const headers = {
    Authorization: `Bearer ${cfg.token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "bt-admin-cloudflare-pages",
    ...(opts.headers || {}),
  };
  const r = await fetch(url, { ...opts, headers });
  const txt = await r.text();
  let data = null;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch (_) {
    data = null;
  }
  return { ok: r.ok, status: r.status, data, raw: txt };
}

async function ghReadTextFile(cfg, filePath) {
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const res = await ghApi(cfg, `/contents/${encodedPath}?ref=${encodeURIComponent(cfg.branch)}`);
  if (res.status === 404) return { ok: true, missing: true, text: "", sha: null };
  if (!res.ok) {
    const msg = (res.data && res.data.message) || `GitHub HTTP ${res.status}`;
    return { ok: false, status: res.status, error: msg };
  }
  return {
    ok: true,
    missing: false,
    sha: res.data && res.data.sha ? res.data.sha : null,
    text: res.data && res.data.content ? b64ToUtf8(res.data.content) : "",
  };
}

export async function onRequestGet(context) {
  const cfg = getRepoConfig(context.env);
  const auth = await verifyAdmin(context.request, cfg);
  if (!auth.ok) return jsonRes({ ok: false, error: auth.error }, auth.status);

  const url = new URL(context.request.url);
  const action = url.searchParams.get("action") || "status";

  if (action === "status") {
    if (!cfg.token) {
      return jsonRes({
        ok: true,
        configured: false,
        repo: `${cfg.owner}/${cfg.repo}`,
        error: "GITHUB_TOKEN secret not added in Cloudflare Pages yet",
      });
    }
    const probe = await ghReadTextFile(cfg, "routes-list.json");
    if (!probe.ok) {
      return jsonRes(
        {
          ok: false,
          configured: true,
          repo: `${cfg.owner}/${cfg.repo}`,
          error: `GitHub token check failed: ${probe.error}`,
        },
        502
      );
    }
    return jsonRes({
      ok: true,
      configured: true,
      repo: `${cfg.owner}/${cfg.repo}`,
      branch: cfg.branch,
    });
  }

  if (action === "file") {
    if (!cfg.token) return jsonRes({ ok: false, error: "GITHUB_TOKEN not configured" }, 503);
    const reqPath = String(url.searchParams.get("path") || "").trim();
    if (reqPath !== "routes-list.json" && !ROUTE_FILE_RE.test(reqPath)) {
      return jsonRes({ ok: false, error: "Path not allowed" }, 400);
    }
    const file = await ghReadTextFile(cfg, reqPath);
    if (!file.ok) return jsonRes({ ok: false, error: file.error }, file.status || 502);
    return jsonRes({ ok: true, missing: Boolean(file.missing), text: file.text || "" });
  }

  return jsonRes({ ok: false, error: "Unknown action" }, 400);
}

export async function onRequestPost(context) {
  const cfg = getRepoConfig(context.env);
  const auth = await verifyAdmin(context.request, cfg);
  if (!auth.ok) return jsonRes({ ok: false, error: auth.error }, auth.status);

  if (!cfg.token) {
    return jsonRes(
      { ok: false, configured: false, error: "GITHUB_TOKEN secret not configured in Cloudflare Pages" },
      503
    );
  }

  let body = null;
  try {
    body = await context.request.json();
  } catch (_) {
    return jsonRes({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const slug = String((body && body.slug) || "").trim().toLowerCase();
  const isNew = Boolean(body && body.isNew);
  const entryIn = (body && body.routeEntry) || {};
  const html = String((body && body.html) || "");
  const imgObj = body && body.image ? body.image : null;

  if (!SLUG_RE.test(slug)) {
    return jsonRes({ ok: false, error: "Invalid route slug" }, 400);
  }
  const name = String(entryIn.name || "").trim().slice(0, 100);
  const km = Math.round(Number(entryIn.km) || 0);
  const time = String(entryIn.time || "").trim().slice(0, 40);
  const cat = String(entryIn.cat || "Nearby Village").trim().slice(0, 50);
  const keywords = String(entryIn.keywords || "").trim().slice(0, 300);
  if (!name || !(km >= 1 && km <= 2000) || !time) {
    return jsonRes({ ok: false, error: "Name, km (1-2000), and travel time are required" }, 400);
  }
  if (!html || html.length > MAX_HTML_LEN || html.indexOf("<!DOCTYPE html>") !== 0) {
    return jsonRes({ ok: false, error: "Invalid route HTML payload" }, 400);
  }

  let finalImg = String(entryIn.img || "dest-village.jpg")
    .trim()
    .replace(/^(\.\.\/)?(assets\/img\/)?/, "");
  if (!/^[a-zA-Z0-9._-]+$/.test(finalImg)) {
    return jsonRes({ ok: false, error: "Invalid image filename" }, 400);
  }

  let imgB64Clean = "";
  let imgExt = "";
  if (imgObj && imgObj.b64) {
    imgExt = String(imgObj.ext || "jpg").trim().toLowerCase();
    if (!ALLOWED_EXT.has(imgExt)) {
      return jsonRes({ ok: false, error: "Unsupported image format" }, 400);
    }
    imgB64Clean = String(imgObj.b64).replace(/\s/g, "");
    if (!/^[A-Za-z0-9+/=]+$/.test(imgB64Clean) || imgB64Clean.length > MAX_IMG_B64_LEN) {
      return jsonRes({ ok: false, error: "Image too large or invalid base64 (max ~350 KB)" }, 400);
    }
    finalImg = `route-${slug}.${imgExt === "jpeg" ? "jpg" : imgExt}`;
  }

  // 1) Read current routes-list.json + optional sitemap.xml
  const rlFile = await ghReadTextFile(cfg, "routes-list.json");
  if (!rlFile.ok || rlFile.missing) {
    return jsonRes({ ok: false, error: `routes-list.json read failed: ${rlFile.error || "missing"}` }, 502);
  }
  let freshList;
  try {
    freshList = JSON.parse(rlFile.text);
    if (!Array.isArray(freshList)) throw new Error("not array");
  } catch (_) {
    return jsonRes({ ok: false, error: "routes-list.json is corrupted JSON" }, 502);
  }

  const newEntry = { name, slug, km, time, cat, img: finalImg, keywords };
  const idx = freshList.findIndex((x) => x && x.slug === slug);
  if (idx !== -1) freshList[idx] = newEntry;
  else freshList.push(newEntry);

  const pagePath = `routes/bandikui-to-${slug}-taxi.html`;
  const treeItems = [
    { path: "routes-list.json", mode: "100644", type: "blob", content: JSON.stringify(freshList, null, 2) + "\n" },
    { path: pagePath, mode: "100644", type: "blob", content: html },
  ];

  // 2) Add new route URL to sitemap.xml when needed
  if (isNew || idx === -1) {
    const smFile = await ghReadTextFile(cfg, "sitemap.xml");
    if (smFile.ok && !smFile.missing && smFile.text.includes("</urlset>")) {
      const locUrl = `${cfg.baseSiteUrl}/${pagePath}`;
      if (!smFile.text.includes(locUrl)) {
        const today = new Date().toISOString().slice(0, 10);
        const newSm = smFile.text.replace(
          "</urlset>",
          `  <url><loc>${locUrl}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>\n</urlset>`
        );
        treeItems.push({ path: "sitemap.xml", mode: "100644", type: "blob", content: newSm });
      }
    }
  }

  // 3) Create single atomic commit via Git Data API (1 Cloudflare deploy instead of 4!)
  const refRes = await ghApi(cfg, `/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
  if (!refRes.ok || !refRes.data || !refRes.data.object || !refRes.data.object.sha) {
    return jsonRes({ ok: false, error: `Git ref read failed: ${(refRes.data && refRes.data.message) || refRes.status}` }, 502);
  }
  const headSha = refRes.data.object.sha;

  const commitRes = await ghApi(cfg, `/git/commits/${headSha}`);
  if (!commitRes.ok || !commitRes.data || !commitRes.data.tree || !commitRes.data.tree.sha) {
    return jsonRes({ ok: false, error: `Git commit read failed: ${(commitRes.data && commitRes.data.message) || commitRes.status}` }, 502);
  }
  const baseTreeSha = commitRes.data.tree.sha;

  if (imgB64Clean) {
    const blobRes = await ghApi(cfg, "/git/blobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: imgB64Clean, encoding: "base64" }),
    });
    if (!blobRes.ok || !blobRes.data || !blobRes.data.sha) {
      return jsonRes({ ok: false, error: `Image blob failed: ${(blobRes.data && blobRes.data.message) || blobRes.status}` }, 502);
    }
    treeItems.push({ path: `assets/img/${finalImg}`, mode: "100644", type: "blob", sha: blobRes.data.sha });
  }

  const treeRes = await ghApi(cfg, "/git/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
  });
  if (!treeRes.ok || !treeRes.data || !treeRes.data.sha) {
    return jsonRes({ ok: false, error: `Git tree failed: ${(treeRes.data && treeRes.data.message) || treeRes.status}` }, 502);
  }

  const msg = `route-cms: ${isNew || idx === -1 ? "add" : "update"} ${name} (${slug})`;
  const newCommitRes = await ghApi(cfg, "/git/commits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: msg, tree: treeRes.data.sha, parents: [headSha] }),
  });
  if (!newCommitRes.ok || !newCommitRes.data || !newCommitRes.data.sha) {
    return jsonRes({ ok: false, error: `Git commit failed: ${(newCommitRes.data && newCommitRes.data.message) || newCommitRes.status}` }, 502);
  }

  const updRefRes = await ghApi(cfg, `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sha: newCommitRes.data.sha, force: false }),
  });
  if (!updRefRes.ok) {
    return jsonRes({ ok: false, error: `Git ref update failed: ${(updRefRes.data && updRefRes.data.message) || updRefRes.status}` }, 502);
  }

  return jsonRes({
    ok: true,
    commitSha: newCommitRes.data.sha,
    img: finalImg,
    slug,
    pagePath,
    routesList: freshList,
  });
}
