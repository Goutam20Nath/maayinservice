// The product list, read the same way by the website build and by the payment function.
export const slug = (v) =>
  String(v ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';

export function shopCategories(catalogue, shopId) {
  const used = new Set(['shop', 'bag']); // addresses the shop itself uses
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
          const options = (p.options ?? []).filter((o) => o.name && o.choices?.length);
          return { ...p, options, id: pid, price: Number(p.price) || 0, stock: p.in_stock !== false, category: c.name, categoryId: id, from: (p.from ?? '').trim(), url: `/${shopId}/${pid}/` };
        });
      return { ...c, id, products };
    })
    .filter((c) => c.products.length);
}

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
