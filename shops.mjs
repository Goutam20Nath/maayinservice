// Builds an online shop, such as /baby/ or /bazaar/: front page, all products, bag and one page per product.
import { mkdirSync, writeFileSync } from 'node:fs';
import { shopCategories, stripeMode, canPay, cents, taxOn } from './catalogue.mjs';

// What makes each shop look like itself. Everything else is shared.
// A facet is an extra way to filter products, such as by country or by pet.
const looks = {
  baby: {
    font: 'gabarito-latin-wght-normal.woff2',
    color: '#E6EEDF',
    heroPhoto: (photo) => `<div class="rainbow"><div><div><div><div class="rainbow-photo">${photo}</div></div></div></div></div>`,
    heroSizes: '(max-width: 800px) 70vw, 32vw',
    tiles: 'arches',
  },
  bazaar: {
    font: 'marcellus-latin-400-normal.woff2',
    color: '#1B2559',
    // A wall of tiles: the main photo, three favorites from different places, and patterns from around the world.
    heroPhoto: (photo, picks) => `<div class="quilt"><div class="big">${photo}</div>${['star', 'waves', 'weave', 'steps', 'knit', 'flower'].map((name) => `<div class="pattern ${name}"></div>`).join('')}${picks.map((p) => `<div>${p}</div>`).join('')}</div>`,
    heroSizes: '(max-width: 800px) 50vw, 28vw',
    tiles: 'places',
    facet: { field: 'from', label: 'Made in', any: 'Any country', hash: 'from' },
  },
  pets: {
    font: 'bagel-fat-one-latin-400-normal.woff2',
    color: '#7496CC',
    heroPhoto: (photo) => `<div class="hero-photo">${photo}</div>`,
    heroSizes: '(max-width: 800px) 100vw, 50vw',
    tiles: 'tags',
    facet: { field: 'pet', label: 'For', any: 'Dogs and cats', hash: 'for', several: true },
    heroChoices: true,
  },
};

export function buildShop({ id, shop, catalogue, settings, esc, when, paragraphs, img, slug, telHref, absolute, policies = [] }) {
  const look = looks[id];
  const policyLine = policies.length ? `<p class="small">Please read our ${policies.map((p, n) => `${n ? (n === policies.length - 1 ? ' and ' : ', ') : ''}<a href="${p.url}">${esc(p.title.toLowerCase())}</a>`).join('')}.</p>` : '';
  const open = shop.accept_orders === true;
  // Online payment turns on when STRIPE_SECRET_KEY is saved in Netlify. The key itself never goes into a page.
  const key = process.env.STRIPE_SECRET_KEY;
  const pay = canPay(shop, key);
  const test = stripeMode(key) === 'test';
  const payment = shop.payment ?? {};
  if (key && !stripeMode(key)) console.warn('STRIPE_SECRET_KEY is not a secret key. It should start with sk_test_, sk_live_, rk_test_ or rk_live_.');
  const notice = [!open && shop.closed_message, test && 'Test mode: no real payments are taken.'].filter(Boolean).join(' ');
  const steps = pay && payment.steps?.length ? payment.steps : shop.steps;
  const brand = shop.brand_name || 'Maayin';
  const money = (n) => `$${Number(n || 0).toFixed(2)}`;

  const categories = shopCategories(catalogue, id);
  const products = categories.flatMap((c) => c.products);
  const facet = look.facet;
  // "Dogs and cats" counts as both dogs and cats.
  const groupsOf = (p) => {
    const value = facet ? String(p[facet.field] ?? '').trim() : '';
    const names = facet?.several ? value.split(/,| and /) : [value];
    return names.map((v) => v.trim()).filter(Boolean).map((v) => v[0].toUpperCase() + v.slice(1));
  };
  const facetText = (p) => (facet ? String(p[facet.field] ?? '').trim() : '');
  const groups = [...new Set(products.flatMap(groupsOf))].map((name) => ({ name, id: slug(name), count: products.filter((p) => groupsOf(p).includes(name)).length }));
  const guide = (shop.size_guide?.sizes ?? []).filter((s) => s.size);

  // What the bag needs to know about each product.
  const data = JSON.stringify({
    id,
    delivery: pay ? { price: cents(payment.delivery_price), freeOver: cents(payment.free_delivery_over) } : null,
    products: Object.fromEntries(
      products.map((p) => [p.id, { ref: p.ref, name: p.name, price: p.price, url: p.url, photo: p.photo, stock: p.stock, options: p.options.map((o) => o.name) }]),
    ),
  }).replace(/</g, '\\u003c');

  const card = (p) => `
<li class="card" data-ref="${esc(p.ref)}" data-category="${p.categoryId}" data-price="${p.price}" data-groups="${groupsOf(p).map(slug).join(' ')}" data-text="${esc(`${p.name} ${p.category} ${facetText(p)} ${p.summary ?? ''} ${p.material ?? ''}`.toLowerCase())}">
  <a href="${p.url}">
    <span class="card-photo">${when(p.photo, img(p.photo, '', { sizes: '(max-width: 700px) 50vw, 25vw' }))}</span>
    <span class="card-name">${esc(p.name)}</span>${when(facetText(p), `
    <span class="card-from">${esc(facetText(p))}</span>`)}
    <span class="card-price">${money(p.price)}${when(!p.stock, ' <em>Sold out</em>')}</span>
    <span class="card-stars" data-stars hidden></span>
  </a>
</li>`;

  const shell = (title, body, { description = shop.seo_description, photo = shop.photo, current = '' } = {}) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${when(photo, `<meta property="og:image" content="${esc(absolute(photo ?? ''))}">`)}
${when(!open || test, '<meta name="robots" content="noindex">')}
<meta name="theme-color" content="${look.color}">
<link rel="icon" href="${esc(settings.logo || '/favicon.svg')}">
<link rel="preload" href="/fonts/${look.font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/shop.css">
<link rel="stylesheet" href="/shop-${id}.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${when(notice, `<p class="notice">${esc(notice)}</p>`)}
<header class="top"><div class="wrap">
  <a class="brand" href="/">${when(settings.logo, `<img src="${esc(settings.logo)}" alt="">`)}<span>${esc(brand)}</span></a>
  <nav aria-label="Main"><a href="/${id}/shop/"${when(current === 'shop', ' aria-current="page"')}>Shop all</a><a href="/${id}/#categories">Categories</a><a href="/account/">Account</a></nav>
  <a class="bag-link" href="/${id}/bag/"${when(current === 'bag', ' aria-current="page"')}>Bag <span class="bag-count" data-bag-count>0</span></a>
</div></header>
<main id="main">${body}</main>
<footer class="bottom"><div class="wrap">
  <p>&copy; ${new Date().getFullYear()} ${esc(brand)}</p>
  <p>${[settings.phone && `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`, settings.email && `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`].filter(Boolean).join('')}</p>
  ${when(policies.length, `<p>${policies.map((p) => `<a href="${p.url}">${esc(p.title)}</a>`).join('')}</p>`)}
</div></footer>
<p class="toast" role="status" data-toast hidden></p>
<script type="application/json" id="shop-data">${data}</script>
<script src="/shop.js" defer></script>
</body>
</html>`;

  const write = (path, html) => {
    mkdirSync(`dist${path}`, { recursive: true });
    writeFileSync(`dist${path}index.html`, html);
  };

  /* ---------- shop front ---------- */
  const featured = products.filter((p) => p.featured);
  const seen = new Set([shop.photo]);
  const picks = featured
    .filter((p) => p.photo && !seen.has(p.photo) && !seen.has(facetText(p)) && seen.add(p.photo).add(facetText(p)))
    .slice(-2)
    .map((p) => img(p.photo, '', { sizes: '(max-width: 800px) 25vw, 14vw', eager: true }));
  write(
    `/${id}/`,
    shell(
      shop.seo_title || brand,
      `
<section class="hero"><div class="wrap">
  <div class="hero-text">
    <h1>${esc(shop.heading)}</h1>
    ${paragraphs(shop.text)}
    ${
      look.heroChoices && groups.length > 1
        ? `<p class="hero-choices">${groups.map((g) => `<a class="button" href="/${id}/shop/#${facet.hash}-${g.id}">Shop for ${esc(g.name.toLowerCase())}</a>`).join('')}</p>`
        : `<a class="button" href="/${id}/shop/">${esc(shop.button_label || 'Shop everything')}</a>`
    }
  </div>
  ${look.heroPhoto(when(shop.photo, img(shop.photo, shop.photo_description, { sizes: look.heroSizes, eager: true })), picks)}
</div></section>
<section class="wrap section" id="categories">
  <h2>Shop by category</h2>
  <ul class="${look.tiles}">${categories
    .map(
      (c) => `
    <li><a href="/${id}/shop/#${c.id}"><span class="tile">${when(c.photo, img(c.photo, '', { sizes: '(max-width: 700px) 50vw, 16vw' }))}</span><strong>${esc(c.name)}</strong>${when(c.text, `<span>${esc(c.text)}</span>`)}</a></li>`,
    )
    .join('')}
  </ul>
</section>
${when(
  featured.length,
  `<section class="wrap section"><div class="row"><h2>${esc(shop.featured_heading || 'Favorites')}</h2><a href="/${id}/shop/">See all ${products.length} products</a></div><ul class="cards">${featured.map(card).join('')}</ul></section>`,
)}
${when(
  guide.length,
  `<section class="sizes" id="sizes"><div class="wrap">
  <div><h2>${esc(shop.size_guide?.heading)}</h2>${paragraphs(shop.size_guide?.text)}</div>
  <table><thead><tr><th scope="col">Size</th><th scope="col">Chest</th><th scope="col">Back</th><th scope="col">Such as</th></tr></thead><tbody>${guide.map((g) => `<tr><th scope="row">${esc(g.size)}</th><td>${esc(g.chest)}</td><td>${esc(g.back)}</td><td>${esc(g.example)}</td></tr>`).join('')}</tbody></table>
</div></section>`,
)}
${when(shop.note_heading, `<section class="note"><div class="wrap"><h2>${esc(shop.note_heading)}</h2><div>${paragraphs(shop.note_text)}${when(!look.heroChoices && groups.length > 1, `<ul class="countries">${groups.map((c) => `<li><a href="/${id}/shop/#${facet.hash}-${c.id}">${esc(c.name)}</a> <span>${c.count} ${c.count === 1 ? 'product' : 'products'}</span></li>`).join('')}</ul>`)}</div></div></section>`)}
${when(
  steps?.length,
  `<section class="wrap section"><h2>${esc(shop.steps_heading)}</h2><ol class="steps">${(steps ?? []).map((s) => `<li><h3>${esc(s.title)}</h3>${paragraphs(s.text)}</li>`).join('')}</ol></section>`,
)}`,
    ),
  );

  /* ---------- all products ---------- */
  write(
    `/${id}/shop/`,
    shell(
      `Shop all | ${brand}`,
      `
<section class="wrap section shop">
  <h1>Shop all</h1>
  <div class="filters" data-filters hidden>
    <div class="chips" role="group" aria-label="Category"><button type="button" data-show="" aria-pressed="true">Everything</button>${categories.map((c) => `<button type="button" data-show="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join('')}</div>
    <div class="tools">
      <label>Search <input type="search" data-search></label>
      ${when(groups.length > 1, `<label>${esc(facet?.label)} <select data-facet="${facet?.hash}"><option value="">${esc(facet?.any)}</option>${groups.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>`)}
      <label>Sort by <select data-sort><option value="">Our order</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
    </div>
  </div>
  <p class="count" data-count role="status">${products.length} products</p>
  <ul class="cards" data-cards>${products.map(card).join('')}</ul>
  <p class="empty" data-empty hidden>Nothing matches. Try another word or category.</p>
</section>`,
      { current: 'shop' },
    ),
  );

  /* ---------- product pages ---------- */
  for (const p of products) {
    const more = categories.find((c) => c.id === p.categoryId).products.filter((x) => x !== p);
    const others = [...more, ...products.filter((x) => x.categoryId !== p.categoryId && x.featured)].slice(0, 4);
    write(
      p.url,
      shell(
        `${p.name} | ${brand}`,
        `
<section class="wrap section product">
  <div class="product-photo">${when(p.photo, img(p.photo, p.photo_description, { sizes: '(max-width: 800px) 100vw, 50vw', eager: true }))}</div>
  <div>
    <p class="crumb"><a href="/${id}/shop/#${p.categoryId}">${esc(p.category)}</a></p>
    <h1>${esc(p.name)}</h1>
    <p class="price">${money(p.price)}</p>
    <p class="rated" data-rated hidden><a href="#reviews"></a></p>
    ${paragraphs(p.summary)}
    <form data-add="${p.id}">
      ${p.options
        .map(
          (o, i) => `<fieldset><legend>${esc(o.name)}</legend><div class="choices">${o.choices
            .map((c) => `<label><input type="radio" name="option-${i}" value="${esc(c)}" required${o.choices.length === 1 ? ' checked' : ''}><span>${esc(c)}</span></label>`)
            .join('')}</div><p class="error" hidden>Choose a ${esc(o.name.toLowerCase())}.</p>${when(guide.length && p.size_guide !== false && /size/i.test(o.name), `<p class="small"><a href="/${id}/#sizes">How to measure</a></p>`)}</fieldset>`,
        )
        .join('')}
      <p class="left" data-left role="status"></p>
      ${p.stock ? '<button class="button" type="submit">Add to bag</button>' : '<p class="sold">Sold out for now</p>'}
    </form>
    ${paragraphs(p.details)}
    ${when(p.material || facetText(p), `<dl>${when(p.material, `<div><dt>Made from</dt><dd>${esc(p.material)}</dd></div>`)}${when(facetText(p), `<div><dt>${esc(facet?.label)}</dt><dd>${esc(facetText(p))}</dd></div>`)}</dl>`)}
  </div>
</section>
<section class="wrap section reviews" id="reviews" data-reviews="${esc(p.ref)}">
  <h2>Reviews</h2>
  <p class="score" data-score hidden></p>
  <p data-no-reviews>No reviews yet.</p>
  <ul data-review-list></ul>
  <button class="button quiet" type="button" data-write>Write a review</button>
  <form class="review-form" data-review hidden novalidate>
    <h3>Rate ${esc(p.name)}</h3>
    <p class="small" data-buyers>Reviews are for customers who bought this from us. Your order number is in your order email.</p>
    <fieldset class="stars-in"><legend>Your rating</legend>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="rating" value="${n}"><span aria-hidden="true">&#9733;</span><span class="hide">${n} ${n === 1 ? 'star' : 'stars'}</span></label>`).join('')}</fieldset>
    <div class="pair" data-proof><div class="field"><label for="r-order">Order number</label><input id="r-order" name="order" placeholder="O-2027-001" autocomplete="off"></div><div class="field"><label for="r-email">Email you ordered with</label><input id="r-email" name="email" type="email" autocomplete="email"></div></div>
    <div class="field"><label for="r-text">Your review (optional)</label><textarea id="r-text" name="text" rows="4" maxlength="1500"></textarea></div>
    <div class="field"><label for="r-name">Name to show</label><input id="r-name" name="name" maxlength="40" autocomplete="given-name"></div>
    <button class="button" type="submit">Post review</button>
    <p class="error" data-review-error role="alert" hidden></p>
  </form>
  <p class="thanks" data-review-thanks role="status" tabindex="-1" hidden>Thank you. Your review is now on this page.</p>
</section>
${when(others.length, `<section class="wrap section"><h2>You might also like</h2><ul class="cards">${others.map(card).join('')}</ul></section>`)}`,
        { description: p.summary || shop.seo_description, photo: p.photo },
      ),
    );
  }

  /* ---------- bag and order form ---------- */
  const field = (id, label, attrs = '', optional = false) =>
    `<div class="field"><label for="${id}">${label}${optional ? ' (optional)' : ''}</label><input id="${id}" name="${id}" ${attrs}${optional ? '' : ` required aria-describedby="${id}-error"`}>${optional ? '' : `<p class="error" id="${id}-error" hidden></p>`}</div>`;
  write(
    `/${id}/bag/`,
    shell(
      `Your bag | ${brand}`,
      `
<section class="wrap section bag">
  <h1 data-bag-title>Your bag</h1>
  <noscript><p>The bag needs JavaScript. Please turn it on in your browser, or contact us to order.</p></noscript>
  <div data-bag-empty hidden><p>Your bag is empty.</p><a class="button" href="/${id}/shop/">Shop everything</a></div>
  <div class="bag-grid" data-bag-full hidden>
    <div><ul class="lines" data-lines></ul><p class="subtotal">Subtotal <strong data-subtotal></strong></p>${when(pay, `<p class="extra">Delivery <span data-delivery></span></p>${taxOn(shop) ? '<p class="extra">Sales tax <span>Added on the next page</span></p>' : ''}<p class="subtotal total">${taxOn(shop) ? 'Total before tax' : 'Total'} <strong data-total></strong></p>`)}<p class="small">${esc(pay ? payment.note : shop.checkout_note)}</p></div>
    ${
      pay
        ? `<form class="order" data-pay>
      <h2>Pay for your order</h2>
      <p data-who hidden></p>
      <p>You enter your address and card on Stripe's secure payment page.</p>
      <div class="field"><label for="notes">Anything we should know? (optional)</label><textarea id="notes" name="notes" rows="3" maxlength="490"></textarea></div>
      ${policyLine}
      <button class="button" type="submit">Pay now</button>
      <p class="error" data-form-error role="alert" hidden></p>
      ${when(test, '<p class="small">To try it, use card number 4242 4242 4242 4242, any future date and any 3-digit code.</p>')}
    </form>`
        : open
        ? `<form class="order" name="${id}-order" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
      <h2>Send your order</h2>
      <p data-who hidden></p>
      <input type="hidden" name="form-name" value="${id}-order"><input type="hidden" name="subject" value="New ${esc(brand)} order"><input type="hidden" name="order"><input type="hidden" name="lines"><input type="hidden" name="subtotal">
      <p hidden><label>Leave this empty <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
      ${field('name', 'Name', 'autocomplete="name"')}
      <div class="pair">${field('phone', 'Phone', 'type="tel" autocomplete="tel"')}${field('email', 'Email', 'type="email" autocomplete="email"')}</div>
      ${field('address', 'Street address', 'autocomplete="address-line1"')}
      ${field('apartment', 'Apartment or unit', 'autocomplete="address-line2"', true)}
      <div class="trio">${field('city', 'City', 'autocomplete="address-level2"')}${field('state', 'State', 'autocomplete="address-level1" maxlength="20"')}${field('zip', 'ZIP code', 'autocomplete="postal-code" inputmode="numeric" maxlength="10"')}</div>
      <div class="field"><label for="notes">Anything we should know? (optional)</label><textarea id="notes" name="notes" rows="3" maxlength="500"></textarea></div>
      ${policyLine}
      <button class="button" type="submit">Send order</button>
      <p class="error" data-form-error role="alert" hidden>Your order was not sent. Check your connection and try again${settings.phone ? `, or call ${esc(settings.phone)}` : ''}.</p>
    </form>`
        : `<div class="order closed"><h2>Orders open soon</h2>${paragraphs(shop.closed_message)}${when(settings.email, `<p>Questions? Write to <a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>.</p>`)}</div>`
    }
  </div>
  <div class="sent" data-sent tabindex="-1" hidden><h1>${esc((pay ? payment.success_heading : shop.success_heading) || 'Order sent')}</h1>${paragraphs(pay ? payment.success_text : shop.success_text)}<p data-who-sent hidden></p><a class="button" href="/${id}/">Back to the shop</a></div>
</section>`,
      { current: 'bag' },
    ),
  );
  console.log(`Built /${id}/ with ${categories.length} categories and ${products.length} products. Orders are ${open ? 'open' : 'closed (preview)'}. Online payment is ${pay ? (test ? 'in test mode' : 'live') : 'off'}.`);
}
