const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const awsAlias = process.env.AWS_BUILDER_ALIAS || "haululazkiyaa";
const mediumUsername = process.env.MEDIUM_USERNAME || "haululazkiyaa";
const timeoutMs = Number(process.env.BLOG_SYNC_TIMEOUT_MS || 15000);

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  const checkedAt = new Date();
  const dataPath = path.join(root, "data/external_blogs.yaml");
  const existingItems = readExistingFallback(dataPath);

  const results = {
    aws: { ok: false, items: [], error: null },
    medium: { ok: false, items: [], error: null },
  };

  try {
    results.aws.items = await fetchAwsBuilderArticles(awsAlias);
    results.aws.ok = true;
  } catch (err) {
    results.aws.error = err.message;
    results.aws.items = existingItems.filter((item) => item.sourceKey === "aws");
    console.warn(`AWS Builder sync failed (keeping ${results.aws.items.length} cached): ${err.message}`);
  }

  try {
    results.medium.items = await fetchMediumArticles(mediumUsername);
    results.medium.ok = true;
  } catch (err) {
    results.medium.error = err.message;
    results.medium.items = existingItems.filter((item) => item.sourceKey === "medium");
    console.warn(`Medium sync failed (keeping ${results.medium.items.length} cached): ${err.message}`);
  }

  if (!results.aws.ok && !results.medium.ok) {
    throw new Error("Both AWS Builder Center and Medium sync failed.");
  }

  const combined = [...results.aws.items, ...results.medium.items].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  // Download cover images locally so static site loads fast & never breaks on hotlinking
  let downloadedImages = 0;
  for (const item of combined) {
    if (!item.remoteThumbnail) continue;
    const localPath = await downloadThumbnail(item.remoteThumbnail, item.id);
    if (localPath) {
      item.thumbnail = localPath.relPath;
      if (localPath.downloaded) downloadedImages += 1;
    } else {
      item.thumbnail = item.remoteThumbnail;
    }
  }

  const yaml = buildYaml(combined);
  fs.mkdirSync(path.dirname(dataPath), { recursive: true });
  fs.writeFileSync(dataPath, yaml, "utf8");

  const report = {
    checkedAt: checkedAt.toISOString(),
    totalArticles: combined.length,
    sources: {
      aws: { alias: awsAlias, ok: results.aws.ok, count: results.aws.items.length, error: results.aws.error },
      medium: { username: mediumUsername, ok: results.medium.ok, count: results.medium.items.length, error: results.medium.error },
    },
    downloadedImages,
  };

  const reportPath = path.join(root, "data/blog/latest-sync.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(
    `Blog sync complete: ${combined.length} articles (AWS Builder: ${results.aws.items.length}, ` +
      `Medium: ${results.medium.items.length}), ${downloadedImages} new thumbnails downloaded.`
  );
}

async function fetchAwsBuilderArticles(alias) {
  const profileRes = await fetchWithTimeout("https://api.builder.aws.com/ums/getProfileByAlias", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ alias }),
  });
  if (!profileRes.ok) {
    throw new Error(`AWS profile lookup failed: ${profileRes.status}`);
  }
  const profileJson = await profileRes.json();
  const userId = profileJson?.profile?.basicInfo?.builderProfileId;
  if (!userId) {
    throw new Error(`builderProfileId not found for alias @${alias}`);
  }

  const articles = [];
  let cursor = null;
  let guard = 0;

  do {
    const params = new URLSearchParams({ pageSize: "20" });
    if (cursor) params.set("cursor", cursor);
    const url = `https://api.builder.aws.com/cs/v2/articles/user/${encodeURIComponent(userId)}?${params}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(`AWS articles fetch failed: ${res.status}`);
    }
    const data = await res.json();
    for (const a of data.articles || []) {
      if (a.status && a.status !== "LIVE") continue;
      const ts = Number(a.lastPublishedAt || a.createdAt || Date.now());
      const isoDate = new Date(ts).toISOString().slice(0, 10);
      const uri = a.uri || a.articleId || "";
      const fullUrl = uri.startsWith("http") ? uri : `https://builder.aws.com${uri}`;
      const tags = (a.tags || []).slice(0, 4).map(formatTag);
      articles.push({
        id: `aws-${shortHash(a.articleId || fullUrl)}`,
        title: cleanText(a.title || "Untitled AWS Article"),
        url: fullUrl,
        date: isoDate,
        source: "AWS Builder",
        sourceKey: "aws",
        summary: truncateText(cleanText(a.description || ""), 185),
        remoteThumbnail: a.heroImageUrl || "",
        thumbnail: "",
        tags,
      });
    }
    cursor = data.cursor || null;
    guard += 1;
  } while (cursor && guard < 10);

  return articles;
}

async function fetchMediumArticles(user) {
  const url = `https://medium.com/feed/@${encodeURIComponent(user)}`;
  const res = await fetchWithTimeout(url, {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml",
      "User-Agent": "Mozilla/5.0 (compatible; haulul-blog-sync/1.0)",
    },
  });
  if (!res.ok) {
    throw new Error(`Medium RSS fetch failed: ${res.status}`);
  }
  const xml = await res.text();
  const items = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const title = extractXmlTag(block, "title");
    const rawLink = extractXmlTag(block, "link");
    const link = rawLink.split("?")[0];
    const pubDate = extractXmlTag(block, "pubDate");
    const content = extractXmlTag(block, "content:encoded") || extractXmlTag(block, "description");
    const categories = [...block.matchAll(/<category>([\s\S]*?)<\/category>/gi)]
      .map((m) => formatTag(stripCdata(m[1])))
      .filter(Boolean)
      .slice(0, 4);

    // Pick first meaningful image (skip 1x1 tracking pixels)
    let imgUrl = "";
    for (const imgMatch of content.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
      const candidate = imgMatch[1];
      if (!candidate.includes("/_/stat?") && !candidate.includes("pixel")) {
        imgUrl = candidate;
        break;
      }
    }

    const parsedDate = pubDate ? new Date(pubDate) : new Date();
    const isoDate = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString().slice(0, 10)
      : parsedDate.toISOString().slice(0, 10);

    // Extract first paragraph text for a crisp excerpt
    const paragraphs = [...content.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => cleanText(stripHtml(m[1])))
      .filter((txt) => txt.length > 30);
    const summaryText = paragraphs[0] || cleanText(stripHtml(content));

    items.push({
      id: `medium-${shortHash(link || title)}`,
      title: cleanText(title || "Untitled Medium Story"),
      url: link,
      date: isoDate,
      source: "Medium",
      sourceKey: "medium",
      summary: truncateText(summaryText, 185),
      remoteThumbnail: imgUrl,
      thumbnail: "",
      tags: categories,
    });
  }

  return items;
}

async function downloadThumbnail(url, slug) {
  try {
    const dir = path.join(root, "static/images/blog/ext");
    fs.mkdirSync(dir, { recursive: true });

    // Check if an already-downloaded file exists for this slug
    for (const ext of ["webp", "jpg", "jpeg", "png"]) {
      const existing = path.join(dir, `${slug}.${ext}`);
      if (fs.existsSync(existing) && fs.statSync(existing).size > 500) {
        return { relPath: `/images/blog/ext/${slug}.${ext}`, downloaded: false };
      }
    }

    const res = await fetchWithTimeout(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; haulul-blog-sync/1.0)" },
    });
    if (!res.ok) return null;

    const ct = (res.headers.get("content-type") || "").toLowerCase();
    let ext = "jpg";
    if (ct.includes("webp") || url.toLowerCase().endsWith(".webp")) ext = "webp";
    else if (ct.includes("png") || url.toLowerCase().endsWith(".png")) ext = "png";

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return null;

    const dest = path.join(dir, `${slug}.${ext}`);
    fs.writeFileSync(dest, buf);
    return { relPath: `/images/blog/ext/${slug}.${ext}`, downloaded: true };
  } catch {
    return null;
  }
}

function buildYaml(items) {
  let out = "# Auto-synced from AWS Builder Center & Medium via scripts/sync-blog.js\n";
  if (!items.length) return `${out}[]\n`;

  for (const item of items) {
    out += `- id: ${JSON.stringify(item.id)}\n`;
    out += `  title: ${JSON.stringify(item.title)}\n`;
    out += `  url: ${JSON.stringify(item.url)}\n`;
    out += `  date: ${JSON.stringify(item.date)}\n`;
    out += `  source: ${JSON.stringify(item.source)}\n`;
    out += `  sourceKey: ${JSON.stringify(item.sourceKey)}\n`;
    out += `  thumbnail: ${JSON.stringify(item.thumbnail || "")}\n`;
    out += `  summary: ${JSON.stringify(item.summary || "")}\n`;
    out += `  tags: ${JSON.stringify(item.tags || [])}\n`;
  }
  return out;
}

function readExistingFallback(filePath) {
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const blocks = raw.split(/\n(?=- id: )/).filter((b) => b.includes("title:"));
    return blocks.map((b) => {
      const get = (k) => {
        const m = b.match(new RegExp(`^\\s*-?\\s*${k}:\\s*(.+)$`, "m"));
        if (!m) return "";
        try { return JSON.parse(m[1]); } catch { return m[1].replace(/^["']|["']$/g, ""); }
      };
      const tags = get("tags");
      return {
        id: get("id"),
        title: get("title"),
        url: get("url"),
        date: get("date"),
        source: get("source"),
        sourceKey: get("sourceKey"),
        thumbnail: get("thumbnail"),
        remoteThumbnail: "",
        summary: get("summary"),
        tags: Array.isArray(tags) ? tags : [],
      };
    });
  } catch {
    return [];
  }
}

function extractXmlTag(xml, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = xml.match(new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return m ? stripCdata(m[1]).trim() : "";
}

function stripCdata(str) {
  return String(str || "").replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1");
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<figure[\s\S]*?<\/figure>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function cleanText(str) {
  return String(str || "").replace(/\s+/g, " ").trim();
}

function truncateText(str, max) {
  if (!str || str.length <= max) return str;
  const cut = str.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function formatTag(tag) {
  return String(tag || "")
    .replace(/[-_]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bAi\b/g, "AI")
    .replace(/\bMl\b/g, "ML")
    .replace(/\bAws\b/g, "AWS")
    .replace(/\bIt\b/g, "IT");
}

function shortHash(str) {
  return crypto.createHash("sha1").update(String(str)).digest("hex").slice(0, 10);
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
