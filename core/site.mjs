// What every Maayin business shares: reading content, safe HTML, photos, addresses and the head of a page.
// Nothing here decides how a page looks. That is up to the folder of each business in /brands.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
export const read = (name) => json(`content/${name}.json`);
export const settings = read('settings');
export const company = settings.company_name || 'Maayin';

/* ---------- the small texts ---------- */

// words-data.js is written before anything reads it: see words.js.
export const changes = existsSync(new URL('../content/words.json', import.meta.url)) ? read('words') : {};
const names = Object.fromEntries(['improvement', 'interior', 'baby', 'bazaar', 'pets'].map((id) => [id, read(id).brand_name || company]));
writeFileSync(new URL('../words-data.js', import.meta.url), `export default ${JSON.stringify({ changes, site: { company, logo: settings.logo || '', names } })};\n`);
const { words } = await import('../words.js');
/** tx('Add to bag') gives the owner's wording, safe to put in HTML. tx.raw gives it as plain text. */
function speak(part) {
  const raw = words(part);
  return Object.assign((text, values) => esc(raw(text, values)), { raw });
}
/** For the folder of one business. */
export const textsOf = speak;
// The shared templates speak for the business that is being built.
let now = speak('maayin');
export const speakFor = (id) => (now = speak(id));
export const tx = Object.assign((text, values) => now(text, values), { raw: (text, values) => now.raw(text, values) });

/* ---------- text ---------- */

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const when = (value, html) => (value ? html : '');
export const paragraphs = (text) =>
  String(text ?? '')
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
export const link = (url) => (/^(https?:|mailto:|tel:|#|\/)/i.test(url ?? '') ? url : `https://${url}`);
export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
export const inPage = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

/* ---------- photos and colors ---------- */

// Unsplash can resize its own photos, so phones download small ones.
// Photos uploaded in /admin are already shrunk by the editor.
export function img(src, alt, { sizes = '100vw', eager = false, position = '' } = {}) {
  if (!src) return '';
  let srcset = '';
  let url = src;
  if (/^https:\/\/images\.unsplash\.com\//.test(src)) {
    const at = (w) => {
      const u = new URL(src);
      u.searchParams.set('w', w);
      return u.href;
    };
    srcset = ` srcset="${[320, 480, 800, 1200, 1800].map((w) => `${esc(at(w))} ${w}w`).join(', ')}" sizes="${sizes}"`;
    url = at(1200);
  }
  return `<img src="${esc(url)}"${srcset} alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${when(position, ` style="object-position:${position}"`)}>`;
}

export const hex = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback);
function luminance(colour) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colour.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Dark or light text, whichever is easier to read on the chosen color.
export const readableOn = (colour) => (luminance(colour) > 0.22 ? '#14191C' : '#FFFFFF');

/* ---------- where each business lives ---------- */

// brands.json holds the folder of every business and, once it has one, its own address.
// BRAND=baby builds only that business, for a website of its own.
export const places = json('brands.json');
export const only = process.env.BRAND || '';
if (only && !places[only]) throw new Error(`BRAND is "${only}". Choose one of: ${Object.keys(places).join(', ')}.`);
const here = (process.env.URL ?? '').replace(/\/$/, '');
const address = (id) => (places[id].address ?? '').replace(/\/$/, '');
const alone = (id) => only === id || (!only && Boolean(address(id)));

/** Links inside a business start with this: "/baby" for now, nothing once it has its own address. */
export const root = (id) => (alone(id) ? '' : places[id].folder.replace(/\/$/, ''));
/** The front page of one business, linked from another. */
export function home(id, from = 'maayin') {
  if (id === from) return `${root(id)}/`;
  if (address(id)) return `${address(id)}/`;
  const near = !only && (from === 'maayin' || !address(from));
  return `${near ? '' : address('maayin') || here}${places[id].folder}`;
}
/** The full public address of a page, for search engines. Empty on your own computer. */
export function publicUrl(id, path = '/') {
  const base = address(id) || (only && only !== id ? address('maayin') : here);
  return base ? `${base}${alone(id) ? '' : places[id].folder.replace(/\/$/, '')}${path}` : '';
}
export const absolute = (url) => (/^https?:/.test(url ?? '') ? url : url ? `${here}${url}` : '');

/* ---------- writing pages ---------- */

export const listed = []; // for sitemap.xml
/** Saves a page of a business. The path starts at the front page of that business. */
export function write(id, path, html) {
  const folder = `dist${only === id ? '' : places[id].folder.replace(/\/$/, '')}${path}`;
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}index.html`, html);
}

/**
 * The outside of every page: title, search and sharing details, styles.
 * brand: { id, label, color, preload, css } from the folder of the business.
 */
export function document(brand, { title, description = '', path = '/', image = '', index = true, data = [], body, attrs = '', style = '', sheets = [], scripts = '' }) {
  const url = publicUrl(brand.id, path);
  if (index && url) listed.push(url);
  const picture = absolute(image || settings.seo?.share_image);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${when(description, `<meta name="description" content="${esc(description)}">`)}
${index ? when(url, `<link rel="canonical" href="${esc(url)}">`) : '<meta name="robots" content="noindex">'}
<meta property="og:site_name" content="${esc(brand.label)}">
<meta property="og:title" content="${esc(title)}">
${when(description, `<meta property="og:description" content="${esc(description)}">`)}
<meta property="og:type" content="website">
${when(url, `<meta property="og:url" content="${esc(url)}">`)}
${when(picture, `<meta property="og:image" content="${esc(picture)}">\n<meta name="twitter:card" content="summary_large_image">`)}
${when(index && data.length, data.map((d) => `<script type="application/ld+json">${inPage({ '@context': 'https://schema.org', ...d })}</script>`).join('\n'))}
<meta name="theme-color" content="${brand.color}">
<link rel="icon" href="${esc(settings.logo || '/favicon.svg')}">
<link rel="preconnect" href="https://images.unsplash.com">
${brand.preload.map((f) => `<link rel="preload" href="/fonts/${f}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="/core.css">
${sheets.map((name) => `<link rel="stylesheet" href="/${name}.css">\n`).join('')}<link rel="stylesheet" href="/${brand.id}.css">
${when(style, `<style>${style}</style>`)}
</head>
<body class="${brand.id}"${attrs}>
<a class="skip" href="#main">${tx('Skip to content')}</a>
${body}
${when(changes[brand.id], `<script type="application/json" id="words">${inPage(changes[brand.id] ?? {})}</script>`)}
${when(scripts, `<script src="/texts.js" defer></script>\n${scripts}`)}
</body>
</html>`;
}

/**
 * The same logo with other colors, for a business whose own color would swallow them. swap: { '#OLD': '#NEW' }
 * Gives the address of the new file and what is in it, or nothing when the logo is a photo or has other colors.
 */
export function recolored(id, swap) {
  const file = new URL(`../static${settings.logo}`, import.meta.url);
  if (!/^\/[\w./-]+\.svg$/i.test(settings.logo ?? '') || !existsSync(file)) return null;
  const drawing = readFileSync(file, 'utf8');
  if (!Object.keys(swap).every((from) => drawing.toLowerCase().includes(from.toLowerCase()))) return null;
  return { url: `/${id}-logo.svg`, drawing: drawing.replace(/#[0-9a-f]{6}\b/gi, (c) => swap[c.toUpperCase()] ?? c) };
}

/** What customers get while a website is under construction: its own look, how to reach us, and nothing to click through to. */
export function closedPage(brand) {
  speakFor(brand.id);
  return document(brand, {
    title: `${tx.raw('Under construction')} | ${brand.label}`,
    index: false,
    style: brand.style,
    attrs: ' data-page="closed"',
    body: `<main class="closed" id="main">${settings.logo ? `<img src="${esc(brand.logo || settings.logo)}" alt="${esc(company)}" width="147" height="118">` : ''}
  ${brand.short === company ? '' : `<p class="closed-name">${esc(brand.short)}</p>`}<h1>${tx('Under construction')}</h1><p>{{message}}</p>
  ${when(settings.phone || settings.email, `<p class="links">${contactLinks()}</p>`)}</main>`,
  });
}
/** Where a website is, for the function that closes it. */
export const placeOf = (id) => ({ folder: alone(id) ? '/' : places[id].folder, alone: only === id, host: !only && address(id) ? new URL(address(id)).host : '' });

/* ---------- the thread that ties the businesses together ---------- */

export const brands = {}; // filled in by build.mjs: every business that is on the website
const policyTexts = read('policies');
export const policies = ['refunds', 'delivery', 'privacy'].map((id) => ({ ...policyTexts[id], url: `/${id}/` })).filter((p) => p.title && p.sections?.length);
export const policiesUpdated = policyTexts.updated;
export const social = (settings.social ?? []).filter((x) => x.url && x.name);

/** The logo and the name are one link, to the front page of this business. */
export const lockup = (brand) => `<a class="lockup" href="${root(brand.id)}/">${when(settings.logo, `<span class="logo${when(brand.logo, ' recolored')}"><img src="${esc(brand.logo || settings.logo)}" alt="${esc(company)}" width="97" height="78"></span>`)}<span class="name">${esc(brand.short)}</span></a>`;
export const contactLinks = () => [settings.phone && `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`, settings.email && `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`].filter(Boolean).join('');
export const policyLinks = () => policies.map((p) => `<a href="${p.url}">${esc(p.title)}</a>`).join('');
export const socialLinks = () => social.map((x) => `<a href="${esc(link(x.url))}" rel="noopener">${esc(x.name)}</a>`).join('');
/** Each business stands on its own. This one link, at the bottom of its pages, leads to the main site and the others. */
export const mainSite = (brand) => `<a class="main-site" href="${esc(home('maayin', brand.id))}">${tx('Explore our other businesses')}</a>`;
export const copyright = (brand) => `&copy; ${new Date().getFullYear()} ${esc(brand.label)}`;
export const parentCompany = () => ({ '@type': 'Organization', name: company, url: publicUrl('maayin') || undefined });

// Two colors of every business can be changed in /admin. The rest of its palette is in its own style.css.
export function colours(content, names = { background: '--ground', accent: '--accent' }) {
  const c = content.colours ?? {};
  const rules = Object.entries(names).flatMap(([key, variable]) => (hex(c[key]) ? [`${variable}:${c[key]}`, `${variable.replace('--', '--on-')}:${readableOn(c[key])}`] : []));
  return rules.length ? `:root{${rules.join(';')}}` : '';
}
