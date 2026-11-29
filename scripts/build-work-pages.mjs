// Plain pages for Google from data/works.json (the homepage shows the same works in a popup, which search
// engines read poorly). Writes work/<category>/index.html and work/<category>/<work>/index.html with the site's
// normal header and footer (taken from 404.html, which uses absolute paths), and refreshes the work pages in
// sitemap.xml. Run: node scripts/build-work-pages.mjs   (GitHub Actions runs it when data/works.json changes)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SITE = "https://xehedihasansawon.github.io";
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (src) => (/^https?:/.test(src) ? src : "/" + String(src).replace(/^\//, ""));
const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10); // Bangladesh date

const data = JSON.parse(read("data/works.json"));
if (!Array.isArray(data.categories) || !Array.isArray(data.works)) throw new Error("data/works.json needs categories and works");

// the page frame: 404.html without its own content
const template = read("404.html");
const mainStart = template.indexOf("  <main");
const mainEnd = template.indexOf("</main>") + "</main>".length;
if (mainStart < 0 || mainEnd < 7) throw new Error("404.html has no <main>");
const head = template.slice(0, mainStart);
const foot = template.slice(mainEnd);

function page({ url, title, description, image, body }) {
  const meta = [
    `  <meta name="description" content="${esc(description)}">`,
    `  <link rel="canonical" href="${SITE}${url}">`,
    '  <meta property="og:type" content="website">',
    `  <meta property="og:title" content="${esc(title)}">`,
    `  <meta property="og:description" content="${esc(description)}">`,
    `  <meta property="og:url" content="${SITE}${url}">`,
    image ? `  <meta property="og:image" content="${SITE}${abs(image)}">` : "",
    '  <meta name="twitter:card" content="summary_large_image">',
  ].filter(Boolean).join("\n");
  return head
    .replace('<meta name="robots" content="noindex,follow">', '<meta name="robots" content="index,follow">')
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>\n${meta}`)
    + `  <main id="main-content" class="shell work-page">\n${body}\n  </main>` + foot;
}

// same order as the homepage rows: featured first (by order), then newest, then order
const worksOf = (slug) => data.works.filter((w) => w.category === slug).sort((a, b) =>
  (b.featured === true) - (a.featured === true)
  || (a.featured ? 0 : String(b.date || "").localeCompare(String(a.date || "")))
  || (Number(a.order) || 0) - (Number(b.order) || 0));
const showsResults = (cat) => cat.type === "case_study" || cat.type === "campaign";
const back = (href, label) => `    <a class="case-back" href="${href}"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-arrow-left"/></svg> ${esc(label)}</a>`;

const card = (cat, w) => `      <a class="card work-card" href="/work/${cat.slug}/${w.slug}/">
        <span class="work-thumb"><img src="${abs(w.thumb || w.cover)}" alt="" loading="lazy" decoding="async">${w.concept ? '<span class="work-concept">Concept</span>' : ""}</span>
        <span class="work-card-body"><span class="work-card-title">${esc(w.title)}</span>${w.short ? `<span class="work-card-short">${esc(w.short)}</span>` : ""}</span>
      </a>`;

function workBody(cat, w) {
  const images = w.images?.length ? w.images : [{ src: w.cover, alt: w.title }];
  const meta = [w.concept ? '<span class="work-concept">Concept</span>' : w.client ? `<span>${esc(w.client)}</span>` : "",
    `<a href="/work/${cat.slug}/">${esc(cat.name)}</a>`, w.date ? `<span>${esc(w.date)}</span>` : ""].filter(Boolean).join("");
  const parts = [
    back(`/work/${cat.slug}/`, `All ${cat.name}`),
    '    <div class="work-detail">',
    `      <div class="work-pics">\n${images.map((im) => `        <figure class="work-slide"><img src="${abs(im.src)}" alt="${esc(im.alt || w.title)}" loading="lazy" decoding="async"></figure>`).join("\n")}\n      </div>`,
    '      <div class="work-info">',
    `        <h1 class="work-title">${esc(w.title)}</h1>`,
    `        <p class="work-meta">${meta}</p>`,
    w.short ? `        <p class="work-short">${esc(w.short)}</p>` : "",
    showsResults(cat) && w.results?.length ? `        <div class="work-results">${w.results.map((r) => `<div><strong>${esc(r.value)}</strong><span>${esc(r.label)}</span></div>`).join("")}</div>` : "",
    w.details ? `        <h2 class="work-label">What I did</h2>\n        <p>${esc(w.details)}</p>` : "",
    w.process ? `        <h2 class="work-label">How I did it</h2>\n        <p>${esc(w.process)}</p>` : "",
    w.tools?.length ? `        <div class="work-tools">${w.tools.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "",
    w.video || w.link ? `        <div class="work-links">${w.video ? `<a class="btn btn-outline btn-sm" href="${esc(w.video)}" target="_blank" rel="noreferrer">Watch the video</a>` : ""}${w.link ? `<a class="btn btn-outline btn-sm" href="${esc(w.link)}" target="_blank" rel="noreferrer">Open the link</a>` : ""}</div>` : "",
    "      </div>",
    "    </div>",
  ];
  return parts.filter(Boolean).join("\n");
}

// write everything fresh, so pages of removed works disappear
const OUT = path.join(ROOT, "work");
fs.rmSync(OUT, { recursive: true, force: true });
const urls = [];
const write = (url, html) => {
  const dir = path.join(ROOT, url);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  urls.push(url);
};
for (const cat of [...data.categories].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))) {
  const works = worksOf(cat.slug);
  if (!works.length) continue;
  write(`/work/${cat.slug}/`, page({
    url: `/work/${cat.slug}/`,
    title: `${cat.name} | MD Mehedi Hasan Sawon`,
    description: `${cat.description ? cat.description + ". " : ""}${works.length} ${works.length === 1 ? "work" : "works"} by MD Mehedi Hasan Sawon, graphic designer and founder of MAAZ STUDIO.`,
    image: works[0].cover,
    body: [back("/#showcase", "Back to the portfolio"),
      '    <p class="eyebrow">Design showcase</p>',
      `    <h1 class="section-title">${esc(cat.name)}</h1>`,
      cat.description ? `    <p class="section-lead">${esc(cat.description)}.</p>` : null,
      `    <div class="work-grid">\n${works.map((w) => card(cat, w)).join("\n")}\n    </div>`].filter(Boolean).join("\n"),
  }));
  for (const w of works) {
    write(`/work/${cat.slug}/${w.slug}/`, page({
      url: `/work/${cat.slug}/${w.slug}/`,
      title: `${w.title} · ${cat.name} | MD Mehedi Hasan Sawon`,
      description: w.short || `${w.title}, ${cat.name.toLowerCase()} by MD Mehedi Hasan Sawon.`,
      image: w.cover,
      body: workBody(cat, w),
    }));
  }
}

// sitemap: the work pages live between two markers
const sitemapFile = path.join(ROOT, "sitemap.xml");
let sitemap = fs.readFileSync(sitemapFile, "utf8").replace(/\r\n/g, "\n");
const block = `  <!-- works:start -->\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`).join("\n")}\n  <!-- works:end -->\n`;
if (sitemap.includes("<!-- works:start -->")) sitemap = sitemap.replace(/  <!-- works:start -->\n[\s\S]*?  <!-- works:end -->\n/, block);
else sitemap = sitemap.replace("</urlset>", block + "</urlset>");
fs.writeFileSync(sitemapFile, sitemap);
console.log(`work pages: ${urls.length} written, sitemap updated`);
