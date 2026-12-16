import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import sharp from "sharp";

// Only directory-approved institutional sites and assets referenced by their public homepage are read.
const schoolDomain =
  /(?:\.(?:es|ms|hs|sc|edu|go|ac)\.kr|\.(?:edunet\.net|gyo6\.net|busanedu\.net|jbedu\.kr|djsch\.kr|gpoe\.kr|(?:ice|sjedu|cne|cae)(?:hs|ms|es|sc)\.kr|goe(?:hs|sw|yi|gy|gn|sn|pt|bc|pj|gh|as|ay|sh|dy|gu|ujb|an|ic|gm|pc|yj|yp|gp|yc)\.kr)|\.school\.kr)$/i;
const denied = new BlockList();
for (const [ip, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  denied.addSubnet(ip, prefix);
export function isPublicAddress(address: string) {
  return isIPv4(address) && !denied.check(address);
}
export function schoolUrl(raw: string, base?: URL) {
  try {
    const url = new URL(raw.replaceAll("&amp;", "&"), base);
    if (
      !/^https?:$/.test(url.protocol) ||
      !schoolDomain.test(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    url.protocol = "https:";
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

type SchoolResource = { url: URL; bytes: Buffer; contentType: string };
async function readSchoolResource(
  url: URL,
  size: number,
  signal: AbortSignal,
  redirects = 0,
): Promise<SchoolResource> {
  // Pin the resolved public address for this connection. TLS still validates the institutional hostname.
  signal.throwIfAborted();
  const addresses = await new Promise<{ address: string }[]>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    lookup(url.hostname, { all: true, family: 4 })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
  if (!addresses.length || !addresses.every(({ address }) => isPublicAddress(address)))
    throw new Error("School site unavailable");
  signal.throwIfAborted();
  const resource = await new Promise<SchoolResource | URL>((resolve, reject) => {
    const req = request(
      {
        hostname: addresses[0].address,
        servername: url.hostname,
        path: url.pathname + url.search,
        signal,
        headers: {
          host: url.hostname,
          accept: "*/*",
          "accept-encoding": "identity",
          "user-agent": "Mozilla/5.0 (compatible; SchoolGarden/1.0)",
        },
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode <= 399) {
          const next = res.headers.location && schoolUrl(res.headers.location, url);
          res.destroy();
          if (!next || redirects >= 3) reject(new Error("School redirect unavailable"));
          else resolve(next);
          return;
        }
        if (res.statusCode !== 200 || Number(res.headers["content-length"]) > size) {
          res.destroy();
          reject(new Error("School content unavailable"));
          return;
        }
        let length = 0;
        const chunks: Buffer[] = [];
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          length += chunk.length;
          if (length > size) res.destroy(new Error("School resource too large"));
          else chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({
            url,
            bytes: Buffer.concat(chunks),
            contentType: String(res.headers["content-type"] ?? ""),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
  return resource instanceof URL ? readSchoolResource(resource, size, signal, redirects + 1) : resource;
}

function attr(tag: string, key: string) {
  const match = tag.match(new RegExp(`(?:^|\\s)${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}
const hero =
  /visual|hero|main[-_ ]?(?:img|photo|slide|picture)|(?:img|slide)[-_ ]?main|슬라이드|메인\s*(?:이미지|사진|비주얼)/i;
const facade =
  /학교\s*(?:전경|외관|정면|풍경)|본관|교사\s*전경|전경|facade|campus[-_ ]?(?:view|photo)|school[-_ ]?(?:view|building)/i;
const exclude =
  /(?:logo|badge|icon|symbol|quick|thumb|button|popup|banner|\/bbs\/|\/board\/|\.svg\b|\.gif\b|로고|교표|아이콘|버튼|팝업|배너|행사|학생회|교직원|졸업식|입학식|단체사진|학예|대회|체험|홍보|카드뉴스)/i;
export function homepageImageCandidates(html: string, base: URL) {
  const options = new Map<string, { url: string; label: string; score: number }>();
  const add = (raw: string, clue: string, context = "", openGraph = false) => {
    if (!raw || exclude.test(raw + " " + clue)) return;
    const url = schoolUrl(raw, base);
    if (!url) return;
    const evidence = raw + " " + clue;
    const score = facade.test(evidence)
      ? 5
      : hero.test(evidence)
        ? 4
        : hero.test(context)
          ? 3
          : openGraph
            ? 1
            : 0;
    if (!score || (options.get(url.href)?.score ?? 0) >= score) return;
    options.set(url.href, {
      url: url.href,
      label: score === 5 ? "학교 전경 후보" : "공식 홈페이지 대표 이미지 후보",
      score,
    });
  };
  const safeHtml = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script\s*>/gi, "");
  for (const match of safeHtml.matchAll(/<img\b[^>]{1,2400}>|<meta\b[^>]{1,1200}>/gi)) {
    const tag = match[0];
    if (/^<meta/i.test(tag)) {
      if (attr(tag, "property").toLowerCase() === "og:image") add(attr(tag, "content"), "", "", true);
    } else {
      const clue = [attr(tag, "alt"), attr(tag, "class"), attr(tag, "title")].join(" ");
      const context = safeHtml.slice(Math.max(0, match.index - 230), match.index);
      add(
        attr(tag, "data-src") ||
          attr(tag, "data-lazy") ||
          attr(tag, "data-lazy-src") ||
          attr(tag, "data-original") ||
          attr(tag, "src"),
        clue,
        context,
      );
    }
  }
  for (const match of safeHtml.matchAll(/url\(\s*['"]?([^)'"\s]{1,600})['"]?\s*\)/gi)) {
    add(match[1], "", safeHtml.slice(Math.max(0, match.index - 180), match.index));
  }
  return [...options.values()].sort((a, b) => b.score - a.score).slice(0, 4);
}

function htmlText(resource: SchoolResource) {
  const prefix = resource.bytes.subarray(0, 1500).toString("latin1");
  const korean = /charset\s*=\s*['"]?\s*(?:euc[-_]?kr|ks_c_5601|cp949)/i.test(
    resource.contentType + " " + prefix,
  );
  return new TextDecoder(korean ? "euc-kr" : "utf-8").decode(resource.bytes);
}
function landingPage(html: string, base: URL) {
  const meta = html.match(/<meta\b[^>]*http-equiv\s*=\s*['"]?refresh\b[^>]*>/i)?.[0];
  const target = meta && attr(meta, "content").match(/^\s*[0-3]\s*;\s*url\s*=\s*(.+)$/i)?.[1];
  const scriptLanding =
    html.length < 12000 &&
    html.match(/(?:location\.(?:href\s*=|replace\s*\()|location\s*=)\s*["']([^"']{1,350})["']/i)?.[1];
  const path = target || scriptLanding;
  return path ? schoolUrl(path, base) : null;
}

// If a school is missing from the cached directory, consult only its public
// landing page. Never request a pasted query string, private page or file.
// This title is only a hint; the live NEIS record must also match the site.
export async function discoverSchoolName(site: URL, signal: AbortSignal) {
  const home = schoolUrl(site.href);
  if (!home) return;
  const shared = /^school\.(?:gyo6\.net|jbedu\.kr|busanedu\.net|(?:cbe|use|jje)\.go\.kr)$/.test(
    home.hostname,
  );
  const schoolPath = home.pathname.split("/")[1] ?? "";
  if (
    shared
      ? !/^[a-z\d_-]{2,60}$/i.test(schoolPath)
      : !/^(?:www\.)?[a-z\d-]+(?:\.[a-z\d-]+)?\.(?:es|ms|hs|sc)\.kr$/.test(home.hostname)
  )
    return;
  const start = new URL(shared ? "/" + schoolPath + "/" : "/", home);
  let page = await readSchoolResource(start, 680_000, signal);
  let html = htmlText(page);
  const next = landingPage(html, page.url);
  if (next && next.hostname === home.hostname && next.href !== page.url.href) {
    page = await readSchoolResource(next, 680_000, signal);
    html = htmlText(page);
  }
  const title = html.match(/<title\b[^>]*>([^<]{1,240})<\/title\s*>/i)?.[1];
  const og = html.match(/<meta\b[^>]{0,600}\bog:site_name\b[^>]{0,600}>/i)?.[0];
  return [title, og && attr(og, "content")]
    .join(" ")
    .match(/[가-힣a-zA-Z\d·]{1,45}(?:초등학교|중학교|고등학교)/)?.[0];
}

// Gwangju/Jeonnam's new school sites insert the main photograph after
// loading the page. Read only the same school's public main-page visuals.
// No script execution, gallery, noticeboard or login data is needed.
export function visualPage(html: string, base: URL) {
  if (
    !/^[a-z0-9-]+\.jge\.(?:es|ms|hs|sc)\.kr$/i.test(base.hostname) ||
    !/<div\b[^>]{0,120}\bid=['"]react-root['"]/i.test(html)
  )
    return;
  const id = html.match(/\bwindow\.sysId\s*=\s*["']([a-z0-9_-]{2,64})["']/i)?.[1];
  if (!id || base.pathname !== "/" + id + "/main.do") return;
  return new URL("/" + id + "/builder/info.do", base);
}

export function schoolVisuals(data: unknown, page: URL) {
  const id = page.pathname.split("/")[1];
  const photos: ReturnType<typeof homepageImageCandidates> = [];
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  function visit(node: unknown, depth: number) {
    if (!record(node) || depth > 10 || photos.length >= 3) return;
    const attrs = node.attributes;
    if (
      typeof node.type === "string" &&
      /^visual-\d+$/.test(node.type) &&
      record(attrs) &&
      attrs.sysId === id &&
      Array.isArray(attrs.items)
    ) {
      for (const item of attrs.items.slice(0, 4)) {
        if (
          !record(item) ||
          typeof item.src !== "string" ||
          !item.src.startsWith("/upload/" + id + "/builder/") ||
          !/^\/upload\/[a-z0-9_-]+\/builder\/[a-z\d_-]{3,200}\.(?:jpe?g|png|webp)$/i.test(item.src) ||
          (typeof item.alt === "string" && exclude.test(item.alt))
        )
          continue;
        const url = new URL(item.src, page).href;
        if (!photos.some((p) => p.url === url))
          photos.push({ url, label: "학교 홈페이지 대표 사진 후보", score: 4 });
      }
    }
    if (Array.isArray(node.components))
      node.components.slice(0, 100).forEach((child) => visit(child, depth + 1));
  }
  if (record(data) && data.resultAt === "Y" && record(data.wbldData) && Array.isArray(data.wbldData.pages)) {
    for (const p of data.wbldData.pages.slice(0, 4))
      if (record(p) && p.type === "main") visit(p.component, 0);
  }
  return photos.slice(0, 3);
}

export type SchoolPhoto = { url: string; originalUrl: string; label: string };
export async function discoverSchoolPhotos(homepage: string, signal: AbortSignal): Promise<SchoolPhoto[]> {
  const home = schoolUrl(homepage);
  if (!home) return [];
  let page = await readSchoolResource(home, 680_000, signal);
  let html = htmlText(page);
  let candidates = homepageImageCandidates(html, page.url);
  const next = !candidates.length && landingPage(html, page.url);
  if (next && next.href !== page.url.href) {
    page = await readSchoolResource(next, 680_000, signal);
    html = htmlText(page);
    candidates = homepageImageCandidates(html, page.url);
  }
  const pageData = visualPage(html, page.url);
  if (pageData) {
    try {
      const visualData = await readSchoolResource(pageData, 500_000, signal);
      if (visualData.url.href === pageData.href) {
        const visual = schoolVisuals(JSON.parse(htmlText(visualData)), page.url);
        candidates = [...visual, ...candidates.filter((v) => !visual.some((p) => p.url === v.url))].slice(
          0,
          4,
        );
      }
    } catch {
      /* A static school photo may still be available. */
    }
  }
  const images = await Promise.allSettled(
    candidates.map(async (item) => {
      const image = await readSchoolResource(new URL(item.url), 3_000_000, signal);
      const pipeline = sharp(image.bytes, { limitInputPixels: 24_000_000, failOn: "error" });
      const meta = await pipeline.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
        !meta.height ||
        !meta.width ||
        meta.width < 400 ||
        meta.height < 150 ||
        meta.width / meta.height < 1.2
      )
        return null;
      const jpeg = await pipeline
        .rotate()
        .resize({ width: 1050, height: 740, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 78 })
        .toBuffer();
      return {
        url: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
        originalUrl: image.url.href,
        label: item.label,
      };
    }),
  );
  return images.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : [])).slice(0, 3);
}
