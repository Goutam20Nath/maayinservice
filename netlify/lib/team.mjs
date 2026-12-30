// The people who may use the admin page and what each of them may do.
import { timingSafeEqual } from 'node:crypto';
import { accounts, hash, idOf, reply } from './accounts.mjs';

export { ID, cleanEmail, fromUs, reply, signedOut, text, weak } from './accounts.mjs';
export const AREAS = ['improvement', 'interior', 'baby', 'bazaar', 'pets'];
export const TASKS = ['orders', 'products', 'tickets', 'invoices'];

const people = accounts('team', '__Host-maayin');
export const { get, everyone, change, drop, newLink, byLink, setPassword, check, begin, end } = people;
export const access = (v) => {
  const owner = v?.owner === true;
  const pick = (list, from) => (owner ? [] : from.filter((x) => Array.isArray(list) && list.includes(x)));
  return { owner, areas: pick(v?.areas, AREAS), tasks: pick(v?.tasks, TASKS) };
};
export const shown = (u) => ({ id: u.id, name: u.name, email: u.email, owner: u.owner, areas: u.areas, tasks: u.tasks, ready: !!u.password, lastSeen: u.lastSeen });
/** Shop tasks belong to shops and tickets to services, whatever was ticked. */
export const can = (u, task, area) => u.owner || (u.tasks.includes(task) && u.areas.includes(area));

export const add = ({ name, email, ...rest }) => people.insert(email, { name, ...access(rest) });

/** The person who is signed in, or null. */
export async function who(request) {
  const user = await people.who(request);
  return user && { ...user, can: (task, area) => can(user, task, area), any: (task) => AREAS.some((a) => can(user, task, a)) };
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
export const notAllowed = () => reply(403, { message: 'You do not have access to this. Ask the owner to change it under Team.' });
