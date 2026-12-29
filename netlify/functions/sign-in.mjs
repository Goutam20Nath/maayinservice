// Signing in to the admin page, choosing a password and signing out.
import * as team from '../lib/team.mjs';
import { mailLink, mailReady } from '../lib/mail.mjs';
import { mayMail } from '../lib/limit.mjs';

const { reply, text } = team;
export default async (request) => {
  if (request.method === 'GET') {
    const user = await team.who(request);
    if (user) return reply(200, { user: team.shown(user), email: mailReady() });
    return reply(200, { user: null, email: mailReady(), code: team.codeReady(), fresh: !(await team.everyone()).some((u) => u.owner && u.password) });
  }
  if (request.method !== 'POST' || !team.fromUs(request)) return reply(405, { message: 'Open the admin page to sign in.' });
  const body = (await request.json().catch(() => null)) ?? {};
  const inside = async (user) => reply(200, { user: team.shown(user) }, { 'Set-Cookie': await team.begin(user) });

  switch (body.action) {
    case 'in': {
      const user = await team.check(team.cleanEmail(body.email), body.password);
      return user ? inside(user) : reply(403, { message: 'The email or password is not right. After several wrong tries, wait 15 minutes.' });
    }
    case 'out':
      return reply(200, {}, { 'Set-Cookie': await team.end(request) });
    case 'look': {
      const user = await team.byLink(body.link);
      return user ? reply(200, { name: user.name, email: user.email }) : reply(404, { message: 'This link has been used or is too old. Ask the owner for a new one.' });
    }
    case 'accept': {
      const user = await team.byLink(body.link);
      if (!user) return reply(404, { message: 'This link has been used or is too old. Ask the owner for a new one.' });
      const weak = team.weak(body.password, user.email);
      if (weak) return reply(400, { message: weak });
      const ready = await team.setPassword(user.id, body.password, body.link);
      return ready ? inside(ready) : reply(404, { message: 'This link has been used or is too old. Ask the owner for a new one.' });
    }
    case 'forgot': {
      // The answer is always the same, so nobody can find out who has an account.
      const email = team.cleanEmail(body.email);
      const user = email && (await team.everyone()).find((u) => u.email === email);
      if (user && mailReady() && (await mayMail(email))) await mailLink(user, await team.newLink(user), true);
      return reply(200, {});
    }
    case 'password': {
      const user = await team.who(request);
      if (!user) return team.signedOut();
      if (!(await team.check(user.email, body.old))) return reply(403, { message: 'Your current password is not right.' });
      const weak = team.weak(body.password, user.email);
      if (weak) return reply(400, { message: weak });
      return inside(await team.setPassword(user.id, body.password));
    }
    case 'setup': {
      if (!team.rightCode(body.code)) return reply(403, { message: 'The setup code is not right. It is the value of ADMIN_SETUP_CODE in Netlify.' });
      const email = team.cleanEmail(body.email);
      if (!email) return reply(400, { message: 'Enter your email address.' });
      const weak = team.weak(body.password, email);
      if (weak) return reply(400, { message: weak });
      return inside(await team.setup({ name: text(body.name, 80) || 'Owner', email, password: body.password }));
    }
    default:
      return reply(400, { message: 'Not supported.' });
  }
};
export const config = { path: '/api/sign-in', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
