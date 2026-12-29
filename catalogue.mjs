// The product list, read the same way by the website build and by the payment function.
export const slug = (v) =>
  String(v ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';

export function shopCategories(catalogue, shopId) {
  const used = new Set(['shop', 'bag']); // addresses the shop itself uses
  // "ref" ties a product to its stock, sales and reviews. It is the saved sku, so it survives a new name.
  const skus = new Set((catalogue.categories ?? []).flatMap((c) => (c.products ?? []).map((p) => p.sku).filter(Boolean)));
  const refs = new Set();
  return (catalogue.categories ?? [])
    .filter((c) => c.name && c.visible !== false)
    .map((c) => {
      const id = slug(c.name);
      const products = (c.products ?? [])
        .filter((p) => p.name && p.visible !== false)
        .map((p) => {
          let pid = slug(p.name);
          for (let n = 2; used.has(pid); n++) pid = `${slug(p.name)}-${n}`;
          used.add(pid);
          let ref = p.sku && !refs.has(p.sku) ? p.sku : pid;
          for (let n = 2; refs.has(ref) || (ref !== p.sku && skus.has(ref)); n++) ref = `${pid}-${n}`;
          refs.add(ref);
          const options = (p.options ?? []).filter((o) => o.name && o.choices?.length);
          return { ...p, options, id: pid, ref, price: Number(p.price) || 0, stock: p.in_stock !== false, category: c.name, categoryId: id, url: `/${shopId}/${pid}/`, source: p };
        });
      return { ...c, id, products };
    })
    .filter((c) => c.products.length);
}

/** Gives every product a lasting key, so a later change of name keeps its stock and reviews. */
export function keepRefs(catalogue, shopId) {
  for (const c of shopCategories(catalogue, shopId)) for (const p of c.products) p.source.sku = p.ref;
  const used = new Set();
  for (const c of catalogue.categories ?? []) for (const p of c.products ?? []) {
    if (!p.name) continue;
    if (!p.sku || used.has(p.sku)) {
      const base = slug(p.name);
      let ref = base;
      const taken = new Set((catalogue.categories ?? []).flatMap((x) => (x.products ?? []).filter((y) => y !== p).map((y) => y.sku)));
      for (let n = 2; taken.has(ref); n++) ref = `${base}-${n}`;
      p.sku = ref;
    }
    used.add(p.sku);
  }
}

// Stock is counted for each combination of choices, such as "S / Rose". No choices gives one combination, "".
export const variantKey = (picks) => (picks ?? []).join(' / ');
export const variantsOf = (p) => (p.options ?? []).filter((o) => o.name && o.choices?.length).reduce((all, o) => all.flatMap((v) => o.choices.map((c) => [...v, c])), [[]]).map(variantKey);
export const LOW = 20; // warn below this, unless a product has its own number

// 'test', 'live' or '' from the kind of Stripe key saved in Netlify.
export const stripeMode = (key) => /^(sk|rk)_(test|live)_\w+$/.exec((key ?? '').trim())?.[2] ?? '';

// Whether customers can pay: always in test mode, otherwise only when orders are on.
export const canPay = (shop, key) => {
  const mode = stripeMode(key);
  return shop.visible !== false && (mode === 'test' || (mode === 'live' && shop.accept_orders === true));
};

export const cents = (dollars) => Math.max(0, Math.round((Number(dollars) || 0) * 100));

export const deliveryCents = (shop, subtotal) => {
  const free = cents(shop.payment?.free_delivery_over);
  return free && subtotal >= free ? 0 : cents(shop.payment?.delivery_price);
};
