// Vendors: registering, signing in and keeping their own details up to date.
import { cleanEmail, fromUs, reply, signedOut, weak } from '../lib/accounts.mjs';
import * as vendors from '../lib/vendors.mjs';
import { mailReady, mailVendorLink, mailVendorNew, mailVendorReceived } from '../lib/mail.mjs';
import { mayMail } from '../lib/limit.mjs';

const old = () => reply(404, { message: 'This link has been used or is too old. Contact us for a new one.' });
export default async (request) => {
  if (request.method === 'GET') {
    const vendor = await vendors.who(request);
    return reply(200, { vendor: vendor && vendors.own(vendor), trades: vendors.TRADES, email: mailReady() });
  }
  if (request.method !== 'POST' || !fromUs(request)) return reply(405, { message: 'Open our website to do this.' });
  const body = (await request.json().catch(() => null)) ?? {};
  const inside = async (vendor) => reply(200, { vendor: vendors.own(vendor) }, { 'Set-Cookie': await vendors.begin(vendor) });

  switch (body.action) {
    case 'register': {
      if (!vendors.taking()) return reply(403, { message: 'We are not taking new vendors at the moment.' });
      if (body.fax) return reply(200, {}); // a field people do not see, filled in by robots
      const email = cleanEmail(body.email);
      const { p, problem } = vendors.profile(body);
      if (problem) return reply(400, { message: problem });
      if (!email) return reply(400, { message: 'Add your full email address.' });
      const vendor = await vendors.insert(email, { ...p, status: 'pending', notes: '', certificate: null });
      // The answer is the same for an address that is known, so nobody can find out who our vendors are.
      if (vendor) await Promise.all([mailVendorNew(vendor), mayMail(email).then((ok) => ok && mailVendorReceived(vendor))]);
      return reply(200, {});
    }
    case 'in': {
      const vendor = await vendors.check(cleanEmail(body.email), body.password);
      return vendor?.status === 'approved' ? inside(vendor) : reply(403, { message: 'The email or password is not right. After several wrong tries, wait 15 minutes.' });
    }
    case 'out':
      return reply(200, {}, { 'Set-Cookie': await vendors.end(request) });
    case 'look': {
      const vendor = await vendors.byLink(body.link);
      return vendor?.status === 'approved' ? reply(200, { name: vendor.name, email: vendor.email }) : old();
    }
    case 'accept': {
      const vendor = await vendors.byLink(body.link);
      if (vendor?.status !== 'approved') return old();
      const bad = weak(body.password, vendor.email);
      if (bad) return reply(400, { message: bad });
      const ready = await vendors.setPassword(vendor.id, body.password, body.link);
      return ready ? inside(ready) : old();
    }
    case 'forgot': {
      const email = cleanEmail(body.email);
      const vendor = email && (await vendors.everyone()).find((v) => v.email === email && v.status === 'approved');
      if (vendor && mailReady() && (await mayMail(email))) await mailVendorLink(vendor, await vendors.newLink(vendor), true);
      return reply(200, {});
    }
  }
  const vendor = await vendors.who(request);
  if (!vendor) return signedOut();
  if (body.action === 'profile') {
    const { p, problem } = vendors.profile(body, vendor);
    if (problem) return reply(400, { message: problem });
    let certificate = vendor.certificate;
    if (vendors.FILE.test(body.certificate?.id ?? '') && body.certificate.id !== certificate?.id) {
      const file = await vendors.files().getMetadata(body.certificate.id);
      if (file?.metadata.by !== vendor.id) return reply(400, { message: 'The certificate could not be saved. Add it again.' });
      certificate = { id: body.certificate.id, name: file.metadata.name, at: new Date().toISOString() };
    }
    return reply(200, { vendor: vendors.own(await vendors.change(vendor.id, (v) => void Object.assign(v, p, { certificate }))) });
  }
  if (body.action === 'password') {
    if (!(await vendors.check(vendor.email, body.old))) return reply(403, { message: 'Your current password is not right.' });
    const bad = weak(body.password, vendor.email);
    if (bad) return reply(400, { message: bad });
    return inside(await vendors.setPassword(vendor.id, body.password));
  }
  return reply(400, { message: 'Not supported.' });
};
export const config = { path: '/api/vendor', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
