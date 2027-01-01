// The online shops: product filters, the bag and the order form.
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const { id: shopId, root, products: shop, delivery } = JSON.parse($('#shop-data').textContent);
const money = (n) => `$${n.toFixed(2)}`;
const MOST = 20; // of one item

/* ---------- the bag, kept in this browser ---------- */
let bag = [];
try {
  bag = JSON.parse(localStorage.getItem(`maayin-${shopId}-bag`)) || [];
} catch {
  /* storage is blocked: the bag lasts until the page closes */
}
// Forget anything that has been removed from the shop or sold out.
bag = Array.isArray(bag) ? bag.filter((l) => shop[l.id]?.stock && Number.isInteger(l.qty) && l.qty > 0 && Array.isArray(l.picks) && l.picks.length === shop[l.id].options.length) : [];
const save = () => {
  try {
    localStorage.setItem(`maayin-${shopId}-bag`, JSON.stringify(bag));
  } catch {
    /* see above */
  }
  const n = bag.reduce((sum, l) => sum + l.qty, 0);
  $$('[data-bag-count]').forEach((e) => (e.textContent = n));
};
save();

let toastTimer;
function toast(text) {
  const t = $('[data-toast]');
  t.textContent = text;
  const link = document.createElement('a');
  link.href = `${root}/bag/`;
  link.textContent = tx('See bag');
  t.append(link);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 5000);
}

/* ---------- the menu ---------- */
// It closes once it has taken you somewhere, also when that is on the same page.
const menu = $('#menu');
$$('a', menu).forEach((a) =>
  a.addEventListener('click', () => {
    menu.hidePopover?.();
    if (a.pathname === location.pathname && a.hash !== '#sizes') scrollTo({ top: 0 });
  }),
);

/* ---------- live stock and ratings ---------- */
// The pages work without this. It only adds what is left and what buyers think.
let left = {};
const amountLeft = (id, picks) => {
  const counts = left[shop[id].ref];
  return counts ? counts[picks.join(' / ')] ?? 0 : Infinity;
};
const most = (l) => Math.min(MOST, amountLeft(l.id, l.picks));
const stars = (n) => {
  const s = document.createElement('span');
  s.className = 'stars';
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', tx('{n} out of 5 stars', { n }));
  s.style.setProperty('--rating', `${(n / 5) * 100}%`);
  return s;
};
const reviewCount = (n) => (n === 1 ? tx('{n} review', { n }) : tx('{n} reviews', { n }));
async function live(fresh) {
  try {
    const response = await fetch(`/api/shop?shop=${shopId}${fresh ? `&at=${Date.now()}` : ''}`);
    if (!response.ok) return;
    const data = await response.json();
    left = data.left;
    $$('.card').forEach((c) => {
      const rating = data.ratings[c.dataset.ref];
      const at = $('[data-stars]', c);
      if (rating) at.replaceChildren(stars(rating.average), ` ${rating.average} (${rating.count})`);
      at.hidden = !rating;
      const counts = left[c.dataset.ref];
      if (counts && !$('em', c) && !Object.values(counts).some((n) => n > 0)) {
        const gone = document.createElement('em');
        gone.textContent = tx('Sold out');
        $('.card-price', c).append(' ', gone);
      }
    });
    const reviews = $('[data-reviews]');
    const rating = reviews && data.ratings[reviews.dataset.reviews];
    if (rating) {
      $('[data-rated] a').replaceChildren(stars(rating.average), ` ${rating.average} (${reviewCount(rating.count)})`);
      $('[data-rated]').hidden = false;
      $('[data-score]').replaceChildren(stars(rating.average), tx(' {average} out of 5, from {reviews}', { average: rating.average, reviews: reviewCount(rating.count) }));
      $('[data-score]').hidden = false;
    }
    drawLeft();
    if (lines) drawBag();
  } catch {
    /* no connection: the page stays as it was built */
  }
}

/* ---------- product page ---------- */
const add = $('[data-add]');
const chosen = () => $$('fieldset', add).map((g) => $('input:checked', g)?.value);
function drawLeft() {
  const button = add && $('[type="submit"]', add);
  if (!button) return;
  const picks = chosen();
  const counts = left[shop[add.dataset.add].ref];
  if (!counts) return;
  // Cross out choices that cannot be had together with what is chosen so far.
  $$('fieldset', add).forEach((g, at) =>
    $$('input', g).forEach((input) => {
      const fits = Object.entries(counts).some(([key, n]) => {
        const parts = key.split(' / ');
        return n > 0 && parts[at] === input.value && picks.every((p, i) => i === at || !p || parts[i] === p);
      });
      input.closest('label').classList.toggle('gone', !fits);
      input.closest('label').title = fits ? '' : tx('Sold out');
    }),
  );
  const whole = picks.every(Boolean);
  const n = whole ? amountLeft(add.dataset.add, picks) : Math.max(0, ...Object.values(counts));
  button.disabled = n < 1;
  button.textContent = n < 1 ? tx('Sold out') : tx('Add to bag');
  $('[data-left]', add).textContent = whole && n > 0 && n <= 5 ? tx('Only {n} left', { n }) : '';
}
if (add) {
  add.addEventListener('change', drawLeft);
  add.noValidate = true;
  add.addEventListener('change', (e) => e.target.closest('fieldset')?.querySelector('.error').setAttribute('hidden', ''));
  add.addEventListener('submit', (e) => {
    e.preventDefault();
    const groups = $$('fieldset', add);
    const missing = groups.filter((g) => !$('input:checked', g));
    groups.forEach((g) => ($('.error', g).hidden = !missing.includes(g)));
    if (missing.length) return $('input', missing[0]).focus();
    const id = add.dataset.add;
    const picks = groups.map((g) => $('input:checked', g).value);
    const same = bag.find((l) => l.id === id && l.picks.join('|') === picks.join('|'));
    if (same && same.qty >= most(same)) return toast(same.qty >= MOST ? tx('You can order up to {n} of one item.', { n: MOST }) : tx('All we have left is already in your bag.'));
    if (same) same.qty += 1;
    else bag.push({ id, picks, qty: 1 });
    save();
    toast(tx('Added to your bag.'));
  });
}

/* ---------- search and filters ---------- */
// "Bags" finds "bag" too.
const finds = (text, word) => text.includes(word) || (word.length > 3 && word.endsWith('s') && text.includes(word.slice(0, -1)));
const cards = $('[data-cards]');
if (cards) {
  const all = $$('.card', cards);
  const search = $('[data-search]');
  const sort = $('[data-sort]');
  const facet = $('[data-facet]');
  const within = $('[data-in]');
  const form = $('[data-search-form]');
  const buttons = $$('[data-show]');
  $('[data-filters]').hidden = false;
  let category = '';
  const draw = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((c) => (!category || c.dataset.category === category) && (!facet?.value || c.dataset.groups.split(' ').includes(facet.value)) && words.every((w) => finds(c.dataset.text, w)));
    const order = [...all];
    if (sort.value) order.sort((a, b) => (sort.value === 'low' ? 1 : -1) * (a.dataset.price - b.dataset.price));
    order.forEach((c) => {
      c.hidden = !shown.includes(c);
      cards.append(c);
    });
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.show === category));
    $$('[data-link]').forEach((a) => (a.dataset.link === category ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    within.value = category;
    $('[data-list-title]').textContent = category ? within.selectedOptions[0].textContent : tx('Shop all');
    const q = search.value.trim();
    const amount = shown.length === 1 ? tx('{n} product', { n: 1 }) : tx('{n} products', { n: shown.length });
    $('[data-count]').textContent = q ? tx('{amount} for “{words}”', { amount, words: q }) : amount;
    $('[data-empty]').hidden = shown.length > 0;
  };
  // The address remembers the search, so it can be shared and the back button returns to it.
  const remember = () => {
    const q = search.value.trim();
    history.replaceState(null, '', `${location.pathname}${q ? `?q=${encodeURIComponent(q)}` : ''}${category ? `#${category}` : ''}`);
  };
  const fromAddress = () => {
    let wanted = location.hash.slice(1);
    try { wanted = decodeURIComponent(wanted); } catch { /* not ours */ }
    wanted ||= new URLSearchParams(location.search).get('in') ?? '';
    category = buttons.some((b) => b.dataset.show === wanted) ? wanted : '';
    if (facet) facet.value = wanted.startsWith(`${facet.dataset.facet}-`) ? wanted.slice(facet.dataset.facet.length + 1) : '';
    draw();
  };
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      category = b.dataset.show;
      remember();
      draw();
    }),
  );
  // On this page the list follows while you type.
  search.addEventListener('input', () => {
    remember();
    draw();
  });
  within.addEventListener('change', () => {
    category = within.value;
    remember();
    draw();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    search.blur(); // puts the keyboard of a phone away
    cards.closest('.listing').scrollIntoView();
  });
  sort.addEventListener('change', draw);
  facet?.addEventListener('change', draw);
  addEventListener('hashchange', () => {
    search.value = ''; // a category from the menu shows all of it
    fromAddress();
    remember();
  });
  search.value = new URLSearchParams(location.search).get('q')?.slice(0, 80) ?? '';
  fromAddress();
  if (location.search.includes('in=')) remember();
}

/* ---------- bag page ---------- */
const lines = $('[data-lines]');
const total = () => bag.reduce((sum, l) => sum + Math.round(shop[l.id].price * 100) * l.qty, 0) / 100;
const picksText = (l) => l.picks.map((p, i) => `${shop[l.id].options[i]}: ${p}`).join(', ');
function drawBag() {
  // Someone else may have bought the last ones since they went into this bag.
  const before = JSON.stringify(bag);
  bag = bag.filter((l) => most(l) > 0).map((l) => ({ ...l, qty: Math.min(l.qty, most(l)) }));
  if (JSON.stringify(bag) !== before) {
    save();
    toast(tx('We have less left than you had in your bag, so we updated it.'));
  }
  $('[data-bag-empty]').hidden = bag.length > 0;
  $('[data-bag-full]').hidden = bag.length === 0;
  $('[data-subtotal]').textContent = money(total());
  if (delivery) {
    const cents = Math.round(total() * 100);
    const cost = delivery.freeOver && cents >= delivery.freeOver ? 0 : delivery.price;
    $('[data-delivery]').textContent = cost ? money(cost / 100) : tx('Free');
    $('[data-total]').textContent = money((cents + cost) / 100);
  }
  lines.replaceChildren(
    ...bag.map((l, i) => {
      const p = shop[l.id];
      const li = document.createElement('li');
      li.innerHTML = '<div class="thumb"><img alt=""></div><div class="what"><a></a><span></span></div><div class="sum"></div><div class="qty"><button type="button" data-less>&minus;</button><output></output><button type="button" data-more>+</button><button type="button" class="drop"></button></div>';
      $('.drop', li).textContent = tx('Remove');
      if (p.photo) $('img', li).src = p.photo.includes('images.unsplash.com') ? `${p.photo}&w=240` : p.photo;
      $('.what a', li).textContent = p.name;
      $('.what a', li).href = p.url;
      $('.what span', li).textContent = picksText(l);
      $('.sum', li).textContent = money(p.price * l.qty);
      $('output', li).textContent = l.qty;
      const change = (by, focus) => {
        l.qty = Math.min(most(l), l.qty + by);
        if (l.qty < 1) bag.splice(i, 1);
        save();
        drawBag();
        (focus && lines.children[i] ? $(focus, lines.children[i]) : $('[data-bag-title]')).focus?.();
      };
      $('[data-less]', li).setAttribute('aria-label', tx('One less {name}', { name: p.name }));
      $('[data-more]', li).setAttribute('aria-label', tx('One more {name}', { name: p.name }));
      $('.drop', li).setAttribute('aria-label', tx('Remove {name}', { name: p.name }));
      $('[data-more]', li).disabled = l.qty >= most(l);
      $('[data-less]', li).addEventListener('click', () => change(-1, '[data-less]'));
      $('[data-more]', li).addEventListener('click', () => change(1, '[data-more]'));
      $('.drop', li).addEventListener('click', () => change(-l.qty, '.drop'));
      return li;
    }),
  );
}
if (lines) drawBag();

/* ---------- paying with Stripe ---------- */
const pay = $('[data-pay]');
if (pay) {
  const button = $('[type="submit"]', pay);
  const failed = $('[data-form-error]', pay);
  const ready = (yes) => {
    button.disabled = !yes;
    button.textContent = yes ? tx('Pay now') : tx('Opening payment page');
  };
  // Coming back from Stripe with the browser's Back button.
  addEventListener('pageshow', () => ready(true));
  pay.addEventListener('submit', async (e) => {
    e.preventDefault();
    failed.hidden = true;
    ready(false);
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shop: shopId, lines: bag, notes: $('#notes').value }),
      });
      const answer = await response.json();
      if (answer.url) return location.assign(answer.url);
      failed.textContent = answer.message;
    } catch {
      failed.textContent = tx('The payment page did not open. Check your connection and try again.');
    }
    failed.hidden = false;
    ready(true);
  });
}
if ($('[data-sent]') && new URLSearchParams(location.search).has('paid')) {
  // Records the order now. If this does not get through, it is recorded within the hour.
  fetch('/api/order-check', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session: new URLSearchParams(location.search).get('paid') }) }).catch(() => {});
  bag = [];
  save();
  history.replaceState(null, '', location.pathname);
  $('[data-bag-title]').hidden = true;
  $('[data-bag-empty]').hidden = true;
  $('[data-bag-full]').hidden = true;
  $('[data-sent]').hidden = false;
  $('[data-sent]').focus();
}

/* ---------- the customer's account ---------- */
// Only on the bag page. Without an answer, ordering works as before.
if ($('[data-who]') || $('[data-who-sent]')) {
  const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text });
  fetch('/api/account', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((answer) => {
      const me = answer?.customer;
      if (!me && !answer?.email) return;
      const here = $('[data-who]');
      if (here) {
        if (me) here.append(tx('Signed in as {name}. This order is saved in ', { name: me.name }), link(`/account/?from=${shopId}`, tx('your account')), '.');
        else here.append(link(`/account/?back=/${shopId}/bag/`, tx('Sign in or create an account')), tx(' to keep this order and your address for next time. You can also order without one.'));
        here.hidden = false;
      }
      const sent = $('[data-who-sent]');
      if (me) sent.append(tx('Follow it under '), link(`/account/?from=${shopId}`, tx('your orders')), '.');
      else sent.append(link(`/account/?from=${shopId}#join`, tx('Create an account')), tx(' with the same email address to follow this order.'));
      sent.hidden = false;
      const fields = me && $('form.order:not([data-pay])');
      if (fields) {
        const a = me.address;
        for (const [id, value] of Object.entries({ name: me.name, email: me.email, phone: me.phone, address: a.line1, apartment: a.line2, city: a.city, state: a.state, zip: a.zip })) if (value && !document.getElementById(id).value) document.getElementById(id).value = value;
      }
    })
    .catch(() => {});
}

/* ---------- order form ---------- */
const form = $('form.order:not([data-pay])');
if (form) {
  const usDigits = (v) => {
    if (/[^\d+().\-\s]/.test(v)) return '';
    const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^(\d)\1+$/.test(d) ? d : '';
  };
  const goodEmail = (v) => v.length <= 254 && /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i.test(v);
  const checks = {
    name: (v) => (v ? '' : tx('Enter your name.')),
    phone: (v) => (usDigits(v) ? '' : tx('Enter a 10-digit US phone number, such as (215) 555-0123.')),
    email: (v) => (goodEmail(v) ? '' : tx('Enter an email address, such as name@example.com.')),
    address: (v) => (v ? '' : tx('Enter your street address.')),
    city: (v) => (v ? '' : tx('Enter your city.')),
    state: (v) => (/^[a-z .]{2,20}$/i.test(v) ? '' : tx('Enter your state.')),
    zip: (v) => (/^\d{5}(-\d{4})?$/.test(v) ? '' : tx('Enter a 5-digit ZIP code.')),
  };
  const check = (id) => {
    const input = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    input.value = input.value.trim();
    error.textContent = checks[id](input.value);
    error.hidden = !error.textContent;
    if (error.hidden) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
    if (id === 'phone' && error.hidden) input.value = usDigits(input.value).replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
    return error.hidden;
  };
  form.noValidate = true;
  Object.keys(checks).forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener('blur', () => input.value && check(id));
    // Clear the message while typing, so the button does not move under the pointer.
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid') && !checks[id](input.value.trim())) {
        input.removeAttribute('aria-invalid');
        document.getElementById(`${id}-error`).hidden = true;
      }
    });
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = Object.keys(checks).filter((id) => !check(id));
    if (wrong.length) {
      const first = document.getElementById(wrong[0]);
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center' });
      return;
    }
    const button = $('[type="submit"]', form);
    const failed = $('[data-form-error]');
    failed.hidden = true;
    button.disabled = true;
    // The bag may have been open since before the shop was closed.
    const paused = await fetch('/api/closed', { cache: 'no-store' }).then((r) => r.json()).then((a) => a.closed.includes(shopId)).catch(() => false);
    if (paused) {
      failed.textContent = tx('This shop is under construction, so orders are paused. Please come back soon.');
      failed.hidden = false;
      button.disabled = false;
      return;
    }
    const order = new FormData(form);
    order.set(
      'order',
      bag.map((l) => `${l.qty} x ${shop[l.id].name}${l.picks.length ? ` (${picksText(l)})` : ''}: ${money(shop[l.id].price * l.qty)}`).join('\n'),
    );
    order.set('lines', JSON.stringify(bag.map(({ id, picks, qty }) => ({ id, picks, qty }))));
    order.set('subtotal', money(total()));
    try {
      const response = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(order).toString() });
      if (!response.ok) throw new Error(response.status);
      bag = [];
      save();
      $('[data-bag-title]').hidden = true;
      $('[data-bag-full]').hidden = true;
      const sent = $('[data-sent]');
      sent.hidden = false;
      sent.focus();
      scrollTo(0, 0);
    } catch {
      failed.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}

/* ---------- reviews ---------- */
const reviews = $('[data-reviews]');
if (reviews) {
  const product = reviews.dataset.reviews;
  const write = $('[data-write]');
  const box = $('[data-review]');
  const list = $('[data-review-list]');
  const failed = $('[data-review-error]');
  const key = /^#review=([\w-]{22,64})$/.exec(location.hash)?.[1];
  const openForm = () => {
    write.hidden = true;
    box.hidden = false;
  };
  const drawReviews = async (fresh) => {
    try {
      const response = await fetch(`/api/reviews?shop=${shopId}&product=${encodeURIComponent(product)}${fresh ? `&at=${Date.now()}` : ''}`);
      if (!response.ok) return;
      const { reviews: all } = await response.json();
      $('[data-no-reviews]').hidden = all.length > 0;
      list.replaceChildren(
        ...all.map((r) => {
          const li = document.createElement('li');
          const head = document.createElement('p');
          head.className = 'who';
          const name = document.createElement('strong');
          name.textContent = r.name;
          head.append(stars(r.rating), name, ` ${new Date(r.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`);
          li.append(head);
          for (const [words, style] of [[r.text, 'words'], [r.reply && tx('Our reply: {reply}', { reply: r.reply }), 'answer']]) {
            if (!words) continue;
            const p = document.createElement('p');
            p.className = style;
            p.textContent = words;
            li.append(p);
          }
          return li;
        }),
      );
    } catch {
      /* no connection */
    }
  };
  drawReviews();
  if (key) {
    // From the email: we already know what they bought.
    $('[data-proof]').hidden = true;
    $('[data-buyers]').hidden = true;
    openForm();
    reviews.scrollIntoView();
  }
  write.addEventListener('click', () => {
    openForm();
    $('input', box).focus();
  });
  box.addEventListener('input', () => (failed.hidden = true));
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(box));
    const say = (text) => {
      failed.textContent = text;
      failed.hidden = false;
    };
    if (!data.rating) return say(tx('Choose from 1 to 5 stars.'));
    if (!key && !(data.order.trim() && data.email.trim())) return say(tx('Enter your order number and email address, so we know you bought this.'));
    const button = $('[type="submit"]', box);
    button.disabled = true;
    try {
      const response = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shop: shopId, product, ...data, key, rating: Number(data.rating) }) });
      if (!response.ok) return say((await response.json().catch(() => ({}))).message || tx('Your review was not posted. Try again in a minute.'));
      box.hidden = true;
      $('[data-review-thanks]').hidden = false;
      $('[data-review-thanks]').focus();
      history.replaceState(null, '', location.pathname);
      drawReviews(true);
      live(true);
    } catch {
      say(tx('Your review was not posted. Check your connection and try again.'));
    } finally {
      button.disabled = false;
    }
  });
}
if (cards || add || lines || $('.card')) live();
