// Finds every small text in the code, so the admin area can list it under Words.
// A text belongs there when the code asks for it with tx('…') or tx.raw('…'). Nothing has to be listed by hand.
import { readFileSync } from 'node:fs';

const shared = ['Every page', 'core/site.mjs'];
const form = [['Request form and services', 'core/enquiry.mjs', 'core/service.mjs', 'static/script.js'], shared];
const shop = [['Menu, products, bag and reviews', 'core/shop.mjs', 'static/shop.js'], shared];
const parts = [
  { id: 'maayin', name: 'Main page', files: [['Main page, policies and messages', 'brands/maayin/brand.mjs'], shared], also: ['We are working on this website and will be back soon.'], not: ['{company} main site', 'Explore our other businesses'] },
  { id: 'improvement', name: 'Home Improvement', files: [['Only on this website', 'brands/improvement/brand.mjs', 'brands/improvement/house.mjs'], ...form] },
  { id: 'interior', name: 'Home Interior', files: [['Only on this website', 'brands/interior/brand.mjs'], ...form] },
  { id: 'bazaar', name: 'Bazaar', files: [['Only on this website', 'brands/bazaar/brand.mjs'], ...shop] },
  { id: 'baby', name: 'Baby', files: [['Only on this website', 'brands/baby/brand.mjs'], ...shop] },
  { id: 'pets', name: 'Pets', files: [['Only on this website', 'brands/pets/brand.mjs', 'brands/pets/script.js'], ...shop] },
  { id: 'account', name: 'Customer accounts', files: [['Customer accounts', 'static/account/account.js']], also: ['Your account needs JavaScript.'] },
  { id: 'progress', name: 'Request progress', files: [['Stages of a job', 'static/stages.js'], ['The page customers follow', 'static/track.js']] },
  { id: 'vendors', name: 'Vendors', files: [['Registration questions', 'vendor-fields.mjs'], ['Registration page', 'static/vendors/register.js', 'static/vendors/form.js'], ['Vendor area', 'static/vendors/area.js', 'static/vendors/shared.js']], also: ['The vendor area needs JavaScript.'] },
  { id: 'emails', name: 'Emails', files: [['Emails', 'netlify/lib/mail.mjs']] },
  { id: 'invoices', name: 'Invoices', files: [['Invoices', 'static/admin/invoices.js']] },
  {
    id: 'messages',
    name: 'Error messages',
    files: [
      ['Paying and orders', 'netlify/functions/checkout.mjs', 'netlify/lib/shops.mjs', 'netlify/lib/stock.mjs'],
      ['Reviews and requests', 'netlify/functions/reviews.mjs', 'netlify/functions/track.mjs'],
      ['Accounts and passwords', 'netlify/functions/account.mjs', 'netlify/lib/customers.mjs', 'netlify/lib/accounts.mjs', 'static/admin/sign-in.js', 'static/admin/dom.js'],
      ['Vendors', 'netlify/functions/vendor.mjs', 'netlify/functions/vendor-jobs.mjs', 'netlify/functions/vendor-file.mjs', 'netlify/lib/vendors.mjs'],
      ['Connection', 'static/admin/ask.js'],
    ],
  },
];

const cooked = (text) => text.replace(/\\(n|.)/gs, (_, c) => (c === 'n' ? '\n' : c)).trim();
function textsIn(file) {
  const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
  return [...code.matchAll(/\btx(?:\.raw)?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/gs)].map((m) => cooked(m[2]));
}

/** [{ id, name, groups: [{ name, texts }] }]. Within one part of the website, a text is listed once. */
export const wording = () =>
  parts.map(({ id, name, files, also = [], not = [] }) => {
    const seen = new Set(['', ...not]);
    const groups = files.map(([group, ...from], n) => ({ name: group, texts: [...from.flatMap(textsIn), ...(n ? [] : also)].filter((t) => !seen.has(t) && seen.add(t)) }));
    return { id, name, groups: groups.filter((g) => g.texts.length) };
  });
