// Photos of a job, certificates and estimates. Each file is given only to people who may see it.
import { randomBytes } from 'node:crypto';
import { fromUs, reply, signedOut } from '../lib/accounts.mjs';
import { who as admin } from '../lib/team.mjs';
import * as vendors from '../lib/vendors.mjs';
import { words } from '../../words.js';

const tx = words('messages');

/** Decided by the first bytes, not by what the file is called. */
const kind = (b) => (b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : '');
export default async (request) => {
  const query = new URL(request.url).searchParams;
  const [owner, vendor] = await Promise.all([admin(request).then((u) => u?.owner && u), vendors.who(request)]);
  const fresh = request.method === 'POST' && query.get('for') === 'registration';
  if (!owner && !vendor && !fresh) return signedOut();

  if (request.method === 'POST') {
    if (!fromUs(request)) return signedOut();
    const joining = fresh && (await vendors.byUpload(query.get('key')));
    // The same answer as when it works, so nobody can find out which addresses are known.
    if (fresh && !joining) return reply(200, { id: '', name: '' });
    // Someone signed in to both is asked which side the file is for.
    const by = joining ? joining.id : query.get('for') === 'job' ? (owner ? 'owner' : '') : vendor?.id;
    if (!by) return reply(403, { message: tx('You cannot add files here.') });
    const bytes = Buffer.from(await request.arrayBuffer());
    const type = kind(bytes);
    if (!type || bytes.length < 100) return reply(400, { message: tx('Use a PDF, JPG or PNG file.') });
    if (bytes.length > 4e6) return reply(400, { message: tx('This file is too big. Use one smaller than 4 MB.') });
    const id = randomBytes(16).toString('hex');
    const name = (query.get('name') ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(-80) || 'file';
    await vendors.files().set(id, new Uint8Array(bytes).buffer, { metadata: { by, type, name } });
    if (joining) await vendors.addPaper(joining.id, { type: query.get('type'), id, name });
    return reply(200, { id, name });
  }
  if (request.method !== 'GET') return reply(405, { message: tx('Not supported.') });

  const id = query.get('id') ?? '';
  const file = vendors.FILE.test(id) && (await vendors.files().getWithMetadata(id, { type: 'arrayBuffer' }));
  const none = () => reply(404, { message: tx('This file is not available.') });
  if (!file) return none();
  if (!owner && file.metadata.by !== vendor.id) {
    if (file.metadata.by !== 'owner') return none();
    const holding = (await vendors.jobs()).filter((j) => j.photos.includes(id));
    const may = await Promise.all(holding.map(async (j) => vendors.canSee(j, vendor, await vendors.quote(j.id, vendor.id).then((q) => (q?.withdrawn ? null : q)))));
    if (!may.some(Boolean)) return none();
  }
  const picture = file.metadata.type.startsWith('image/');
  return new Response(file.data, {
    headers: { 'Content-Type': file.metadata.type, 'Content-Disposition': `${picture ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.metadata.name)}`, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" },
  });
};
export const config = { path: '/api/vendor-file', rateLimit: { windowLimit: 200, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
