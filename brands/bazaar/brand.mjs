// Maayin Bazaar: a fashion and lifestyle boutique. Large photographs, thin type, and the woven border of a sari as its one ornament.
import { read, esc, when, paragraphs, img, lockup, contactLinks, policyLinks, socialLinks, copyright, mainSite, colours, hex, root, textsOf } from '../../core/site.mjs';
import { buildShop, card, bagLink, catalogue, addForm, facts, rated, reviews, others, orderSteps, money } from '../../core/shop.mjs';

const content = read('bazaar');
const tx = textsOf('bazaar');
const label = content.brand_name || 'Maayin Bazaar';
export const brand = {
  id: 'bazaar',
  label,
  short: label.replace(/^Maayin\s+/i, ''),
  menu: 'Bazaar',
  visible: content.visible,
  content,
  color: hex(content.colours?.background, '#FFFFFF'),
  preload: ['tenor-sans.woff2', 'jost.woff2'],
  style: colours(content),
  script: 'bazaar.js',
  scriptEverywhere: true, // the menu is on every page
};

/** The whole shop in one menu: open a category to see what is in it, or go straight to all of it. */
const drawer = (m, current) => `
<nav class="drawer" id="menu" popover aria-label="${tx('Shop menu')}">
  <div class="drawer-top"><strong>${tx('Shop by category')}</strong><button type="button" popovertarget="menu" popovertargetaction="hide" aria-label="${tx('Close menu')}">&times;</button></div>
  <a class="drawer-all" href="${m.all}"${when(current === 'shop', ' aria-current="page"')}>${tx('Shop everything')} <span>${m.products.length}</span></a>
  ${m.categories
    .map(
      (c) => `<details name="category"><summary><span class="mini">${img(c.photo, '', { sizes: '56px' })}</span><span>${esc(c.name)}</span></summary>
    <ul><li><a class="drawer-see" href="${m.toCategory(c)}">${tx('See all {category}', { category: c.name.toLowerCase() })}</a></li>${c.products.map((p) => `<li><a href="${m.url(p)}">${esc(p.name)}</a></li>`).join('')}</ul></details>`,
    )
    .join('')}
  <ul class="drawer-more"><li><a href="/account/?from=${brand.id}">${tx('Your account and orders')}</a></li><li><a href="${m.bagUrl}">${tx('Your bag')}</a></li></ul>
</nav>`;

const frame = (m, body, current) => `
<header class="head"><div class="wrap">
  <div class="find"><button class="menu-button" type="button" popovertarget="menu"><svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true"><path d="M0 1h24M0 9h24M0 17h24" stroke="currentColor" stroke-width="2"/></svg>${tx('Categories')}</button><a href="${m.all}"${when(current === 'shop', ' aria-current="page"')}>${tx('Shop all')}</a></div>
  ${lockup(brand)}
  <p><a href="/account/?from=${brand.id}">${tx('Account')}</a>${bagLink(m, current)}</p>
</div></header>${drawer(m, current)}
<main id="main">${body}</main>
<footer class="hem"><div class="wrap">
  <div><p>${copyright(brand)}</p><p class="links">${contactLinks()}</p></div>
  <p class="links">${policyLinks()}${socialLinks()}</p>
  <p>${mainSite(brand)}</p>
</div></footer>`;

function front(m) {
  const { shop, categories, featured } = m;
  // The second photograph shows something the rest of the page does not lead with.
  const seen = new Set([shop.photo, ...categories.map((c) => c.photo)]);
  const second = featured.find((p) => p.photo && !seen.has(p.photo)) ?? featured.find((p) => p.photo && p.photo !== shop.photo);
  // One large picture first; the last one is wide when that closes the final row.
  const place = (i) => (i === 0 ? 'big' : i === featured.length - 1 && (featured.length + 3) % 4 === 3 ? 'wide' : '');
  return `
<section class="look">
  <div class="look-main">${img(shop.photo, shop.photo_description, { sizes: '(max-width: 800px) 100vw, 46vw', eager: true })}</div>
  <div class="look-text"><h1>${esc(shop.heading)}</h1>${paragraphs(shop.text)}<a class="button" href="${m.all}">${esc(shop.button_label || tx.raw('Shop everything'))}</a></div>
  ${when(second, `<a class="look-second" href="${second ? m.url(second) : ''}">${img(second?.photo, second?.photo_description, { sizes: '(max-width: 800px) 50vw, 24vw', eager: true })}<span>${esc(second?.name)}, ${money(second?.price)}</span></a>`)}
</section>
<div class="border" aria-hidden="true"></div>
<section class="band" id="categories">
  <h2 class="wrap">${tx('Shop by category')}</h2>
  <ul class="rail" tabindex="0" aria-label="${tx('Categories')}">${categories.map((c) => `<li><a href="${m.toCategory(c)}"><span class="tile">${img(c.photo, '', { sizes: '(max-width: 700px) 62vw, 22vw' })}</span><strong>${esc(c.name)}</strong>${when(c.text, `<span>${esc(c.text)}</span>`)}</a></li>`).join('')}</ul>
</section>
${when(
  featured.length,
  `<section class="wrap band"><div class="row"><h2>${esc(shop.featured_heading || tx.raw('Favorites'))}</h2><a href="${m.all}">${tx('See all {n} products', { n: m.products.length })}</a></div><ul class="cards edit">${featured.map((p, i) => card(m, p, { cls: place(i), sizes: '(max-width: 700px) 50vw, 45vw' })).join('')}</ul></section>`,
)}
${when(shop.note_heading, `<section class="wrap band"><h2>${esc(shop.note_heading)}</h2>${paragraphs(shop.note_text)}</section>`)}
${when(m.steps.length, `<section class="wrap band ordering"><h2>${esc(shop.steps_heading)}</h2>${orderSteps(m)}</section>`)}`;
}

// US rules for selling clothing and textiles online ask for "Imported" or "Made in USA". The country itself is not shown.
const origin = (p) => (p.from ? (/^(usa|u\.s\.a?\.?|united states.*)$/i.test(p.from.trim()) ? tx('Made in USA') : tx('Imported')) : '');

const listing = (m) => `<section class="wrap band listing"><h1>${tx('Shop all')}</h1>${catalogue(m)}</section>`;

// The photo keeps you company while the words scroll past.
const product = (m, p) => `
<section class="product">
  <div class="product-photo">${img(p.photo, p.photo_description, { sizes: '(max-width: 800px) 100vw, 55vw', eager: true })}</div>
  <div class="product-text">
    <p><a href="${m.toCategory({ id: p.categoryId })}">${esc(p.category)}</a></p>
    <h1>${esc(p.name)}</h1>
    <p class="price">${money(p.price)}</p>${rated}
    ${paragraphs(p.summary)}
    ${addForm(m, p)}
    ${paragraphs(p.details)}
    ${facts(m, p)}${when(origin(p), `<p class="small origin">${origin(p)}</p>`)}
  </div>
</section>
<div class="border" aria-hidden="true"></div>
${reviews(p)}
${when(others(m, p).length, `<section class="wrap band"><h2>${tx('You might also like')}</h2><ul class="cards">${others(m, p).map((x) => card(m, x)).join('')}</ul></section>`)}`;

brand.templates = { frame, front, listing, product };
export const build = () => buildShop(brand);
