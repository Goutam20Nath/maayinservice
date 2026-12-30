// Vendors, the jobs they can quote for, and their quotes. A quote leaves here only for its own vendor or for an owner.
import page from '../../content/vendors.json' with { type: 'json' };
import { accounts, text } from './accounts.mjs';
import { all, open, revise } from './blobs.mjs';

export const { get, everyone, insert, change, drop, newLink, byLink, setPassword, check, begin, end, who: account } = accounts('vendors', '__Host-vendor');
export const taking = () => page.accept !== false;
export const TRADES = (page.trades ?? []).filter(Boolean);
export const KINDS = ['general', 'contractor', 'subcontractor', 'supplier'];
export const JOB = /^J-\d{4}-\d{3,6}$/;
export const FILE = /^[0-9a-f]{32}$/;
const bids = () => open('bids');
export const files = () => open('vendor-files');

/** Only approved vendors get in. Checked on every request, so blocking someone works at once. */
export async function who(request) {
  const vendor = await account(request);
  return vendor?.status === 'approved' ? vendor : null;
}
const list = (v, from) => from.filter((x) => Array.isArray(v) && v.includes(x));
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) ? v : '');
const amount = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(1e8, Math.round(Number(v) * 100) / 100) : 0);
const whole = (v, most) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? Math.min(most, Number(v)) : 0);
/** Quotes close at the end of the day in Pennsylvania. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

/* ---------- what a vendor tells about themselves ---------- */
export function profile(v, before) {
  const website = text(v?.website, 200);
  const p = {
    company: text(v?.company, 120),
    name: text(v?.name, 80),
    phone: text(v?.phone, 40),
    kinds: list(v?.kinds, KINDS),
    // A trade that was renamed later stays on the vendor until they change it.
    trades: list(v?.trades, [...new Set([...TRADES, ...(before?.trades ?? [])])]),
    area: text(v?.area, 300),
    years: whole(v?.years, 100),
    registration: text(v?.registration, 60),
    insured: v?.insured === 'yes' ? 'yes' : 'no',
    insuredUntil: v?.insured === 'yes' ? date(v?.insuredUntil) : '',
    website: /^https?:\/\/[^\s"<>]+$/i.test(website) ? website : /^[\w-]+(\.[\w-]+)+(\/[^\s"<>]*)?$/.test(website) ? `https://${website}` : '',
    about: text(v?.about, 1500),
  };
  const problem = !p.company ? 'Add your company name.' : !p.name ? 'Add the name of the person we can contact.' : p.phone.replace(/\D/g, '').length < 10 ? 'Add a phone number with area code.' : !p.kinds.length ? 'Choose what kind of vendor you are.' : !p.trades.length ? 'Choose at least one trade.' : '';
  return { p, problem };
}
/** What vendors see of their own account. Our notes about them stay with us. */
export const own = (v) => Object.fromEntries(['id', 'email', 'company', 'name', 'phone', 'kinds', 'trades', 'area', 'years', 'registration', 'insured', 'insuredUntil', 'website', 'about', 'certificate'].map((k) => [k, v[k]]));
export const forOwner = (v) => ({ ...own(v), status: v.status, notes: v.notes ?? '', ready: !!v.password, lastSeen: v.lastSeen, createdAt: v.createdAt });

/* ---------- jobs ---------- */
export const jobs = () => all(bids(), 'job/');
export const job = (id) => (JOB.test(id ?? '') ? bids().get(`job/${id}`, { type: 'json' }) : null);
export const isOpen = (j) => j.status === 'open' && !j.closed && today() <= j.deadline;

export function cleanJob(v) {
  const j = {
    title: text(v?.title, 140),
    trades: list(v?.trades, TRADES),
    audience: ['trade', 'all', 'picked'].includes(v?.audience) ? v.audience : 'trade',
    picked: Array.isArray(v?.picked) ? v.picked.filter((x) => /^[0-9a-f]{24}$/.test(x)).slice(0, 200) : [],
    property: text(v?.property, 80),
    where: ['inside', 'outside', 'both'].includes(v?.where) ? v.where : '',
    rooms: text(v?.rooms, 80),
    size: text(v?.size, 80),
    floors: text(v?.floors, 80),
    area: text(v?.area, 120),
    description: text(v?.description, 5000),
    details: (Array.isArray(v?.details) ? v.details : []).slice(0, 40).map((d) => ({ label: text(d?.label, 80), value: text(d?.value, 500) })).filter((d) => d.label && d.value),
    materials: ['vendor', 'us', 'either'].includes(v?.materials) ? v.materials : 'either',
    start: date(v?.start),
    finish: date(v?.finish),
    deadline: date(v?.deadline),
    visit: text(v?.visit, 500),
    photos: (Array.isArray(v?.photos) ? v.photos : []).filter((x) => FILE.test(x)).slice(0, 12),
    // For the chosen vendor only.
    address: text(v?.address, 400),
    handover: text(v?.handover, 1500),
    // For owners only.
    notes: text(v?.notes, 3000),
    ticket: /^T-\d{4}-\d{3,6}$/.test(v?.ticket ?? '') ? v.ticket : '',
  };
  return j;
}
/** Everything vendors can see. A change here after the job went out is marked on older quotes. */
export const PUBLIC = ['title', 'trades', 'property', 'where', 'rooms', 'size', 'floors', 'area', 'description', 'details', 'materials', 'start', 'finish', 'deadline', 'visit', 'photos'];
export const unready = (j) => (!j.title ? 'Give the job a title.' : !j.trades.length ? 'Choose at least one trade.' : !j.description ? 'Describe the work.' : !j.deadline ? 'Choose the last day for quotes.' : j.deadline < today() ? 'The last day for quotes is in the past.' : j.audience === 'picked' && !j.picked.length ? 'Choose the vendors who get this job.' : '');

export async function addJob(v) {
  const store = bids();
  const start = `J-${today().slice(0, 4)}-`;
  let n = Math.max(0, ...(await store.list({ prefix: `job/${start}` })).blobs.map((b) => Number(b.key.slice(4 + start.length)) || 0));
  const now = new Date().toISOString();
  for (let tries = 0; tries < 25; tries++) {
    const j = { ...v, id: `${start}${String(++n).padStart(3, '0')}`, rev: 1, status: 'draft', closed: false, chosen: '', answer: '', won: null, openedAt: '', changedAt: '', createdAt: now, updatedAt: now };
    if ((await store.setJSON(`job/${j.id}`, j, { onlyIfNew: true })).modified) return j;
  }
  throw new Error('No free job number');
}
/** make returns a message when the change is not possible. */
export async function changeJob(id, make) {
  let problem = '';
  let found = false;
  const j = await revise(bids(), `job/${id}`, null, (x) => {
    found = !!x;
    problem = x ? make(x) || '' : 'This job no longer exists.';
    if (problem) return false;
    x.rev++;
    x.updatedAt = new Date().toISOString();
  });
  return { job: found ? j : null, problem };
}
export const dropJob = (id) => bids().delete(`job/${id}`);

/** Whether a job is meant for this vendor. */
export const meantFor = (j, v) => v.status === 'approved' && (j.audience === 'all' || (j.audience === 'picked' ? j.picked.includes(v.id) : v.trades.some((t) => j.trades.includes(t))));
export const canSee = (j, v, quote) => j.status !== 'draft' && (!!quote || j.chosen === v.id || (isOpen(j) && meantFor(j, v)));

/** A job as one vendor sees it. Nothing here gives away other vendors, other quotes or how many there are. */
export function forVendor(j, v, quote) {
  const mine = j.chosen === v.id;
  const state = j.status === 'cancelled' ? 'cancelled' : mine ? (j.status === 'done' ? 'done' : j.answer === 'accepted' ? 'accepted' : 'chosen') : (j.status === 'chosen' && j.answer === 'accepted') || j.status === 'done' ? 'lost' : isOpen(j) ? 'open' : 'closed';
  return {
    ...Object.fromEntries(PUBLIC.map((k) => [k, j[k]])),
    id: j.id,
    state,
    openedAt: j.openedAt,
    ...(mine && j.status !== 'cancelled' ? { address: j.address, handover: j.handover } : {}),
    quote: quote ? forQuoter(quote) : null,
    changed: !!quote && !!j.changedAt && quote.updatedAt < j.changedAt && state === 'open',
  };
}

/* ---------- quotes ---------- */
export const quotes = (jobId = '') => all(bids(), jobId ? `quote/${jobId}/` : 'quote/');
export const quote = (jobId, vendorId) => bids().get(`quote/${jobId}/${vendorId}`, { type: 'json' });
const forQuoter = ({ history, seen, ourNote, vendor, ...rest }) => rest;
export function cleanQuote(v) {
  const includes = ['all', 'some', 'none'].includes(v?.includes) ? v.includes : '';
  const q = {
    labor: amount(v?.labor),
    includes,
    materials: includes === 'none' ? 0 : amount(v?.materials),
    days: whole(v?.days, 2000),
    start: date(v?.start),
    crew: whole(v?.crew, 500),
    included: text(v?.included, 2000),
    excluded: text(v?.excluded, 2000),
    warranty: text(v?.warranty, 300),
    validUntil: date(v?.validUntil),
    note: text(v?.note, 2000),
    file: FILE.test(v?.file ?? '') ? v.file : '',
  };
  q.total = Math.round((q.labor + q.materials) * 100) / 100;
  return { q, problem: !(q.total > 0) ? 'Enter your price.' : !includes ? 'Tell us whether materials are included.' : !q.days ? 'Enter how many days the work takes.' : !q.start ? 'Choose the first day you can start.' : '' };
}
export async function saveQuote(j, v, q) {
  const now = new Date().toISOString();
  let again = false;
  const saved = await revise(bids(), `quote/${j.id}/${v.id}`, { job: j.id, vendor: v.id, at: now, history: [], ourNote: '' }, (d) => {
    again = !!d.updatedAt && !d.withdrawn;
    if (again) d.history = [...d.history, { at: d.updatedAt, total: d.total, days: d.days }].slice(-20);
    Object.assign(d, q, { company: v.company, updatedAt: now, seen: false, withdrawn: false });
  });
  return { saved, again };
}
export const changeQuote = (jobId, vendorId, make) => revise(bids(), `quote/${jobId}/${vendorId}`, null, (d) => (d ? make(d) : false));
export const dropQuotes = async (jobId) => {
  for (const b of (await bids().list({ prefix: `quote/${jobId}/` })).blobs) await bids().delete(b.key);
};
