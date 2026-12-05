// Builds the plain HTML version in site/ from the Markdown articles in src/content/blog:
// one page per article, the writing and research indexes, rss.xml, and sitemap.xml.
// The home and work pages (site/index.html, site/work/index.html) are written by hand.
// Usage: npm run build:plain   (or: node scripts/build-plain-site.mjs .)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const root = resolve(process.argv[2] || '.');
const req = createRequire(join(root, 'package.json'));
const yaml = req('js-yaml');
const { unified } = await import(req.resolve('unified'));
const remarkParse = (await import(req.resolve('remark-parse'))).default;
const remarkGfm = (await import(req.resolve('remark-gfm'))).default;
const remarkRehype = (await import(req.resolve('remark-rehype'))).default;
const rehypeStringify = (await import(req.resolve('rehype-stringify'))).default;

const SITE = 'https://iefan.net';
const src = join(root, 'src/content/blog');
const out = join(root, 'site');
const md = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeStringify);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const long = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const posts = readdirSync(src).filter((f) => f.endsWith('.md')).map((f) => {
  const raw = readFileSync(join(src, f), 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const fm = yaml.load(m[1]);
  return { slug: f.replace(/\.md$/, ''), ...fm, kind: fm.kind || 'note', body: String(md.processSync(m[2])) };
}).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate) || a.title.localeCompare(b.title));

const head = (title, description, path) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
<link rel="alternate" type="application/rss+xml" title="Iefan" href="/rss.xml">
</head>
<body>
`;
const nav = `<p><a href="/">Iefan</a> · <a href="/work/">Work</a> · <a href="/blog/">Writing</a> · <a href="/research/">Research</a></p>\n`;
const foot = `
<hr>
<p><a href="/">Home</a> · <a href="mailto:iefan.work@gmail.com">Email</a> · <a href="https://github.com/iefanx">GitHub</a> · <a href="/rss.xml">RSS</a></p>

</body>
</html>
`;

for (const p of posts) {
  const path = `/blog/${p.slug}/`;
  const meta = [long(p.pubDate), p.status, (p.topics || []).join(', ')].filter(Boolean).join(' · ');
  const updated = p.updatedDate ? `<br>Revised ${long(p.updatedDate)}` : '';
  const research = p.kind === 'research'
    ? `<p><strong>Research question:</strong> ${esc(p.researchQuestion || '')}<br>
<strong>Method:</strong> ${esc(p.method || '')}<br>
<strong>Evaluation:</strong> ${esc(p.evaluation || '')}</p>
<p><em>This is a research proposal. It describes a question and how to test it, and does not report results.</em></p>\n`
    : '';
  const html = head(`${p.title} · Iefan`, p.description, path) + nav + `
<article>
<h1>${esc(p.title)}</h1>
<p>${esc(meta)}${updated}</p>
<p><em>${esc(p.description)}</em></p>
${research}
${p.body}
</article>
` + foot;
  mkdirSync(join(out, 'blog', p.slug), { recursive: true });
  writeFileSync(join(out, 'blog', p.slug, 'index.html'), html);
}

const item = (p) => `<li>${iso(p.pubDate)} <a href="/blog/${p.slug}/">${esc(p.title)}</a><br>${esc(p.description)}</li>`;

const notes = posts.filter((p) => p.kind !== 'research');
const research = posts.filter((p) => p.kind === 'research');

writeFileSync(join(out, 'blog/index.html'), head('Writing · Iefan', 'Technical notes, case studies, and essays by Iefan.', '/blog/') + nav + `
<h1>Writing</h1>
<p>Technical notes and case studies from my work on Nostr, Bitcoin, payments, and privacy, plus the occasional essay. Research proposals are listed separately under <a href="/research/">Research</a>.</p>

<ul>
${notes.map(item).join('\n')}
</ul>
` + foot);

mkdirSync(join(out, 'research'), { recursive: true });
writeFileSync(join(out, 'research/index.html'), head('Research · Iefan', 'Open research proposals by Iefan.', '/research/') + nav + `
<h1>Research</h1>
<p>These are open proposals, not finished results. Each states its question, its assumptions, how it would be tested, and what would count as failure. Where something has been prototyped, the proposal says so. None of them report measurements yet.</p>
<p>If you see a missing assumption or a better way to test one of these, I would like to hear it: <a href="mailto:iefan.work@gmail.com">iefan.work@gmail.com</a>.</p>

<ul>
${research.map((p) => `<li>${iso(p.pubDate)} <a href="/blog/${p.slug}/">${esc(p.title)}</a><br>${esc(p.researchQuestion || p.description)}</li>`).join('\n')}
</ul>
` + foot);

// RSS
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>Iefan</title>
<link>${SITE}/</link>
<description>Notes and research on Nostr, Bitcoin, payments, privacy, and on-device software.</description>
<language>en</language>
${posts.map((p) => `<item>
<title>${esc(p.title)}</title>
<link>${SITE}/blog/${p.slug}/</link>
<guid>${SITE}/blog/${p.slug}/</guid>
<pubDate>${new Date(p.pubDate).toUTCString()}</pubDate>
<description>${esc(p.description)}</description>
</item>`).join('\n')}
</channel>
</rss>
`;
writeFileSync(join(out, 'rss.xml'), rss);

const urls = ['/', '/work/', '/blog/', '/research/', ...posts.map((p) => `/blog/${p.slug}/`)];
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`);

// Print a listing for hand-written pages.
for (const p of posts) console.log(`${p.kind.padEnd(8)} ${iso(p.pubDate)} ${p.slug} | ${p.title}`);
