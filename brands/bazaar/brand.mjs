// Maayin Bazaar: a fashion and lifestyle boutique. Large photographs, thin type, and the woven border of a sari as its one ornament.
import { read, esc, when, paragraphs, img, colours, hex, textsOf } from '../../core/site.mjs';
import { buildShop, shopFrame, categoryRail, shopListing, shopProduct, card, orderSteps, money } from '../../core/shop.mjs';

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
};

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
${categoryRail(m)}
${when(
  featured.length,
  `<section class="wrap band"><div class="row"><h2>${esc(shop.featured_heading || tx.raw('Favorites'))}</h2><a href="${m.all}">${tx('See all {n} products', { n: m.products.length })}</a></div><ul class="cards edit">${featured.map((p, i) => card(m, p, { cls: place(i), sizes: '(max-width: 700px) 50vw, 45vw' })).join('')}</ul></section>`,
)}
${when(shop.note_heading, `<section class="wrap band"><h2>${esc(shop.note_heading)}</h2>${paragraphs(shop.note_text)}</section>`)}
${when(m.steps.length, `<section class="wrap band ordering"><h2>${esc(shop.steps_heading)}</h2>${orderSteps(m)}</section>`)}`;
}

// US rules for selling clothing and textiles online ask for "Imported" or "Made in USA". The country itself is not shown.
const origin = (p) => (p.from ? (/^(usa|u\.s\.a?\.?|united states.*)$/i.test(p.from.trim()) ? tx('Made in USA') : tx('Imported')) : '');

brand.templates = {
  frame: shopFrame(brand),
  front,
  listing: shopListing,
  product: shopProduct({ note: (p) => when(origin(p), `<p class="small origin">${origin(p)}</p>`), after: '<div class="border" aria-hidden="true"></div>\n' }),
};
export const build = () => buildShop(brand);
