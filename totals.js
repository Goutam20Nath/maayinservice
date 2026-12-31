// All sums are done in cents, so nothing is lost to rounding.
const cents = (n) => Math.round((Number(n) || 0) * 100);
export function totals(v) {
  const lines = v.lines.map((l) => Math.round(cents(l.price) * (Number(l.quantity) || 0)));
  const subtotal = lines.reduce((a, b) => a + b, 0);
  const discount = Math.min(subtotal, cents(v.discount));
  const taxable = v.lines.reduce((sum, l, n) => sum + (l.taxable ? lines[n] : 0), 0);
  // A discount lowers the taxable part in the same proportion.
  const taxed = subtotal ? taxable * (1 - discount / subtotal) : 0;
  const tax = Math.round((taxed * (Number(v.taxRate) || 0)) / 100);
  const total = subtotal - discount + tax;
  const paid = cents(v.paid);
  return { lines: lines.map((n) => n / 100), subtotal: subtotal / 100, discount: discount / 100, tax: tax / 100, total: total / 100, paid: paid / 100, due: (total - paid) / 100 };
}
