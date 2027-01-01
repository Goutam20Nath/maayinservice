// Turns the files in /content into the finished website in /dist.
// Netlify runs this by itself every time something is saved in /admin or pushed to GitHub.
//   node build.mjs              builds every business
//   BRAND=baby node build.mjs   builds one business as a website of its own
import { readFileSync, readdirSync, writeFileSync, cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { brands, places, only, listed, settings, company, esc, hex, readableOn, publicUrl, closedPage, placeOf, textsOf } from './core/site.mjs';
import { wording } from './core/wording.mjs';

const ids = Object.keys(places);
const modules = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await import(`./brands/${id}/brand.mjs`)])));
// A shop that is switched off in /admin is neither built nor linked to.
for (const id of ids) if (modules[id].brand.visible !== false) brands[id] = modules[id].brand;

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('static', 'dist', { recursive: true });
cpSync('words.js', 'dist/words.js');
cpSync('words-data.js', 'dist/words-data.js');
writeFileSync('dist/vendors/words.js', "export * from '/words.js';\n");
writeFileSync('dist/admin/words.json', JSON.stringify(wording())); // what the page Words lists
cpSync('vendor-fields.mjs', 'dist/vendors/fields.js');
cpSync('catalogue.mjs', 'dist/catalogue.js'); // the admin page reads products the same way
cpSync('core/core.css', 'dist/core.css');
cpSync('core/shop.css', 'dist/shop.css');
cpSync('core/service.css', 'dist/service.css');
for (const id of ids) {
  cpSync(`brands/${id}/fonts`, 'dist/fonts', { recursive: true });
  cpSync(`brands/${id}/style.css`, `dist/${id}.css`);
  if (existsSync(`brands/${id}/script.js`)) cpSync(`brands/${id}/script.js`, `dist/${id}.js`);
}

for (const id of ids) if (brands[id] && (!only || only === id)) modules[id].build();
modules.maayin.buildShared((path, html) => {
  mkdirSync(dirname(`dist/${path}`), { recursive: true });
  writeFileSync(`dist/${path}`, html);
});

// Pages that are not written by a business: their title, icon and the note for browsers without JavaScript.
for (const [file, part, title, note] of [['account', 'account', 'Your account', 'Your account needs JavaScript.'], ['vendors/area', 'vendors', 'Vendor area', 'The vendor area needs JavaScript.'], ['admin']]) {
  const path = `dist/${file}/index.html`;
  const tx = part && textsOf(part);
  let page = readFileSync(path, 'utf8').replaceAll('%logo%', () => esc(settings.logo || '/favicon.svg'));
  if (tx) page = page.replaceAll('%title%', () => `${tx(title)} | ${esc(company)}`).replaceAll('%note%', () => tx(note));
  writeFileSync(path, page);
}

const ink = hex(settings.icon_colour, '#222816');
writeFileSync(
  'dist/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="${ink}"/><text x="16" y="23" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="20" fill="${readableOn(ink)}">${esc([...company][0] ?? '')}</text></svg>`,
);

/* ---------- addresses ---------- */

// A business with its own address keeps working under its old one, and the other way round.
// The functions always say "/baby/…", so those links must work everywhere.
const rules = [];
if (only) {
  const old = places[only].folder.replace(/\/$/, '');
  if (old) rules.push(`${old}/* /:splat 301!`, `${old} / 301!`);
} else {
  const moved = ids.filter((id) => brands[id] && places[id].address && id !== 'maayin');
  for (const id of moved) {
    const at = places[id].address.replace(/\/$/, '');
    const old = places[id].folder.replace(/\/$/, '');
    rules.push(`${at}${old}/* ${at}/:splat 301!`, `${at}/ ${old}/ 200!`, `${at}/shop/* ${old}/shop/:splat 200!`, `${at}/bag/* ${old}/bag/:splat 200!`, `${at}/* ${old}/:splat 200`);
  }
  for (const id of moved) rules.push(`${places[id].folder}* ${places[id].address.replace(/\/$/, '')}/:splat 301!`);
}
if (rules.length) writeFileSync('dist/_redirects', `${rules.join('\n')}\n`);

// For search engines. Only pages that may be listed are in it.
if (listed.length) writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
const front = publicUrl(only || 'maayin');
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n${front ? `Sitemap: ${new URL('/sitemap.xml', front).href}\n` : ''}`);

/* ---------- for the functions ---------- */

// The notices for websites that are under construction. See netlify/edge-functions/closed.js.
writeFileSync('netlify/closed.json', JSON.stringify({ words: textsOf('maayin').raw('We are working on this website and will be back soon.'), sites: Object.fromEntries(ids.filter((id) => brands[id] && (!only || only === id)).map((id) => [id, { ...placeOf(id), html: closedPage(brands[id]) }])) }));

// Tells the admin functions which GitHub repository Netlify is building from.
const repo =
  process.env.CMS_REPO || (process.env.REPOSITORY_URL ?? '').match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1];
const branch = process.env.CMS_BRANCH || (process.env.CONTEXT === 'production' && process.env.BRANCH) || 'main';
if (!repo) console.warn('No GitHub repository found, so /admin cannot save yet. This is normal on your own computer.');
const site = JSON.stringify({ repo: repo ?? '', branch, url: process.env.URL ?? '' });
writeFileSync('dist/admin/site.json', site);
// The functions read these: where to publish, and the content as it is on the website now.
writeFileSync('netlify/site.json', site);
writeFileSync('netlify/content.json', JSON.stringify(Object.fromEntries(readdirSync('content').filter((f) => f.endsWith('.json')).map((f) => [`content/${f}`, JSON.parse(readFileSync(`content/${f}`, 'utf8'))]))));
