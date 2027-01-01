// What the three online shops share: reading products, the bag, filters, reviews and paying.
// How a shop looks and where everything stands on its pages is decided in /brands/{shop}/brand.mjs.
// The data-… names are what static/shop.js works with, so every shop must keep them.
import { read, settings, esc, when, paragraphs, img, inPage, root, lockup, contactLinks, policyLinks, socialLinks, copyright, mainSite, write, document, policies, publicUrl, parentCompany, absolute, tx, speakFor } from './site.mjs';
import { shopCategories, stripeMode, canPay, cents, taxOn, slug } from '../catalogue.mjs';

export const money = (n) => `$${Number(n || 0).toFixed(2)}`;

/** Everything a shop's templates need to know. */
export function openShop(brand) {
  const { id, label, facet } = brand;
  speakFor(id);
  const shop = brand.content;
  const open = shop.accept_orders === true;
  // Online payment turns on when STRIPE_SECRET_KEY is saved in Netlify. The key itself never goes into a page.
  const key = process.env.STRIPE_SECRET_KEY;
  const pay = canPay(shop, key);
  const test = stripeMode(key) === 'test';
  const payment = shop.payment ?? {};
  if (key && !stripeMode(key)) console.warn('STRIPE_SECRET_KEY is not a secret key. It should start with sk_test_, sk_live_, rk_test_ or rk_live_.');

  // Pages inside the shop start at its own address; the functions keep using /{shop}/….
  const at = (url) => root(id) + url.slice(id.length + 1);
  const categories = shopCategories(read(`${id}-products`), id);
  const products = categories.flatMap((c) => c.products);
  // "Dogs and cats" counts as both dogs and cats.
  const facetText = (p) => (facet ? String(p[facet.field] ?? '').trim() : '');
  const groupsOf = (p) =>
    (facet?.several ? facetText(p).split(/,| and /) : [facetText(p)])
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => v[0].toUpperCase() + v.slice(1));
  const groups = [...new Set(products.flatMap(groupsOf))].map((name) => ({ name, id: slug(name), products: products.filter((p) => groupsOf(p).includes(name)) }));

  return {
    id,
    label,
    shop,
    facet,
    open,
    pay,
    test,
    payment,
    categories,
    products,
    featured: products.filter((p) => p.featured),
    groups,
    groupsOf,
    facetText,
    guide: (shop.size_guide?.sizes ?? []).filter((s) => s.size),
    steps: (pay && payment.steps?.length ? payment.steps : shop.steps) ?? [],
    notice: [!open && shop.closed_message, test && tx.raw('Test mode: no real payments are taken.')].filter(Boolean).join(' '),
    url: (p) => at(p.url),
    all: `${root(id)}/shop/`,
    bagUrl: `${root(id)}/bag/`,
    toCategory: (c) => `${root(id)}/shop/#${c.id}`,
    toGroup: (g) => `${root(id)}/shop/#${facet.hash}-${g.id}`,
    // What the bag needs to know about each product.
    data: inPage({
      id,
      root: root(id),
      delivery: pay ? { price: cents(payment.delivery_price), freeOver: cents(payment.free_delivery_over) } : null,
      products: Object.fromEntries(products.map((p) => [p.id, { ref: p.ref, name: p.name, price: p.price, url: at(p.url), photo: p.photo, stock: p.stock, options: p.options.map((o) => o.name) }])),
    }),
  };
}

/* ---------- finding things: the same in every shop, so customers only learn it once ---------- */

/** The whole shop in one menu: open a category to see what is in it, or go straight to all of it. */
const drawer = (m, current) => `
<nav class="drawer" id="menu" popover aria-label="${tx('Shop menu')}">
  <div class="drawer-top"><strong>${tx('Shop by category')}</strong><button type="button" popovertarget="menu" popovertargetaction="hide" aria-label="${tx('Close menu')}">&times;</button></div>
  <a class="drawer-all" href="${m.all}"${when(current === 'shop', ' aria-current="page"')}>${tx('Shop everything')} <span>${m.products.length}</span></a>
  ${when(m.groups.length > 1, m.groups.map((g) => `<a class="drawer-all" href="${m.toGroup(g)}">${esc(g.name)} <span>${g.products.length}</span></a>`).join(''))}
  ${m.categories
    .map(
      (c) => `<details name="category"><summary><span class="mini">${img(c.photo, '', { sizes: '56px' })}</span><span>${esc(c.name)}</span></summary>
    <ul><li><a class="drawer-see" href="${m.toCategory(c)}">${tx('See all {category}', { category: c.name.toLowerCase() })}</a></li>${c.products.map((p) => `<li><a href="${m.url(p)}">${esc(p.name)}</a></li>`).join('')}</ul></details>`,
    )
    .join('')}
  <ul class="drawer-more">${when(m.guide.length, `<li><a href="${root(m.id)}/#sizes">${tx('Sizes')}</a></li>`)}<li><a href="/account/?from=${m.id}">${tx('Your account and orders')}</a></li><li><a href="${m.bagUrl}">${tx('Your bag')}</a></li></ul>
</nav>`;

/** Search in one category or in all of them. It opens the page with all products, which reads q and in from the address. */
const searchBar = (m) => `
  <form class="search" role="search" action="${m.all}" data-search-form>
    <select name="in" aria-label="${tx('Category')}" data-in><option value="">${tx('All')}</option>${m.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
    <input type="search" name="q" aria-label="${tx('Search {shop}', { shop: m.label })}" placeholder="${tx('Search {shop}', { shop: m.label })}" autocomplete="off" enterkeyhint="search" maxlength="80" list="product-names" data-search>
    <button type="submit" aria-label="${tx('Search')}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M15.2 15.2L22 22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button>
    <datalist id="product-names">${m.products.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
  </form>`;

/** Every page of a shop: the name on the left, search in the middle, everything else on the right, the categories below. */
export const shopFrame = (brand) => (m, body, current) => `
<header class="head"><div class="wrap head-main">
  ${lockup(brand)}${searchBar(m)}
  <div class="options"><button class="menu-button" type="button" popovertarget="menu"><svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true"><path d="M0 1h24M0 9h24M0 17h24" stroke="currentColor" stroke-width="2"/></svg><span>${tx('Categories')}</span></button><a class="to-all" href="${m.all}"${when(current === 'shop', ' aria-current="page"')}>${tx('Shop all')}</a><a class="to-account" href="/account/?from=${m.id}">${tx('Account')}</a>${bagLink(m, current)}</div>
</div>
<nav class="head-links" aria-label="${tx('Categories')}"><ul class="wrap">${m.categories.map((c) => `<li><a href="${m.toCategory(c)}" data-link="${c.id}">${esc(c.name)}</a></li>`).join('')}</ul></nav>
</header>${drawer(m, current)}
<main id="main">${body}</main>
<footer class="foot"><div class="wrap">
  <div><p>${copyright(brand)}</p><p class="links">${contactLinks()}</p></div>
  <p class="links">${policyLinks()}${socialLinks()}</p>
  <p>${mainSite(brand)}</p>
</div></footer>`;

/** The categories as a strip of pictures, right after the opening of the front page. */
export const categoryRail = (m) => `
<section class="band" id="categories">
  <h2 class="wrap">${tx('Shop by category')}</h2>
  <ul class="rail" tabindex="0" aria-label="${tx('Categories')}">${m.categories.map((c) => `<li data-groups="${[...new Set(c.products.flatMap(m.groupsOf))].map(slug).join(' ')}"><a href="${m.toCategory(c)}"><span class="tile">${img(c.photo, '', { sizes: '(max-width: 700px) 62vw, 22vw' })}</span><strong>${esc(c.name)}</strong>${when(c.text, `<span>${esc(c.text)}</span>`)}</a></li>`).join('')}</ul>
</section>`;

export const shopListing = (m) => `<section class="wrap band listing"><h1 data-list-title>${tx('Shop all')}</h1>${catalogue(m)}</section>`;

/** A product: the photo stays while the words scroll past. "note" stands under the facts, "after" follows the product. */
export const shopProduct = ({ note = () => '', after = '' } = {}) => (m, p) => `
<section class="product">
  <div class="product-photo">${img(p.photo, p.photo_description, { sizes: '(max-width: 800px) 100vw, 55vw', eager: true })}</div>
  <div class="product-text">
    <p><a href="${m.toCategory({ id: p.categoryId })}">${esc(p.category)}</a></p>
    <h1>${esc(p.name)}</h1>
    <p class="price">${money(p.price)}</p>${rated}
    ${paragraphs(p.summary)}
    ${addForm(m, p)}
    ${paragraphs(p.details)}
    ${facts(m, p)}${note(p)}
  </div>
</section>
${after}${reviews(p)}
${when(others(m, p).length, `<section class="wrap band"><h2>${tx('You might also like')}</h2><ul class="cards">${others(m, p).map((x) => card(m, x)).join('')}</ul></section>`)}`;

/* ---------- parts for the templates ---------- */

/** One product in a list. "detail" is the line under its name. */
export const card = (m, p, { sizes = '(max-width: 700px) 50vw, 25vw', detail = m.facetText(p), cls = '' } = {}) => `
<li class="card${when(cls, ` ${cls}`)}" data-ref="${esc(p.ref)}" data-category="${p.categoryId}" data-price="${p.price}" data-groups="${m.groupsOf(p).map(slug).join(' ')}" data-text="${esc(`${p.name} ${p.category} ${m.facetText(p)} ${p.summary ?? ''} ${p.material ?? ''}`.toLowerCase())}">
  <a href="${m.url(p)}">
    <span class="card-photo">${img(p.photo, '', { sizes })}</span>
    <span class="card-text"><span class="card-name">${esc(p.name)}</span>${when(detail, `<span class="card-detail">${esc(detail)}</span>`)}
    <span class="card-price">${money(p.price)}${when(!p.stock, ` <em>${tx('Sold out')}</em>`)}</span>
    <span class="card-stars" data-stars hidden></span></span>
  </a>
</li>`;

export const bagLink = (m, current, text = tx('Bag')) => `<a class="bag-link" href="${m.bagUrl}"${when(current === 'bag', ' aria-current="page"')}>${text} <span class="bag-count" data-bag-count>0</span></a>`;

/** The list of all products with its filters. */
export const catalogue = (m, { cardOptions = {} } = {}) => {
  const { categories, groups, facet } = m;
  return `
  <div class="filters" data-filters hidden>
    <div class="chips" role="group" aria-label="${tx('Category')}"><button type="button" data-show="" aria-pressed="true">${tx('Everything')}</button>${categories.map((c) => `<button type="button" data-show="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join('')}</div>
    <div class="tools">
      ${when(groups.length > 1, `<label>${esc(facet?.label)} <select data-facet="${facet?.hash}"><option value="">${esc(facet?.any)}</option>${groups.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>`)}
      <label>${tx('Sort by')} <select data-sort><option value="">${tx('Our order')}</option><option value="low">${tx('Price, low to high')}</option><option value="high">${tx('Price, high to low')}</option></select></label>
    </div>
  </div>
  <p class="count" data-count role="status">${tx('{n} products', { n: m.products.length })}</p>
  <ul class="cards" data-cards>${m.products.map((p) => card(m, p, cardOptions)).join('')}</ul>
  <p class="empty" data-empty hidden>${tx('Nothing matches. Try another word or category.')}</p>`;
};

/** Choices, what is left and the button. */
export const addForm = (m, p) => {
  const { guide, id } = m;
  return `
    <form data-add="${p.id}">
      ${p.options
        .map(
          (o, i) => `<fieldset><legend>${esc(o.name)}</legend><div class="choices">${o.choices
            .map((c) => `<label><input type="radio" name="option-${i}" value="${esc(c)}" required${o.choices.length === 1 ? ' checked' : ''}><span>${esc(c)}</span></label>`)
            .join('')}</div><p class="error" hidden>${tx('Choose a {choice}.', { choice: o.name.toLowerCase() })}</p>${when(guide.length && p.size_guide !== false && /size/i.test(o.name), `<p class="small"><a href="${root(id)}/#sizes">${tx('How to measure')}</a></p>`)}</fieldset>`,
        )
        .join('')}
      <p class="left" data-left role="status"></p>
      ${p.stock ? `<button class="button" type="submit">${tx('Add to bag')}</button>` : `<p class="sold">${tx('Sold out for now')}</p>`}
    </form>
`;
};

export const facts = (m, p) =>
  when(
    p.material || m.facetText(p),
    `<dl class="facts">${when(p.material, `<div><dt>${tx('Made from')}</dt><dd>${esc(p.material)}</dd></div>`)}${when(m.facetText(p), `<div><dt>${esc(m.facet?.label)}</dt><dd>${esc(m.facetText(p))}</dd></div>`)}</dl>`,
  );

export const rated = '<p class="rated" data-rated hidden><a href="#reviews"></a></p>';

export const reviews = (p) => `
<section class="wrap band reviews" id="reviews" data-reviews="${esc(p.ref)}">
  <h2>${tx('Reviews')}</h2>
  <p class="score" data-score hidden></p>
  <p data-no-reviews>${tx('No reviews yet.')}</p>
  <ul data-review-list></ul>
  <button class="button quiet" type="button" data-write>${tx('Write a review')}</button>
  <form class="review-form" data-review hidden novalidate>
    <h3>${tx('Rate {product}', { product: p.name })}</h3>
    <p class="small" data-buyers>${tx('Reviews are for customers who bought this from us. Your order number is in your order email.')}</p>
    <fieldset class="stars-in"><legend>${tx('Your rating')}</legend>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="rating" value="${n}"><span aria-hidden="true">&#9733;</span><span class="hide">${n === 1 ? tx('{n} star', { n }) : tx('{n} stars', { n })}</span></label>`).join('')}</fieldset>
    <div class="pair" data-proof><div class="field"><label for="r-order">${tx('Order number')}</label><input id="r-order" name="order" placeholder="O-2027-001" autocomplete="off"></div><div class="field"><label for="r-email">${tx('Email you ordered with')}</label><input id="r-email" name="email" type="email" autocomplete="email"></div></div>
    <div class="field"><label for="r-text">${tx('Your review')} ${tx('(optional)')}</label><textarea id="r-text" name="text" rows="4" maxlength="1500"></textarea></div>
    <div class="field"><label for="r-name">${tx('Name to show')}</label><input id="r-name" name="name" maxlength="40" autocomplete="given-name"></div>
    <button class="button" type="submit">${tx('Post review')}</button>
    <p class="error" data-review-error role="alert" hidden></p>
  </form>
  <p class="thanks" data-review-thanks role="status" tabindex="-1" hidden>${tx('Thank you. Your review is now on this page.')}</p>
</section>`;

/** Up to four more products: the same category first, then the favorites. */
export const others = (m, p) => [...m.categories.find((c) => c.id === p.categoryId).products.filter((x) => x !== p), ...m.products.filter((x) => x.categoryId !== p.categoryId && x.featured)].slice(0, 4);

export const sizeTable = (m) => `<table><thead><tr><th scope="col">${tx('Size')}</th><th scope="col">${tx('Chest')}</th><th scope="col">${tx('Back')}</th><th scope="col">${tx('Such as')}</th></tr></thead><tbody>${m.guide.map((g) => `<tr><th scope="row">${esc(g.size)}</th><td>${esc(g.chest)}</td><td>${esc(g.back)}</td><td>${esc(g.example)}</td></tr>`).join('')}</tbody></table>`;

export const orderSteps = (m) => when(m.steps.length, `<ol class="steps">${m.steps.map((s) => `<li><h3>${esc(s.title)}</h3>${paragraphs(s.text)}</li>`).join('')}</ol>`);

function bag(m) {
  const { id, label: brand, shop, pay, open, test, payment } = m;
  const policyLine = when(policies.length, `<p class="small">${tx('Please read our')} ${policies.map((p, n) => `${n ? (n === policies.length - 1 ? ` ${tx('and')} ` : ', ') : ''}<a href="${p.url}">${esc(p.title.toLowerCase())}</a>`).join('')}.</p>`);
  const field = (name, label, attrs = '', optional = false) =>
    `<div class="field"><label for="${name}">${label}${optional ? ` ${tx('(optional)')}` : ''}</label><input id="${name}" name="${name}" ${attrs}${optional ? '' : ` required aria-describedby="${name}-error"`}>${optional ? '' : `<p class="error" id="${name}-error" hidden></p>`}</div>`;
  return `
<section class="wrap band bag">
  <h1 data-bag-title>${tx('Your bag')}</h1>
  <noscript><p>${tx('The bag needs JavaScript. Please turn it on in your browser, or contact us to order.')}</p></noscript>
  <div data-bag-empty hidden><p>${tx('Your bag is empty.')}</p><a class="button" href="${root(id)}/shop/">${tx('Shop everything')}</a></div>
  <div class="bag-grid" data-bag-full hidden>
    <div><ul class="lines" data-lines></ul><p class="subtotal">${tx('Subtotal')} <strong data-subtotal></strong></p>${when(pay, `<p class="extra">${tx('Delivery')} <span data-delivery></span></p>${taxOn(shop) ? `<p class="extra">${tx('Sales tax')} <span>${tx('Added on the next page')}</span></p>` : ''}<p class="subtotal total">${taxOn(shop) ? tx('Total before tax') : tx('Total')} <strong data-total></strong></p>`)}<p class="small">${esc(pay ? payment.note : shop.checkout_note)}</p></div>
    ${
      pay
        ? `<form class="order" data-pay>
      <h2>${tx('Pay for your order')}</h2>
      <p data-who hidden></p>
      <p>${tx("You enter your address and card on Stripe's secure payment page.")}</p>
      <div class="field"><label for="notes">${tx('Anything we should know?')} ${tx('(optional)')}</label><textarea id="notes" name="notes" rows="3" maxlength="490"></textarea></div>
      ${policyLine}
      <button class="button" type="submit">${tx('Pay now')}</button>
      <p class="error" data-form-error role="alert" hidden></p>
      ${when(test, `<p class="small">${tx('To try it, use card number 4242 4242 4242 4242, any future date and any 3-digit code.')}</p>`)}
    </form>`
        : open
        ? `<form class="order" name="${id}-order" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
      <h2>${tx('Send your order')}</h2>
      <p data-who hidden></p>
      <input type="hidden" name="form-name" value="${id}-order"><input type="hidden" name="subject" value="New ${esc(brand)} order"><input type="hidden" name="order"><input type="hidden" name="lines"><input type="hidden" name="subtotal">
      <p hidden><label>${tx('Leave this empty')} <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
      ${field('name', tx('Name'), 'autocomplete="name"')}
      <div class="pair">${field('phone', tx('Phone'), 'type="tel" autocomplete="tel"')}${field('email', tx('Email'), 'type="email" autocomplete="email"')}</div>
      ${field('address', tx('Street address'), 'autocomplete="address-line1"')}
      ${field('apartment', tx('Apartment or unit'), 'autocomplete="address-line2"', true)}
      <div class="trio">${field('city', tx('City'), 'autocomplete="address-level2"')}${field('state', tx('State'), 'autocomplete="address-level1" maxlength="20"')}${field('zip', tx('ZIP code'), 'autocomplete="postal-code" inputmode="numeric" maxlength="10"')}</div>
      <div class="field"><label for="notes">${tx('Anything we should know?')} ${tx('(optional)')}</label><textarea id="notes" name="notes" rows="3" maxlength="500"></textarea></div>
      ${policyLine}
      <button class="button" type="submit">${tx('Send order')}</button>
      <p class="error" data-form-error role="alert" hidden>${settings.phone ? tx('Your order was not sent. Check your connection and try again, or call {phone}.', { phone: settings.phone }) : tx('Your order was not sent. Check your connection and try again.')}</p>
    </form>`
        : `<div class="order closed"><h2>${tx('Orders open soon')}</h2>${paragraphs(shop.closed_message)}${when(settings.email, `<p>${tx('Questions? Write to')} <a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>.</p>`)}</div>`
    }
  </div>
  <div class="sent" data-sent tabindex="-1" hidden><h1>${esc((pay ? payment.success_heading : shop.success_heading) || tx.raw('Order sent'))}</h1>${paragraphs(pay ? payment.success_text : shop.success_text)}<p data-who-sent hidden></p><a class="button" href="${root(id)}/">${tx('Back to the shop')}</a></div>
</section>`;
}

/* ---------- writing the shop ---------- */

/**
 * brand.templates: { frame(m, body, current), front(m), listing(m), product(m, p) }
 * Use shopFrame, categoryRail, shopListing and shopProduct for them, so finding things works the same in every shop.
 * brand.script: the name of an extra script for this shop, if it has one.
 */
export function buildShop(brand) {
  const m = openShop(brand);
  const { frame, front, listing, product } = brand.templates;
  const { shop, label } = m;
  const index = m.open && !m.test; // sample products stay out of search engines
  const save = (path, current, title, body, more = {}) =>
    write(
      brand.id,
      path,
      document(brand, {
        title,
        path,
        description: shop.seo_description,
        image: shop.photo,
        index,
        style: brand.style,
        sheets: ['shop'],
        attrs: ` data-page="${current}"`,
        ...more,
        body: `${when(m.notice, `<aside class="notice" aria-label="${tx('Notice')}"><p>${esc(m.notice)}</p></aside>`)}${frame(m, body, current)}<p class="toast" role="status" data-toast hidden></p>`,
        scripts: `<script type="application/json" id="shop-data">${m.data}</script>\n<script src="/shop.js" defer></script>${when(brand.script && current === 'front', `\n<script src="/${brand.script}" defer></script>`)}`,
      }),
    );

  save('/', 'front', shop.seo_title || label, front(m), {
    data: [{ '@type': 'OnlineStore', name: label, description: shop.seo_description, url: publicUrl(brand.id) || undefined, email: settings.email || undefined, telephone: settings.phone || undefined, parentOrganization: parentCompany() }],
  });
  save('/shop/', 'shop', `${tx.raw('Shop all')} | ${label}`, listing(m));
  save('/bag/', 'bag', `${tx.raw('Your bag')} | ${label}`, bag(m), { index: false });
  for (const p of m.products) {
    const path = m.url(p).slice(root(brand.id).length);
    save(path, 'product', `${p.name} | ${label}`, product(m, p), {
      description: p.summary || shop.seo_description,
      image: p.photo,
      data: [
        {
          '@type': 'Product',
          name: p.name,
          description: p.summary || undefined,
          image: p.photo ? absolute(p.photo) : undefined,
          sku: p.ref,
          material: p.material || undefined,
          offers: { '@type': 'Offer', price: Number(p.price).toFixed(2), priceCurrency: 'USD', availability: `https://schema.org/${p.stock ? 'InStock' : 'OutOfStock'}`, url: publicUrl(brand.id, path) || undefined },
        },
      ],
    });
  }
  console.log(`Built ${label} with ${m.categories.length} categories and ${m.products.length} products. Orders are ${m.open ? 'open' : 'closed (preview)'}. Online payment is ${m.pay ? (m.test ? 'in test mode' : 'live') : 'off'}.`);
}
