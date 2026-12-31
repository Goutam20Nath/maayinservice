// For owners only: approving vendors, sending out jobs, comparing quotes and choosing.
import { reply, signedOut, text } from '../lib/accounts.mjs';
import { notAllowed, who } from '../lib/team.mjs';
import * as vendors from '../lib/vendors.mjs';
import { mailChosen, mailJob, mailJobOff, mailNotChosen, mailReady, mailVendorLink } from '../lib/mail.mjs';

const wrong = (message, status = 400) => reply(status, { message });
export default async (request) => {
  const me = await who(request);
  if (!me) return signedOut();
  if (!me.owner) return notAllowed();
  if (request.method === 'GET') {
    const [people, jobs, quotes] = await Promise.all([vendors.everyone(), vendors.jobs(), vendors.quotes()]);
    return reply(200, { vendors: people.map(vendors.forOwner), jobs: jobs.map((j) => ({ ...j, taking: vendors.isOpen(j) })), quotes, lists: vendors.LISTS, today: vendors.today(), email: mailReady() });
  }
  if (request.method !== 'POST') return wrong('Not supported.', 405);
  const body = (await request.json().catch(() => null)) ?? {};
  const people = async (ids) => (await Promise.all(ids.map((id) => vendors.get(id)))).filter((v) => v?.status === 'approved');
  const quoters = async (id, except) => people((await vendors.quotes(id)).filter((q) => !q.withdrawn && q.vendor !== except).map((q) => q.vendor));
  const done = ({ job, problem }, extra) => (problem ? wrong(problem, job ? 409 : 404) : reply(200, { job, ...extra }));
  const stale = (j) => j.rev !== body.rev && 'Someone else changed this job. Open it again to see the latest.';

  switch (body.action) {
    /* ---------- vendors ---------- */
    case 'approve': {
      const v = await vendors.change(body.id, (x) => void (x.status = 'approved'));
      if (!v) return wrong('This vendor no longer exists.', 404);
      if (v.password) return reply(200, {});
      const link = await vendors.newLink(v);
      return reply(200, { link, mail: await mailVendorLink(v, link) });
    }
    case 'link': {
      const v = await vendors.get(body.id);
      if (v?.status !== 'approved') return wrong('Approve this vendor first.');
      const link = await vendors.newLink(v);
      return reply(200, { link, mail: await mailVendorLink(v, link, !!v.password) });
    }
    case 'block':
      return (await vendors.change(body.id, (x) => void (x.status = 'blocked'))) ? reply(200, {}) : wrong('This vendor no longer exists.', 404);
    case 'vendor-notes':
      return (await vendors.change(body.id, (x) => void (x.notes = text(body.notes, 3000)))) ? reply(200, {}) : wrong('This vendor no longer exists.', 404);
    case 'vendor-delete': {
      if ((await vendors.jobs()).some((j) => j.chosen === body.id && j.status === 'chosen')) return wrong('This vendor is chosen for a job. Finish or cancel that job first.', 409);
      await vendors.drop(body.id);
      return reply(200, {});
    }
    /* ---------- jobs ---------- */
    case 'save': {
      const next = vendors.cleanJob(body.job);
      if (!next.title) return wrong('Give the job a title.');
      if (!body.id) return reply(200, { job: await vendors.addJob(next) });
      let changed = false;
      let before = null;
      const result = await vendors.changeJob(body.id, (j) => {
        if (stale(j)) return stale(j);
        if (j.status !== 'draft' && vendors.unready({ ...next, deadline: next.deadline === j.deadline ? '9999-01-01' : next.deadline })) return vendors.unready(next);
        if (!['draft', 'open'].includes(j.status)) {
          // Once someone is chosen, only the parts for that vendor and for ourselves can change.
          return void Object.assign(j, { address: next.address, handover: next.handover, notes: next.notes });
        }
        before = structuredClone(j);
        changed = j.status === 'open' && vendors.PUBLIC.some((k) => JSON.stringify(j[k]) !== JSON.stringify(next[k]));
        if (j.status === 'open' && next.deadline !== j.deadline) j.closed = false;
        Object.assign(j, next);
        if (changed) j.changedAt = new Date().toISOString();
      });
      let mail = '';
      let added = [];
      if (!result.problem && vendors.isOpen(result.job)) {
        const now = (await vendors.everyone()).filter((v) => vendors.meantFor(result.job, v));
        // For someone who was just added this is a new job, not a changed one.
        added = now.filter((v) => !vendors.meantFor(before, v));
        const knew = now.filter((v) => !added.includes(v));
        if (added.length) mail = await mailJob(result.job, added, false);
        if (changed && body.notify === true && knew.length) mail = await mailJob(result.job, knew, true);
      }
      return done(result, { mail, added: added.length });
    }
    case 'open': {
      const result = await vendors.changeJob(body.id, (j) => {
        if (stale(j)) return stale(j);
        if (j.status !== 'draft') return 'This job is out already.';
        const problem = vendors.unready(j);
        if (problem) return problem;
        Object.assign(j, { status: 'open', openedAt: new Date().toISOString() });
      });
      if (result.problem) return done(result);
      const to = (await vendors.everyone()).filter((v) => vendors.meantFor(result.job, v));
      return done(result, { sent: to.length, mail: to.length ? await mailJob(result.job, to, false) : '' });
    }
    case 'close':
      return done(await vendors.changeJob(body.id, (j) => stale(j) || (j.status !== 'open' ? 'This job is not open.' : void (j.closed = true))));
    case 'choose': {
      const [v, q] = await Promise.all([vendors.get(body.vendor), vendors.quote(body.id, body.vendor ?? '')]);
      if (!q || q.withdrawn) return wrong('This quote was withdrawn.', 409);
      if (q.updatedAt !== body.quote) return wrong('This vendor has just changed the quote. Look at it again before you choose.', 409);
      if (v?.status !== 'approved') return wrong('This vendor is not approved any more.', 409);
      const result = await vendors.changeJob(body.id, (j) => {
        if (stale(j)) return stale(j);
        if (j.status !== 'open') return 'A vendor was chosen already, or the job was cancelled.';
        // The quote as it was chosen. Nothing can change it afterwards.
        const { history, ourNote, seen, ...won } = q;
        Object.assign(j, { status: 'chosen', chosen: v.id, answer: 'waiting', won });
      });
      return done(result, result.problem ? {} : { mail: await mailChosen(result.job, v) });
    }
    case 'accepted': {
      // They said yes by phone.
      const result = await vendors.changeJob(body.id, (j) => stale(j) || (j.status !== 'chosen' || j.answer !== 'waiting' ? 'This job is not waiting for an answer.' : void (j.answer = 'accepted')));
      if (!result.problem) await mailNotChosen(result.job, await quoters(body.id, result.job.chosen));
      return done(result);
    }
    case 'unchoose':
      return done(await vendors.changeJob(body.id, (j) => stale(j) || (j.status !== 'chosen' ? 'No vendor is chosen.' : void Object.assign(j, { status: 'open', closed: true, chosen: '', answer: '', won: null }))));
    case 'done':
      return done(await vendors.changeJob(body.id, (j) => stale(j) || (j.status !== 'chosen' || j.answer !== 'accepted' ? 'The vendor has not accepted this job yet.' : void (j.status = 'done'))));
    case 'cancel': {
      const result = await vendors.changeJob(body.id, (j) => stale(j) || (!['open', 'chosen'].includes(j.status) ? 'This job cannot be cancelled.' : void (j.status = 'cancelled')));
      if (result.problem) return done(result);
      const to = await quoters(body.id);
      return done(result, { mail: to.length ? await mailJobOff(result.job, to) : '' });
    }
    case 'delete': {
      const j = await vendors.job(body.id);
      if (j && !['draft', 'cancelled'].includes(j.status)) return wrong('Cancel this job first.', 409);
      await vendors.dropJob(body.id);
      await vendors.dropQuotes(body.id);
      return reply(200, {});
    }
    /* ---------- quotes ---------- */
    case 'seen': {
      for (const q of await vendors.quotes(vendors.JOB.test(body.id ?? '') ? body.id : 'none')) if (!q.seen) await vendors.changeQuote(q.job, q.vendor, (d) => (d.updatedAt === q.updatedAt ? void (d.seen = true) : false));
      return reply(200, {});
    }
    case 'quote-note':
      if (!vendors.JOB.test(body.id ?? '')) return wrong('This job no longer exists.', 404);
      await vendors.changeQuote(body.id, text(body.vendor, 24), (d) => void (d.ourNote = text(body.notes, 2000)));
      return reply(200, {});
    default:
      return wrong('Not supported.');
  }
};
export const config = { path: '/api/vendors' };
