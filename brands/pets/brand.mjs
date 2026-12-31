// Maayin Pets: loud lettering, big portraits. You say who you are shopping for, and the page is about them.
import { read, esc, when, paragraphs, img, lockup, contactLinks, policyLinks, socialLinks, copyright, mainSite, colours, hex, root, inPage, textsOf } from '../../core/site.mjs';
import { buildShop, card, bagLink, catalogue, addForm, facts, rated, reviews, others, orderSteps, sizeTable, money } from '../../core/shop.mjs';

const content = read('pets');
const tx = textsOf('pets');
const label = content.brand_name || 'Maayin Pets';
export const brand = {
  id: 'pets',
  label,
  short: label.replace(/^Maayin\s+/i, ''),
  menu: 'Pets',
  visible: content.visible,
  content,
  color: hex(content.colours?.background, '#F1D48C'),
  preload: ['gabarito.woff2'],
  style: colours(content, { background: '--field', accent: '--accent' }),
  script: 'pets.js',
  facet: { field: 'pet', label: tx.raw('For'), any: tx.raw('Dogs and cats'), hash: 'for', several: true },
};

const frame = (m, body, current) => `
<header class="lead"><div class="wrap">${lockup(brand)}
  <nav aria-label="${tx('Main')}">${m.groups.map((g) => `<a href="${m.toGroup(g)}">${esc(g.name)}</a>`).join('')}<a href="${m.all}"${when(current === 'shop', ' aria-current="page"')}>${tx('Shop all')}</a>${when(m.guide.length, `<a href="${root(brand.id)}/#sizes">${tx('Sizes')}</a>`)}<a href="/account/?from=${brand.id}">${tx('Account')}</a></nav>
  ${bagLink(m, current)}
</div></header>
<main id="main">${body}</main>
<footer class="tail"><div class="wrap">
  <div><p>${copyright(brand)}</p><p class="links">${contactLinks()}</p></div>
  <p class="links">${policyLinks()}${socialLinks()}</p>
  <p>${mainSite(brand)}</p>
</div></footer>`;

/** A door for every kind of pet, with the portrait of one that wears something of ours. */
function doors(m) {
  const used = new Set([m.shop.photo]);
  return m.groups.map((g, i) => {
    const p = i === 0 && m.shop.photo ? { photo: m.shop.photo, photo_description: m.shop.photo_description } : (g.products.find((x) => x.photo && !used.has(x.photo) && m.groupsOf(x).length === 1) ?? g.products[0]);
    used.add(p.photo);
    return `<label class="door"><input type="radio" name="pet" value="${g.id}" data-pet><span class="portrait">${img(p.photo, p.photo_description, { sizes: '(max-width: 760px) 50vw, 40vw', eager: true })}</span><span class="say">${esc(g.name)}</span></label>`;
  });
}

// A dog drawn from simple shapes. The script makes it bigger or smaller to show the chosen size.
const dog = `<svg class="dog" viewBox="0 0 420 300" aria-hidden="true">
  <path class="floor" d="M0 288h420"/>
  <g class="body">
    <path class="fur" d="M92 150C62 140 44 108 52 82c3-9 14-8 15 1 2 20 14 34 36 38z"/>
    <path class="fur" d="M100 180h34l-6 108h-26zM140 180h30l-2 108h-24zM236 180h34l-2 108h-24zM272 176h30l4 112h-26z"/>
    <rect class="fur" x="86" y="112" width="222" height="92" rx="46"/>
    <path class="fur" d="M262 150l24-82h56l-24 92z"/>
    <path class="fur" d="M282 86c0-30 20-46 46-46 20 0 32 10 38 24l30 10c9 3 11 12 7 19-5 12-18 18-34 18h-35c-8 8-16 12-26 12-16 0-26-14-26-37z"/>
    <path class="ear" d="M292 48c-20 2-32 22-28 48 2 12 16 14 22 4l18-40c4-8-2-14-12-12z"/>
    <circle class="ink" cx="340" cy="68" r="5"/><path class="ink" d="M390 74h12c5 0 6 9 0 11-7 2-14-2-12-11z"/>
    <path class="coat" d="M128 108h112c34 0 50 12 56 26l-14 46c-10 12-24 20-42 20H128c-10 0-16-8-16-20v-52c0-12 6-20 16-20z"/>
    <path class="strap" d="M238 109v92"/>
  </g>
</svg>`;

function fit(m) {
  const { shop, guide } = m;
  if (!guide.length) return '';
  const chest = guide.map((g) => (String(g.chest).match(/[\d.]+/g) ?? []).map(Number)).filter((r) => r.length === 2);
  const live = chest.length === guide.length;
  const coat = m.categories.find((c) => /dog/i.test(c.name) && /cloth/i.test(c.name)) ?? m.categories[0] ?? { id: '', name: tx.raw('the shop') };
  return `
<section class="fit" id="sizes"><div class="wrap">
  <div class="fit-text"><h2>${esc(shop.size_guide?.heading)}</h2>${paragraphs(shop.size_guide?.text)}</div>
  ${when(
    live,
    `<div class="finder" data-finder hidden>${shop.size_guide?.photo ? `<div class="fit-photo">${img(shop.size_guide.photo, shop.size_guide.photo_description, { sizes: '(max-width: 760px) 100vw, 45vw' })}</div>` : dog}
    <label for="chest">${tx('Chest:')} <output for="chest" data-inches></output></label>
    <input id="chest" type="range" min="${chest[0]?.[0]}" max="${chest.at(-1)?.[1]}" step="1" value="${chest[2] ? chest[2][0] : chest[0]?.[0]}">
    <p class="result" role="status"><strong data-size></strong><span data-like></span></p>
    <a class="button" href="${m.toCategory(coat)}">${tx('See {category}', { category: coat.name.toLowerCase() })}</a>
    <script type="application/json" data-guide>${inPage(guide.map((g, i) => ({ size: g.size, from: chest[i]?.[0], to: chest[i]?.[1], back: g.back, like: g.example })))}</script></div>`,
  )}
  <details${when(!live, ' open')}><summary>${tx('See the size table')}</summary>${sizeTable(m)}</details>
</div></section>`;
}

function front(m) {
  const { shop, categories, featured, groups } = m;
  return `
<section class="hello"><div class="wrap">
  <h1>${esc(shop.heading)}</h1>
  <div class="hello-text">${paragraphs(shop.text)}</div>
  <fieldset class="doors"><legend>${tx('Who are you shopping for?')}</legend>${groups.length > 1 ? doors(m).join('') : `<div class="door"><span class="portrait">${img(shop.photo, shop.photo_description, { eager: true })}</span></div>`}</fieldset>
</div></section>
${when(
  featured.length,
  `<section class="wrap band" data-picks><div class="row"><h2 data-picks-title data-any="${esc(shop.featured_heading || tx.raw('Favorites'))}">${esc(shop.featured_heading || tx.raw('Favorites'))}</h2><a href="${m.all}" data-picks-all>${tx('See all {n} products', { n: m.products.length })}</a></div><ul class="cards">${[...featured, ...m.products.filter((p) => !p.featured)].map((p) => card(m, p, { cls: p.featured ? '' : 'extra' })).join('')}</ul></section>`,
)}
${fit(m)}
<section class="wrap band" id="categories"><h2>${tx('Shop by category')}</h2>
  <ul class="shelf">${categories.map((c) => `<li><a href="${m.toCategory(c)}"><span class="tile">${img(c.photo, '', { sizes: '(max-width: 700px) 50vw, 25vw' })}</span><strong>${esc(c.name)}</strong></a></li>`).join('')}</ul>
</section>
${when(shop.note_heading, `<section class="wrap band"><h2>${esc(shop.note_heading)}</h2>${paragraphs(shop.note_text)}</section>`)}
${when(m.steps.length, `<section class="ordering"><div class="wrap band"><h2>${esc(shop.steps_heading)}</h2>${orderSteps(m)}</div></section>`)}`;
}

const listing = (m) => `<section class="wrap band listing"><h1>${tx('Shop all')}</h1>${catalogue(m)}</section>`;

const product = (m, p) => `
<section class="product">
  <div class="stage"><h1>${esc(p.name)}</h1><div class="product-photo">${img(p.photo, p.photo_description, { sizes: '(max-width: 800px) 100vw, 50vw', eager: true })}</div></div>
  <div class="tell">
    <p><a href="${m.toCategory({ id: p.categoryId })}">${esc(p.category)}</a></p>
    <p class="price">${money(p.price)}</p>${rated}
    ${paragraphs(p.summary)}
    ${addForm(m, p)}
    ${paragraphs(p.details)}
    ${facts(m, p)}
  </div>
</section>
${reviews(p)}
${when(others(m, p).length, `<section class="wrap band"><h2>${tx('You might also like')}</h2><ul class="cards">${others(m, p).map((x) => card(m, x)).join('')}</ul></section>`)}`;

brand.templates = { frame, front, listing, product };
export const build = () => buildShop(brand);
