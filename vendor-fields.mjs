// Every question for vendors, in one place. The registration page, the vendor area, the server and the admin page all use this.
export const KINDS = {
  general: { name: 'General contractor', text: 'You run whole projects and hire others for parts of them.' },
  contractor: { name: 'Contractor', text: 'You do a trade with your own crew, such as painting or plumbing.' },
  subcontractor: { name: 'Subcontractor', text: 'You do part of a job that someone else manages.' },
  supplier: { name: 'Material supplier', text: 'You supply building materials, fixtures or home improvement products.' },
  seller: { name: 'Product seller', text: 'You have clothing, baby products, pet items or other goods for our shops.' },
};
const WORK = ['general', 'contractor', 'subcontractor'];
const GOODS = ['supplier', 'seller'];
export const isGoods = (kind) => GOODS.includes(kind);
/** Vendors choose from one of these lists. The names are the keys in content/vendors.json. */
export const listFor = (kind) => ({ supplier: 'supplies', seller: 'goods' })[kind] ?? 'trades';

const YESNO = { yes: 'Yes', no: 'No' };
const babies = (v) => v.shops?.includes('baby') || v.trades?.some((t) => /baby|child|kid/i.test(t));
const delivers = (v) => v.deliver === 'yes';
const is = (key, ...values) => (v) => values.includes(v[key]);

export const PARTS = { company: 'Your company', offer: 'What you do', cover: 'License and insurance', safety: 'Safety and track record' };
/** for: which vendors get the question (everyone without it). when: only after a certain answer. need: must be answered. */
export const FIELDS = [
  { part: 'company', key: 'company', label: 'Company name', max: 120, need: true, auto: 'organization' },
  { part: 'company', key: 'business', label: 'Type of business', type: 'choice', options: { llc: 'LLC', corporation: 'Corporation', partnership: 'Partnership', sole: 'Sole proprietor' }, need: true },
  { part: 'company', key: 'name', label: 'Contact person', max: 80, need: true, auto: 'name' },
  { part: 'company', key: 'phone', label: 'Phone', type: 'tel', max: 40, need: true, auto: 'tel' },
  { part: 'company', key: 'address', label: 'Business address', type: 'long', rows: 2, max: 300, need: true, auto: 'street-address' },
  { part: 'company', key: 'website', label: 'Website', type: 'url', max: 200, auto: 'url' },
  { part: 'company', key: 'years', label: 'Years in business', type: 'number', max: 200, need: true },

  { part: 'offer', key: 'trades', for: WORK, label: 'Your trades', type: 'list', need: true, hint: 'We send you jobs for the trades you choose.' },
  { part: 'offer', key: 'trades', for: ['supplier'], label: 'What do you supply?', type: 'list', need: true, hint: 'We ask you for prices on the things you choose.' },
  { part: 'offer', key: 'shops', for: ['seller'], label: 'Which of our shops fits your products?', type: 'many', options: { baby: 'Baby', bazaar: 'Bazaar', pets: 'Pets' }, need: true },
  { part: 'offer', key: 'trades', for: ['seller'], label: 'What do you sell?', type: 'list', need: true },
  { part: 'offer', key: 'area', for: WORK, label: 'Where do you work?', max: 300, need: true, example: 'Montgomery County, Bucks County' },
  { part: 'offer', key: 'crew', for: WORK, label: 'How many people work for you?', type: 'number', max: 100000, need: true, hint: 'Enter 0 if you work alone.' },
  { part: 'offer', key: 'largest', for: ['general'], label: 'Largest project you have managed', max: 200, need: true, example: 'Two-story addition, $180,000' },
  { part: 'offer', key: 'permits', for: ['general'], label: 'Do you arrange permits and inspections?', type: 'choice', options: YESNO, need: true },
  { part: 'offer', key: 'subs', for: ['general', 'contractor'], label: 'Do you use subcontractors?', type: 'choice', options: YESNO, need: true },
  { part: 'offer', key: 'subsChecked', for: ['general', 'contractor'], when: is('subs', 'yes'), label: 'Do you check that your subcontractors are insured?', type: 'choice', options: YESNO, need: true },
  { part: 'offer', key: 'tools', for: ['subcontractor'], label: 'Do you bring your own tools and transport?', type: 'choice', options: YESNO, need: true },
  { part: 'offer', key: 'notice', for: ['subcontractor'], label: 'How much notice do you need before a job?', max: 120, example: 'One week' },
  { part: 'offer', key: 'role', for: ['supplier'], label: 'Your business is a', type: 'choice', options: { maker: 'Manufacturer', distributor: 'Distributor', wholesaler: 'Wholesaler', store: 'Store' }, need: true },
  { part: 'offer', key: 'brands', for: ['supplier'], label: 'Main brands', max: 300 },
  { part: 'offer', key: 'deliver', for: ['supplier'], label: 'Do you deliver?', type: 'choice', options: YESNO, need: true },
  { part: 'offer', key: 'area', for: ['supplier'], when: delivers, label: 'Where do you deliver?', max: 300, need: true },
  { part: 'offer', key: 'role', for: ['seller'], label: 'You are the', type: 'choice', options: { maker: 'Maker', brand: 'Brand owner', importer: 'Importer', wholesaler: 'Wholesaler', reseller: 'Reseller' }, need: true },
  { part: 'offer', key: 'made', for: ['seller'], label: 'Where are your products made?', max: 200, need: true, example: 'The town and country of the workshop' },
  { part: 'offer', key: 'count', for: ['seller'], label: 'About how many different products?', type: 'number', max: 1000000 },
  { part: 'offer', key: 'prices', for: ['seller'], label: 'Wholesale prices', max: 200, example: '$8 to $25 a piece' },
  { part: 'offer', key: 'ships', for: ['seller'], label: 'Who sends orders to customers?', type: 'choice', options: { vendor: 'We can send them', us: 'You keep our stock', either: 'Either way' }, need: true },
  { part: 'offer', key: 'catalog', for: ['seller'], label: 'Link to your catalog or shop', type: 'url', max: 300 },
  { part: 'offer', key: 'samples', for: ['seller'], label: 'Can you send samples?', type: 'choice', options: YESNO },
  { part: 'offer', key: 'leadTime', for: GOODS, label: 'Usual delivery time', max: 120, need: true, example: '3 to 5 business days' },
  { part: 'offer', key: 'minimum', for: GOODS, label: 'Smallest order', max: 120, example: '$200, or 12 pieces' },
  { part: 'offer', key: 'terms', for: ['supplier'], label: 'Payment terms', max: 120, example: 'Net 30' },

  { part: 'cover', key: 'registration', for: WORK, label: 'Pennsylvania home improvement contractor number', max: 60, example: 'PA123456', hint: 'Pennsylvania requires it for $5,000 or more of home improvement work a year.' },
  { part: 'cover', key: 'licenses', for: WORK, label: 'Other licenses, and who gave them', max: 300, example: 'Master plumber, City of Philadelphia, no. 1234' },
  { part: 'cover', key: 'comp', for: [...WORK, 'supplier'], label: "Do you have workers' compensation insurance?", type: 'choice', options: { yes: 'Yes', no: 'No', none: 'I have no employees' }, need: true },
  { part: 'cover', key: 'compBy', for: [...WORK, 'supplier'], when: is('comp', 'yes'), label: "Workers' compensation company and policy number", max: 200, need: true },
  { part: 'cover', key: 'compUntil', for: [...WORK, 'supplier'], when: is('comp', 'yes'), label: "Workers' compensation valid until", type: 'date', need: true },
  { part: 'cover', key: 'liab', label: 'Do you have general liability insurance?', type: 'choice', options: YESNO, need: true },
  { part: 'cover', key: 'liabBy', when: is('liab', 'yes'), label: 'Liability insurance company and policy number', max: 200, need: true },
  { part: 'cover', key: 'liabAmount', when: is('liab', 'yes'), label: 'Liability cover for each accident', max: 80, need: true, example: '$1,000,000' },
  { part: 'cover', key: 'liabUntil', when: is('liab', 'yes'), label: 'Liability insurance valid until', type: 'date', need: true },
  { part: 'cover', key: 'insureUs', for: WORK, when: is('liab', 'yes'), label: 'Can you add us to your policy as an additional insured?', type: 'choice', options: YESNO, need: true },
  { part: 'cover', key: 'product', for: GOODS, label: 'Do you have product liability insurance?', type: 'choice', options: YESNO, need: true },
  { part: 'cover', key: 'productUntil', for: GOODS, when: is('product', 'yes'), label: 'Product liability valid until', type: 'date', need: true },
  { part: 'cover', key: 'auto', for: WORK, label: 'Are your work vehicles insured for business use?', type: 'choice', options: { yes: 'Yes', no: 'No', none: 'No vehicles' }, need: true },
  { part: 'cover', key: 'auto', for: ['supplier'], when: delivers, label: 'Are your delivery vehicles insured for business use?', type: 'choice', options: { yes: 'Yes', no: 'No', none: 'A carrier delivers' }, need: true },
  { part: 'cover', key: 'bonded', for: WORK, label: 'Are you bonded?', type: 'choice', options: YESNO },

  { part: 'safety', key: 'warranty', for: WORK, label: 'How long do you guarantee your work?', max: 200, need: true, example: '2 years on workmanship' },
  { part: 'safety', key: 'warranty', for: GOODS, label: 'Warranty on your products', max: 200, example: '1 year against defects' },
  { part: 'safety', key: 'returns', for: GOODS, label: 'What happens with damaged or wrong goods?', type: 'long', rows: 2, max: 500, need: true },
  { part: 'safety', key: 'background', for: WORK, label: 'Do you run background checks on people who enter homes?', type: 'choice', options: YESNO, need: true },
  { part: 'safety', key: 'leadSafe', for: WORK, label: 'Are you EPA lead-safe certified for homes built before 1978?', type: 'choice', options: YESNO },
  { part: 'safety', key: 'rights', for: ['seller'], label: 'Do you own these brands, or have permission to sell them?', type: 'choice', options: YESNO, need: true },
  { part: 'safety', key: 'cpc', for: ['seller'], when: babies, label: "Do your children's products have a Children's Product Certificate?", type: 'choice', options: { yes: 'Yes, all', some: 'Some', no: 'No' }, need: true },
  { part: 'safety', key: 'claims', for: WORK, label: 'Any insurance claims, lawsuits or serious accidents in the last 3 years?', type: 'choice', options: YESNO, need: true },
  { part: 'safety', key: 'claims', for: GOODS, label: 'Any product recalls, claims or lawsuits in the last 3 years?', type: 'choice', options: YESNO, need: true },
  { part: 'safety', key: 'claimsText', when: is('claims', 'yes'), label: 'What happened?', type: 'long', rows: 3, max: 1500, need: true },
  { part: 'safety', key: 'references', for: WORK, label: 'Two past customers we can call', type: 'long', rows: 2, max: 500, need: true, example: 'Name and phone number' },
  { part: 'safety', key: 'references', for: GOODS, label: 'Businesses you sell to now', type: 'long', rows: 2, max: 500 },
  { part: 'safety', key: 'about', label: 'Anything else we should know?', type: 'long', rows: 3, max: 1500 },
];
/** Papers a vendor can add. */
export const DOCS = {
  comp: { label: "Workers' compensation certificate", when: is('comp', 'yes') },
  liab: { label: 'Liability insurance certificate', when: is('liab', 'yes') },
  license: { label: 'License or contractor registration', for: WORK },
  product: { label: 'Product liability certificate', when: is('product', 'yes') },
  cpc: { label: "Children's Product Certificates or test reports", for: ['seller'], when: babies },
  catalog: { label: 'Catalog or price list', for: GOODS },
  other: { label: 'Another document' },
};
export const AGREE = 'Everything here is true. I will tell Maayin when my insurance or license changes or ends.';

const fits = (x, v) => (!x.for || x.for.includes(v.kinds?.[0])) && (!x.when || x.when(v));
export const kindOf = (v) => v.kinds?.[0] ?? '';
/** The questions for one kind of vendor. Some of them show only after an answer: see "shown". */
export const fieldsFor = (kind) => FIELDS.filter((f) => !f.for || f.for.includes(kind));
export const shown = fits;
export const docsFor = (v) => Object.entries(DOCS).filter(([, d]) => fits(d, v));

const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v));
const link = (v) => (/^https?:\/\/[^\s"<>]+$/i.test(v) ? v : /^[\w-]+(\.[\w-]+)+(\/[^\s"<>]*)?$/.test(v) ? `https://${v}` : '');

/** Keeps only the answers that belong to this kind of vendor. Gives the first thing that is missing. */
export function clean(v, lists, before) {
  const kind = Object.hasOwn(KINDS, v?.kinds?.[0] ?? '') ? v.kinds[0] : '';
  const p = Object.fromEntries(FIELDS.map((f) => [f.key, f.type === 'list' || f.type === 'many' ? [] : '']));
  p.kinds = kind ? [kind] : [];
  if (!kind) return { p, problem: 'Choose how you want to work with us.', key: 'kinds' };
  let problem = '';
  let key = '';
  const miss = (f, words) => {
    if (!problem) [problem, key] = [words ?? `${/\?$/.test(f.label) ? 'Answer' : 'Fill in'}: ${f.label}`, f.key];
  };
  for (const f of fieldsFor(kind)) {
    if (!fits(f, { ...p })) continue;
    const a = v[f.key];
    let got = '';
    if (f.type === 'list' || f.type === 'many') {
      // Something that was renamed later stays with the vendor until they change it.
      const from = f.type === 'many' ? Object.keys(f.options) : [...new Set([...(lists[listFor(kind)] ?? []), ...(before?.trades ?? [])])];
      got = from.filter((x) => Array.isArray(a) && a.includes(x));
    } else if (f.type === 'choice') got = Object.hasOwn(f.options, a ?? '') ? a : '';
    else if (f.type === 'number') got = a !== '' && a !== null && a !== undefined && Number.isInteger(Number(a)) && Number(a) >= 0 && Number(a) <= f.max ? Number(a) : '';
    else if (f.type === 'date') got = isDate(a) ? a : '';
    else if (f.type === 'url') got = link(text(a, f.max));
    else got = text(a, f.max);
    p[f.key] = got;
    if (f.type === 'tel' && got.replace(/\D/g, '').length < 10) miss(f, 'Add a phone number with area code.');
    if (f.need && (got === '' || (Array.isArray(got) && !got.length))) miss(f);
  }
  return { p, problem, key };
}

/** The first version of this form asked one insurance question, about liability, and kept one certificate. */
export const upgrade = (v) => ({ ...v, liab: v.liab ?? (v.insured === 'yes' ? 'yes' : v.insured === 'no' ? 'no' : ''), liabUntil: v.liabUntil ?? v.insuredUntil ?? '', docs: v.docs ?? (v.certificate ? [{ type: 'other', ...v.certificate }] : []) });

/** What the owner should look at before relying on this vendor. Each is [serious, words]. */
export function risks(v, today) {
  const found = [];
  const kind = kindOf(v);
  const work = WORK.includes(kind);
  const has = (type) => v.docs?.some((d) => d.type === type);
  const soon = new Date(Date.parse(today) + 30 * 864e5).toISOString().slice(0, 10);
  const cover = (name, answer, until, type) => {
    if (answer === '' || answer === undefined) return found.push([true, `${name}: no answer yet`]);
    if (answer === 'no') return found.push([true, `No ${name.toLowerCase()}`]);
    if (answer !== 'yes') return;
    if (until && until < today) found.push([true, `${name} has run out`]);
    else if (until && until <= soon) found.push([false, `${name} runs out within 30 days`]);
    else if (!until) found.push([false, `${name}: no end date`]);
    if (!has(type)) found.push([false, `${name}: no certificate added`]);
  };
  if (work || kind === 'supplier') {
    cover("Workers' compensation", v.comp, v.compUntil, 'comp');
    if (v.comp === 'none') found.push(v.crew > 0 ? [true, `Says there are no employees, but ${v.crew} work for them`] : [false, "Has no employees, so no workers' compensation. Ask for proof that they do not need it"]);
  }
  cover('Liability insurance', v.liab, v.liabUntil, 'liab');
  if (isGoods(kind)) cover('Product liability insurance', v.product, v.productUntil, 'product');
  if (work && !v.registration) found.push([true, 'No Pennsylvania contractor number']);
  if (v.auto === 'no') found.push([false, 'Vehicles are not insured for business use']);
  if (v.insureUs === 'no') found.push([false, 'Cannot add you as an additional insured']);
  if (v.subsChecked === 'no') found.push([true, 'Does not check whether their subcontractors are insured']);
  if (v.background === 'no') found.push([false, 'No background checks on workers']);
  if (v.rights === 'no') found.push([true, 'No permission to sell these brands']);
  if (v.cpc === 'no' || v.cpc === 'some') found.push([true, `${v.cpc === 'no' ? 'No' : 'Only some'} Children's Product Certificates`]);
  else if (v.cpc === 'yes' && !has('cpc')) found.push([false, "Children's Product Certificates: not added yet"]);
  if (v.claims === 'yes') found.push([false, 'Had claims, lawsuits or recalls. Read what happened']);
  return found;
}
/** An answer in words, for reading. */
export const say = (f, a) => (Array.isArray(a) ? a.map((x) => f.options?.[x] ?? x).join(', ') : f.type === 'choice' ? (f.options[a] ?? '') : a === '' || a === undefined || a === null ? '' : String(a));

/* ---------- which vendors get a job ---------- */
/** What this vendor offers of the things a job needs. */
export const offers = (j, v) => (v.trades ?? []).filter((t) => j.trades.includes(t));
/** Vendors who offer something the job needs, without those left out, plus those the owner added. Or only the ones picked. */
export const goesTo = (j, v) => v.status === 'approved' && (j.audience === 'all' || (j.audience === 'picked' ? j.picked.includes(v.id) : (j.extra ?? []).includes(v.id) || (offers(j, v).length > 0 && !(j.skip ?? []).includes(v.id))));
