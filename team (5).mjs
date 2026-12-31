// The owner decides who may use the admin page and for what.
import * as team from '../lib/team.mjs';
import { mailLink, mailReady } from '../lib/mail.mjs';

const { reply, text } = team;
const empty = (a) => !a.owner && (!a.areas.length || !a.tasks.length);
export default async (request) => {
  const me = await team.who(request);
  if (!me) return team.signedOut();
  if (!me.owner) return team.notAllowed();
  const id = new URL(request.url).searchParams.get('id') ?? '';

  if (request.method === 'GET') return reply(200, { people: (await team.everyone()).map(team.shown), email: mailReady() });
  if (request.method === 'POST' && !id) {
    const body = (await request.json().catch(() => null)) ?? {};
    const email = team.cleanEmail(body.email);
    const name = text(body.name, 80);
    if (!name) return reply(400, { message: 'Add their name.' });
    if (!email) return reply(400, { message: 'Add their full email address.' });
    if (empty(team.access(body))) return reply(400, { message: 'Choose at least one business and one task.' });
    const user = await team.add({ name, email, owner: body.owner, areas: body.areas, tasks: body.tasks });
    if (!user) return reply(409, { message: 'Someone with this email address is already on the team.' });
    const link = await team.newLink(user);
    return reply(200, { person: team.shown(user), link, mail: await mailLink(user, link) });
  }

  const them = await team.get(id);
  if (!them) return reply(404, { message: 'This person is no longer on the team.' });
  if (request.method === 'POST') {
    const link = await team.newLink(them);
    return reply(200, { person: team.shown(them), link, mail: await mailLink(them, link) });
  }
  // You can never remove your own access, so there is always at least one owner.
  if (request.method === 'PUT') {
    const body = (await request.json().catch(() => null)) ?? {};
    const next = team.access(body);
    if (them.id === me.id && !next.owner) return reply(400, { message: 'You cannot take away your own full access. Another owner can do it.' });
    if (empty(next)) return reply(400, { message: 'Choose at least one business and one task.' });
    const user = await team.change(id, (u) => void Object.assign(u, next, { name: text(body.name, 80) || u.name }));
    return user ? reply(200, { person: team.shown(user) }) : reply(404, { message: 'This person is no longer on the team.' });
  }
  if (request.method === 'DELETE') {
    if (them.id === me.id) return reply(400, { message: 'You cannot remove yourself. Another owner can do it.' });
    await team.drop(id);
    return reply(200, {});
  }
  return reply(405, { message: 'Not supported.' });
};
export const config = { path: '/api/team' };
