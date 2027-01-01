// Maayin Baby: a day with a baby, from getting dressed to falling asleep. The sky of the page changes as the day goes by.
import { read, esc, when, paragraphs, img, colours, hex, textsOf } from '../../core/site.mjs';
import { buildShop, shopFrame, categoryRail, shopListing, shopProduct, card, orderSteps } from '../../core/shop.mjs';

const content = read('baby');
const tx = textsOf('baby');
const label = content.brand_name || 'Maayin Baby';
export const brand = {
  id: 'baby',
  label,
  short: label.replace(/^Maayin\s+/i, ''),
  menu: 'Baby',
  visible: content.visible,
  content,
  color: hex(content.colours?.background, '#FFF6E9'),
  preload: ['m-plus-rounded-700.woff2', 'm-plus-rounded-400.woff2'],
  style: colours(content),
  script: 'baby.js',
};

// A category belongs to a moment of the day, found by a word in its name. Others keep their own name.
const moments = [
  [/cloth|wear|dress/i, tx.raw('Getting dressed')],
  [/toy|play/i, tx.raw('Playing')],
  [/feed|meal|bowl/i, tx.raw('Eating')],
  [/bath|care|soap/i, tx.raw('Bath time')],
  [/blanket|sleep|bed/i, tx.raw('Falling asleep')],
  [/gift/i, tx.raw('A present for someone new')],
];
const momentOf = (c) => moments.find(([word]) => word.test(c.name))?.[1] ?? c.name;

/** What the products are made from, counted from the product pages themselves. */
function materials(m) {
  const count = new Map();
  for (const p of m.products) if (p.material && !/to be added/i.test(p.material)) count.set(p.material, (count.get(p.material) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]);
}

function front(m) {
  const { shop, categories, products } = m;
  const made = materials(m);
  return `
<section class="wake"><div class="wrap">
  <div class="wake-text"><h1>${esc(shop.heading)}</h1>${paragraphs(shop.text)}<a class="button" href="${m.all}">${esc(shop.button_label || tx.raw('Shop everything'))}</a></div>
  <div class="cushion">${img(shop.photo, shop.photo_description, { sizes: '(max-width: 800px) 90vw, 44vw', eager: true })}</div>
</div></section>
${categoryRail(m)}
<section class="day" id="day" data-day>
  <div class="wrap day-grid">
  <div class="dial"><div>
    <svg viewBox="0 0 300 160" aria-hidden="true"><path class="path" d="M20 150a130 130 0 0 1 260 0"/><g class="sun"><circle class="ball" cx="20" cy="150" r="17"/></g></svg>
    <h2>${tx('Through the day')}</h2>
    <ol>${categories.map((c, i) => `<li><a href="#day-${c.id}"${when(i === 0, ' aria-current="true"')}>${esc(momentOf(c))}</a></li>`).join('')}</ol>
  </div></div>
  <div class="moments">${categories
    .map((c, i) => {
      const shown = [...c.products].sort((a, b) => Boolean(b.featured) - Boolean(a.featured)).slice(0, 3);
      return `
    <section class="moment n${shown.length}" id="day-${c.id}" data-moment="${i}" aria-labelledby="title-${c.id}">
      <h3 id="title-${c.id}">${esc(momentOf(c))}</h3><p>${esc(c.text || c.name)}. <a href="${m.toCategory(c)}">${c.products.length === 1 ? tx('See it') : tx('See all {n}', { n: c.products.length })}</a></p>
      <ul class="cards">${shown.map((p) => card(m, p, { sizes: '(max-width: 700px) 50vw, 24vw', detail: p.material && !/to be added/i.test(p.material) ? p.material : '' })).join('')}</ul>
    </section>`;
    })
    .join('')}
  </div></div>
</section>
${when(
  shop.note_heading,
  `<section class="made"><div class="wrap"><div><h2>${esc(shop.note_heading)}</h2>${paragraphs(shop.note_text)}</div>${when(made.length, `<ul>${made.map(([name, n]) => `<li><strong>${esc(name)}</strong><span>${n === 1 ? tx('{n} product', { n }) : tx('{n} products', { n })}</span></li>`).join('')}</ul>`)}</div></section>`,
)}
${when(m.steps.length, `<section class="wrap band ordering"><h2>${esc(shop.steps_heading)}</h2>${orderSteps(m)}</section>`)}`;
}

brand.templates = { frame: shopFrame(brand), front, listing: shopListing, product: shopProduct() };
export const build = () => buildShop(brand);
