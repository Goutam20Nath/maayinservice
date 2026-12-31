// Accounts with an email address and a password. The team and the vendors each have their own, fully apart.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { all, open, revise } from './blobs.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const DAY = 864e5;
const LINK = 7 * DAY;
const TRIES = 6;
const WAIT = 15 * 60 * 1000;

export const hash = (v) => createHash('sha256').update(v).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
export const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
export const cleanEmail = (v) => {
  const email = text(v, 254).toLowerCase();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : '';
};
export const idOf = (email) => hash(email).slice(0, 24);
export const ID = /^[0-9a-f]{24}$/;

/* ---------- passwords ---------- */
const stretch = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 };
export const lock = async (password) => {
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
  if (typeof password !== 'string' || password.length < 10) return tx('Use at least 10 characters for the password.');
  if (password.length > 200) return tx('Use a shorter password.');
  if (new Set(password.toLowerCase()).size < 5 || /^(password|maayin|qwerty|12345)/i.test(password) || (email && password.toLowerCase().includes(email.split('@')[0]) && password.length < 16)) return tx('That password is easy to guess. Choose another one, for example four random words.');
  return '';
};

/** A request that changes something must come from our own page. */
export const fromUs = (request) => {
  try {
    return new URL(request.headers.get('origin')).host === new URL(request.url).host;
  } catch {
    return false;
  }
};
export const reply = (status, body, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const signedOut = () => reply(401, { message: tx('You are signed out. Sign in again.') });

export function accounts(name, COOKIE, stayDays = 7) {
  const STAY = stayDays * DAY;
  const store = () => open(name);
  const get = (id) => (ID.test(id ?? '') ? store().get(`user/${id}`, { type: 'json' }) : null);
  const everyone = () => all(store(), 'user/');
  /** Gives null when the address is taken. */
  async function insert(email, rest) {
    const user = { id: idOf(email), email, password: null, ...rest, epoch: Date.now(), fails: 0, until: 0, lastSeen: '', createdAt: new Date().toISOString() };
    return (await store().setJSON(`user/${user.id}`, user, { onlyIfNew: true })).modified ? user : null;
  }
  /** change returns false to leave the person as they are. Gives null when they no longer exist. */
  async function change(id, make) {
    let found = false;
    const user = await revise(store(), `user/${id}`, null, (u) => {
      found = !!u;
      return u ? make(u) : false;
    });
    return found ? user : null;
  }
  const drop = (id) => store().delete(`user/${id}`);

  /* ---------- one-time links to choose a password ---------- */
  async function newLink(user) {
    const link = secret();
    // Only the newest link works.
    await change(user.id, (u) => void (u.link = { hash: hash(link), until: Date.now() + LINK }));
    await store().set(`link/${hash(link)}`, user.id);
    return link;
  }
  async function byLink(link) {
    if (!/^[\w-]{43}$/.test(link ?? '')) return null;
    const user = await get(await store().get(`link/${hash(link)}`));
    return user?.link?.hash === hash(link) && user.link.until > Date.now() ? user : null;
  }
  async function setPassword(id, password, link) {
    const saved = await lock(password);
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
  async function check(email, password) {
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
  async function begin(user) {
    const key = secret();
    await store().setJSON(`session/${hash(key)}`, { user: user.id, epoch: user.epoch, until: Date.now() + STAY });
    return cookie(key, STAY / 1000);
  }
  const keyOf = (request) => new RegExp(`(?:^|; )${COOKIE}=([\\w-]{43})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1];
  async function end(request) {
    const key = keyOf(request);
    if (key) await store().delete(`session/${hash(key)}`);
    return cookie('', 0);
  }
  /** The person who is signed in, or null. Looked up every time, so removing someone works at once. */
  async function who(request) {
    const key = keyOf(request);
    if (!key || (request.method !== 'GET' && !fromUs(request))) return null;
    const session = await store().get(`session/${hash(key)}`, { type: 'json' });
    if (!session) return null;
    const user = session.until > Date.now() && (await get(session.user));
    if (!user || user.epoch !== session.epoch) {
      await store().delete(`session/${hash(key)}`);
      return null;
    }
    return user;
  }
  return { get, everyone, insert, change, drop, newLink, byLink, setPassword, check, begin, end, who };
}
