// Works out what buying a product in bulk costs, what to sell it for and what is left. Used by the page Buying.
// Every amount is in US dollars, apart from "price", which is in the supplier's currency.

/** Customs fees set by U.S. Customs and Border Protection for October 1, 2026 to September 30, 2027. Update them every October. */
export const CUSTOMS = { until: '2027-09-30', rate: 0.3464, least: 34.58, most: 670.86, small: 2.77, smallBelow: 2500, harbor: 0.125 };

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const share = (v) => Math.min(100, Math.max(0, n(v))) / 100;
const cents = (v) => Math.round(v * 100) / 100;

/** Always rounds up, so the price never falls below what was asked for. */
export function nicePrice(price, how) {
  const c = Math.ceil(price * 100 - 1e-6); // whole cents, without the crumbs of computer sums
  if (how === '99') return (Math.ceil((c + 1) / 100) * 100 - 1) / 100;
  if (how === '50') return (Math.ceil(c / 50) * 50) / 100;
  if (how === '1') return Math.ceil(c / 100);
  return c / 100;
}

export function evaluate(v) {
  const abroad = v.origin === 'abroad';
  const quantity = Math.max(0, Math.floor(n(v.quantity)));
  const goods = quantity * n(v.price) * (abroad ? n(v.rate) : 1);

  /* ---------- until it is on your shelf ---------- */
  const duty = abroad ? goods * ((n(v.duty) + n(v.tariff)) / 100) : 0;
  const own = v.processing !== null && v.processing !== '' && v.processing !== undefined;
  const usual = goods <= 0 ? 0 : goods < CUSTOMS.smallBelow ? CUSTOMS.small : Math.min(CUSTOMS.most, Math.max(CUSTOMS.least, (goods * CUSTOMS.rate) / 100));
  const processing = !abroad ? 0 : own ? n(v.processing) : usual;
  const harbor = abroad && v.travel === 'sea' ? (goods * CUSTOMS.harbor) / 100 : 0;
  const parts = [
    { id: 'goods', name: 'The goods', amount: goods },
    { id: 'setup', name: 'Samples, molds and setup', amount: n(v.setup) },
    { id: 'bank', name: 'Bank and currency fees', amount: abroad ? goods * (n(v.bankFee) / 100) : 0 },
    { id: 'freight', name: 'International freight', amount: abroad ? n(v.freight) : 0 },
    { id: 'insurance', name: 'Freight insurance', amount: n(v.insurance) },
    { id: 'duty', name: 'Duty and tariffs', amount: duty },
    { id: 'customs', name: 'Customs fees', amount: processing + harbor },
    { id: 'broker', name: 'Customs broker', amount: abroad ? n(v.broker) : 0 },
    { id: 'delivery', name: 'Delivery to you', amount: n(v.delivery) },
    { id: 'testing', name: 'Testing and inspection', amount: n(v.testing) },
    ...(v.other ?? []).map((o, i) => ({ id: `other-${i}`, name: o.name || 'Other cost', amount: n(o.amount) })),
  ].filter((p) => p.amount > 0);
  const landed = parts.reduce((sum, p) => sum + p.amount, 0);
  const good = Math.floor(quantity * (1 - share(v.bad)) + 1e-9); // units that can be sold
  const unitCost = good ? landed / good : 0;

  /* ---------- selling it ---------- */
  const units = Math.round(good * share(v.sold));
  const fixed = n(v.storage) + n(v.fixed);
  const each = n(v.packing) + n(v.shipping) + n(v.ads) + n(v.feeFixed) / Math.max(1, n(v.perOrder)); // for each unit sold
  const fee = n(v.feeRate) / 100;
  const kept = 1 - share(v.returns); // a returned unit is refunded and not sold again
  const leftOver = (left) => left * n(v.clearance);

  /** Everything at one price and one number of units sold. */
  function at(price, sold, dearer = 1) {
    const sales = sold * price;
    const refunds = sales * (1 - kept);
    const rest = leftOver(good - sold);
    const revenue = sales - refunds + rest;
    const selling = sold * each + sales * fee;
    const buying = landed * dearer;
    const profit = revenue - selling - buying - fixed;
    return { units: sold, sales, refunds, rest, revenue, selling, buying, fixed, profit, margin: revenue > 0 ? (profit / revenue) * 100 : 0, back: buying + fixed > 0 ? (profit / (buying + fixed)) * 100 : 0 };
  }

  let price = 0;
  let problem = '';
  if (!quantity || !goods) problem = 'Add how many units you buy and the price of one.';
  else if (!good) problem = 'No units are left to sell. Check the share that arrives damaged.';
  else if (!units && v.how === 'margin') problem = 'Add how much of it you expect to sell.';
  else if (v.how === 'price') price = cents(n(v.sell));
  else if (v.how === 'markup') price = nicePrice(unitCost * (1 + n(v.markup) / 100), v.round);
  else {
    // The price at which profit is exactly this share of revenue, at the number of units you expect to sell.
    const m = n(v.margin) / 100;
    const room = units * (kept * (1 - m) - fee);
    const need = units * each + landed + fixed - leftOver(good - units) * (1 - m);
    if (room <= 0) problem = 'No price can give this margin after fees and returns. Choose a lower margin.';
    else price = nicePrice(Math.max(0, need / room), v.round);
  }
  if (!problem && !(price > 0)) problem = v.how === 'price' ? 'Add your sell price.' : 'These numbers give no price. Check the costs.';
  const ready = !problem;

  const plan = at(price, units);
  const gain = price * kept - each - price * fee; // what one sold unit adds
  const money = landed + fixed;
  // Units to sell before the money is back. What is left over is sold at the clearance price, if there is one.
  const perUnit = gain - n(v.clearance);
  const stillOpen = money - leftOver(good);
  const even = stillOpen <= 0 ? 0 : perUnit > 0 ? Math.ceil(stillOpen / perUnit - 1e-9) : Infinity;
  const months = n(v.months);
  const lowest = units && units * (kept - fee) > 0 ? nicePrice(Math.max(0, (units * each + money - leftOver(good - units)) / (units * (kept - fee)))) : 0;

  return {
    ready,
    problem,
    quantity,
    good,
    units,
    parts,
    landed,
    unitCost,
    fixed,
    money,
    each: each + price * fee,
    price,
    markup: unitCost ? (price / unitCost - 1) * 100 : 0,
    plan,
    lowest, // the price at which nothing is earned or lost
    even: even <= good ? even : Infinity,
    evenMonths: months && units && even <= units ? (even / units) * months : 0,
    perMonth: months ? plan.profit / months : 0,
    meets: v.goal === null || v.goal === '' || v.goal === undefined ? null : plan.back >= n(v.goal),
    usual,
    less: [100, 75, 50, 25].map((s) => ({ share: s, ...at(price, Math.round((good * s) / 100)) })),
    worse: ready
      ? [
          { name: 'As planned', ...plan },
          { name: 'Buying costs 10% more', ...at(price, units, 1.1) },
          { name: 'You have to lower the price by 10%', ...at(cents(price * 0.9), units) },
          { name: 'Both, and you sell a quarter less', ...at(cents(price * 0.9), Math.round(units * 0.75), 1.1) },
        ]
      : [],
  };
}
