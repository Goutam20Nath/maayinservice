// Which websites are under construction right now. Changed in the admin area, and works at once, without a new build.
import pages from '../closed.json' with { type: 'json' };
import { open, revise } from './blobs.mjs';

export const SITES = Object.keys(pages.sites);
export const WORDS = pages.words;
const store = () => open('site');

/** { pets: { at, by, message } } for every site that is closed. */
export const closedNow = async () => (await store().get('closed', { type: 'json' })) ?? {};
export const isClosed = (site) =>
  closedNow().then(
    (closed) => Object.hasOwn(closed, site),
    (error) => (console.error('Could not see what is closed:', error.message), false),
  );
export const setClosed = (sites, closed, by, message) =>
  revise(store(), 'closed', {}, (now) => {
    for (const site of sites) {
      if (!closed) delete now[site];
      // Changing the message keeps the time it was closed.
      else now[site] = { at: now[site]?.at ?? new Date().toISOString(), by: now[site]?.by ?? by, message: message ?? now[site]?.message ?? '' };
    }
  });
