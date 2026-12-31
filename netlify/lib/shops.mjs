// The three shops as they are on the website, and the prices to charge.
import baby from '../../content/baby.json' with { type: 'json' };
import babyProducts from '../../content/baby-products.json' with { type: 'json' };
import bazaar from '../../content/bazaar.json' with { type: 'json' };
import bazaarProducts from '../../content/bazaar-products.json' with { type: 'json' };
import pets from '../../content/pets.json' with { type: 'json' };
import petsProducts from '../../content/pets-products.json' with { type: 'json' };
import { cents, shopCategories, variantKey } from '../../catalogue.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const make = (id, shop, catalogue) => [id, { shop, products: shopCategories(catalogue, id).flatMap((c) => c.products) }];
export const shops = new Map([make('baby', baby, babyProducts), make('bazaar', bazaar, bazaarProducts), make('pets', pets, petsProducts)]);

/** Checks what a browser says is in a bag. Names and prices always come from the website's own product list. */
export function price(shopId, wanted) {
  const products = new Map(shops.get(shopId).products.map((p) => [p.id, p]));
  if (!Array.isArray(wanted) || !wanted.length || wanted.length > 50) return { problem: tx('Your bag is empty or has too many different items.') };
  const lines = [];
  for (const line of wanted) {
    const p = products.get(line?.id);
    if (!p || !p.stock || !cents(p.price)) return { problem: tx('Something in your bag is no longer available. Reload the page to update your bag.') };
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 20) return { problem: tx('Choose between 1 and 20 of {name}.', { name: p.name }) };
    const picks = Array.isArray(line.picks) ? line.picks : [];
    if (picks.length !== p.options.length || p.options.some((o, n) => !o.choices.includes(picks[n]))) return { problem: tx('The choices for {name} have changed. Remove it and add it again.', { name: p.name }) };
    lines.push({ ref: p.ref, name: p.name, category: p.category, picks, chosen: p.options.map((o, n) => `${o.name}: ${picks[n]}`).join(', '), qty: line.qty, price: cents(p.price) / 100, photo: p.photo, tax: p.tax, variant: variantKey(picks) });
  }
  return { lines, subtotal: lines.reduce((sum, l) => sum + cents(l.price) * l.qty, 0) };
}
