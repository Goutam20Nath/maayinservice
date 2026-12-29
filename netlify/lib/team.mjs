// The people who may use the admin page, their passwords and what each of them may do.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { all, open, revise } from './blobs.mjs';

export const AREAS = ['improvement', 'interior', 'baby', 'bazaar', 'pets'];
export const TASKS = ['orders', 'products', 'tickets', 'invoices'];
const COOKIE = '__Host-maayin';
const DAY = 864e5;
const STAY = 7 * DAY;
const LINK = 7 * DAY;
const TRIES = 6;
const WAIT = 15 * 60 * 1000;

const store = () => open('team');
const hash = (v) => createHash('sha256').update(v).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
export const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
export const cleanEmail = (v) => {
  const email = text(v, 254).toLowerCase();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : '';
};
const idOf = (email) => hash(email).slice(0, 24);
export const ID = /^[0-9a-f]{24}$/;

/* ---------- passwords ---------- */
const stretch = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 };
const make = async (password) => {
  const salt = randomBytes(16);
  return { salt: salt.toString('base64'), hash: (await stretch(password.normalize('NFKC'), salt, 32, COST)).toString('base64') };
};
const NOBODY = { salt: 'AAAAAAAAAAAAAAAAAAAAAA==', hash: '' };
async function matches(password, saved) {
  const got = await stretch(password.normalize('NFKC'), Buffer.from((saved ?? NOBODY).salt, 'base64'), 32, COST);
  const want = Buffer.from((saved ?? NOBODY).hash, 'base64');
  return want.length === got.length && timingSafeEqual(want, got);
}
export const weak = (password, email = '') => {
  if (typeof password !== 'string' || password.length < 10) return 'Use at least 10 characters for the password.';
  if (password.length > 200) return 'Use a shorter password.';
  if (new Set(password.toLowerCase()).size < 5 || /^(password|maayin|qwerty|12345)/i.test(password) || (email && password.toLowerCase().includes(email.split('@')[0]) && password.length < 16)) return 'That password is easy to guess. Choose another one, for example four random words.';
  return '';
};

/* ---------- people ---------- */
export const get = (id) => (ID.test(id ?? '') ? store().get(`user/${id}`, { type: 'json' }) : null);
export const everyone = () => all(store(), 'user/');
export const access = (v) => {
  const owner = v?.owner === true;
  const pick = (list, from) => (owner ? [] : from.filter((x) => Array.isArray(list) && list.includes(x)));
  return { owner, areas: pick(v?.areas, AREAS), tasks: pick(v?.tasks, TASKS) };
};
export const shown = (u) => ({ id: u.id, name: u.name, email: u.email, owner: u.owner, areas: u.areas, tasks: u.tasks, ready: !!u.password, lastSeen: u.lastSeen });
/** Shop tasks belong to shops and tickets to services, whatever was ticked. */
export const can = (u, task, area) => u.owner || (u.tasks.includes(task) && u.areas.includes(area));

export async function add({ name, email, ...rest }) {
  const user = { id: idOf(email), email, name, ...access(rest), password: null, epoch: Date.now(), fails: 0, until: 0, lastSeen: '', createdAt: new Date().toISOString() };
  return (await store().setJSON(`user/${user.id}`, user, { onlyIfNew: true })).modified ? user : null;
}
/** change returns false to leave the person as they are. Gives null when they no longer exist. */
export async function change(id, make) {
  let found = false;
  const user = await revise(store(), `user/${id}`, null, (u) => {
    found = !!u;
    return u ? make(u) : false;
  });
  return found ? user : null;
}
export const drop = (id) => store().delete(`user/${id}`);

/* ---------- one-time links to choose a password ---------- */
export async function newLink(user) {
  const link = secret();
  // Only the newest link works.
  await change(user.id, (u) => void (u.link = { hash: hash(link), until: Date.now() + LINK }));
  await store().set(`link/${hash(link)}`, user.id);
  return link;
}
export async function byLink(link) {
  if (!/^[\w-]{43}$/.test(link ?? '')) return null;
  const user = await get(await store().get(`link/${hash(link)}`));
  return user?.link?.hash === hash(link) && user.link.until > Date.now() ? user : null;
}
export async function setPassword(id, password, link) {
  const saved = await make(password);
  let done = false;
  const user = await change(id, (u) => {
    done = !link || (u.link?.hash === hash(link) && u.link.until > Date.now());
    if (!done) return false;
    // A new password ends every earlier sign-in.
    Object.assign(u, { password: saved, epoch: u.epoch + 1, link: null, fails: 0, until: 0, lastSeen: new Date().toISOString() });
  });
  if (link) await store().delete(`link/${hash(link)}`);
  return done ? user : null;
}

/* ---------- signing in ---------- */
export async function check(email, password) {
  const user = email && (await get(idOf(email)));
  const open = user && user.password && !(user.until > Date.now());
  // The same work is done for an unknown address, so the time taken gives nothing away.
  const right = await matches(typeof password === 'string' ? password.slice(0, 200) : '', open ? user.password : null);
  if (!open) return null;
  const now = await change(user.id, (u) => {
    if (u.until > Date.now()) return false;
    u.fails = right ? 0 : u.fails + 1;
    if (u.fails >= TRIES) Object.assign(u, { fails: 0, until: Date.now() + WAIT });
    if (right) u.lastSeen = new Date().toISOString();
  });
  return right && now && !(now.until > Date.now()) ? now : null;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
export async function begin(user) {
  const key = secret();
  await store().setJSON(`session/${hash(key)}`, { user: user.id, epoch: user.epoch, until: Date.now() + STAY });
  return cookie(key, STAY / 1000);
}
const keyOf = (request) => new RegExp(`(?:^|; )${COOKIE}=([\\w-]{43})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1];
export async function end(request) {
  const key = keyOf(request);
  if (key) await store().delete(`session/${hash(key)}`);
  return cookie('', 0);
}
/** A request that changes something must come from our own page. */
export const fromUs = (request) => {
  try {
    return new URL(request.headers.get('origin')).host === new URL(request.url).host;
  } catch {
    return false;
  }
};
/** The person who is signed in, or null. Looked up every time, so removing someone works at once. */
export async function who(request) {
  const key = keyOf(request);
  if (!key || (request.method !== 'GET' && !fromUs(request))) return null;
  const session = await store().get(`session/${hash(key)}`, { type: 'json' });
  if (!session) return null;
  const user = session.until > Date.now() && (await get(session.user));
  if (!user || user.epoch !== session.epoch) {
    await store().delete(`session/${hash(key)}`);
    return null;
  }
  return { ...user, can: (task, area) => can(user, task, area), any: (task) => AREAS.some((a) => can(user, task, a)) };
}

/* ---------- the first owner ---------- */
const setupCode = () => (process.env.ADMIN_SETUP_CODE ?? '').trim();
export const codeReady = () => setupCode().length >= 12;
export const rightCode = (v) => codeReady() && typeof v === 'string' && timingSafeEqual(Buffer.from(hash(v.trim())), Buffer.from(hash(setupCode())));
/** Makes the owner, or gives an owner who is locked out a new password. */
export async function setup({ name, email, password }) {
  await add({ name, email, owner: true });
  await change(idOf(email), (u) => void Object.assign(u, { owner: true, areas: [], tasks: [], name: name || u.name }));
  return setPassword(idOf(email), password);
}
export const reply = (status, body, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const signedOut = () => reply(401, { message: 'You are signed out. Sign in again.' });
export const notAllowed = () => reply(403, { message: 'You do not have access to this. Ask the owner to change it under Team.' });
