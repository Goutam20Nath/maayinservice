// The jobs one vendor may see, and that vendor's own quotes.
import { reply, signedOut } from '../lib/accounts.mjs';
import { isGoods, kindOf } from '../../vendor-fields.mjs';
import * as vendors from '../lib/vendors.mjs';
import { mailAnswer, mailNotChosen, mailQuote } from '../lib/mail.mjs';
import { words } from '../../words.js';

const tx = words('messages');

const gone = () => reply(404, { message: tx('This job is not available.') });
export default async (request) => {
  const me = await vendors.who(request);
  if (!me) return signedOut();
  if (request.method === 'GET') {
    const found = await Promise.all((await vendors.jobs()).filter((j) => j.status !== 'draft').map(async (j) => [j, await vendors.quote(j.id, me.id)]));
    const mine = found.map(([j, q]) => [j, q && !q.withdrawn ? q : null]).filter(([j, q]) => vendors.canSee(j, me, q));
    return reply(200, { jobs: mine.map(([j, q]) => vendors.forVendor(j, me, q)) });
  }
  if (request.method !== 'POST') return reply(405, { message: tx('Not supported.') });

  const body = (await request.json().catch(() => null)) ?? {};
  const j = await vendors.job(body.job);
  const kept = j && (await vendors.quote(j.id, me.id));
  const mine = kept && !kept.withdrawn ? kept : null;
  if (!j || !vendors.canSee(j, me, mine)) return gone();
  const closed = () => reply(409, { message: tx('This job no longer takes quotes.') });

  if (body.action === 'quote') {
    if (!vendors.isOpen(j) || !(mine || vendors.meantFor(j, me))) return closed();
    const { q, problem } = vendors.cleanQuote(body.quote, isGoods(kindOf(me)));
    if (problem) return reply(400, { message: problem });
    if (q.file && q.file !== mine?.file) {
      const file = await vendors.files().getMetadata(q.file);
      if (file?.metadata.by !== me.id) return reply(400, { message: tx('Your file could not be saved. Add it again.') });
    }
    q.fileName = q.file ? ((await vendors.files().getMetadata(q.file))?.metadata.name ?? tx('File')) : '';
    const { saved, again } = await vendors.saveQuote(j, me, q);
    await mailQuote(j, me, again);
    return reply(200, { job: vendors.forVendor(j, me, saved) });
  }
  if (body.action === 'withdraw') {
    if (!mine) return gone();
    if (!vendors.isOpen(j)) return closed();
    await vendors.changeQuote(j.id, me.id, (d) => void Object.assign(d, { withdrawn: true, seen: false, updatedAt: new Date().toISOString() }));
    return reply(200, {});
  }
  if (body.action === 'accept' || body.action === 'decline') {
    const answer = body.action === 'accept' ? 'accepted' : 'declined';
    const { job: now, problem } = await vendors.changeJob(j.id, (x) => {
      if (x.status !== 'chosen' || x.chosen !== me.id || x.answer !== 'waiting') return tx('This was answered already. Reload the page.');
      x.answer = answer;
      if (answer === 'declined') Object.assign(x, { status: 'open', closed: true, chosen: '', won: null, refused: [...(x.refused ?? []), me.id] });
    });
    if (problem) return reply(409, { message: problem });
    await mailAnswer(now, me, answer === 'accepted');
    if (answer === 'accepted') {
      const others = (await vendors.quotes(j.id)).filter((q) => q.vendor !== me.id && !q.withdrawn);
      await mailNotChosen(now, (await Promise.all(others.map((q) => vendors.get(q.vendor)))).filter((v) => v?.status === 'approved'));
    }
    return reply(200, { job: vendors.forVendor(now, me, mine) });
  }
  return reply(400, { message: tx('Not supported.') });
};
export const config = { path: '/api/vendor-jobs' };
