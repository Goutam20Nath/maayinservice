// Stands in front of every page. While a website is under construction, customers get its notice instead of the page.
// People who are signed in to the admin area still see the page, with a bar on top that says it is closed.
// If anything here fails, visitors get the normal page.
import { getStore } from '@netlify/blobs';
import pages from '../closed.json' with { type: 'json' };

const { sites, words } = pages;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The website a page belongs to, or nothing for pages that stay open: accounts, tracking, policies and the admin area. */
export function siteOf(url) {
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = url.pathname;
  }
  path = path.toLowerCase().replace(/\/{2,}/g, '/').replace(/index(\.html)?$/, '');
  const slash = path.endsWith('/') ? path : `${path}/`;
  const list = Object.entries(sites);
  for (const [id, s] of list) if (s.folder !== '/' && slash.startsWith(s.folder)) return id;
  // A business with an address of its own, or in a project of its own.
  const here = list.find(([id, s]) => (s.host ? s.host === url.host : s.alone && id !== 'maayin'))?.[0];
  if (/^\/(account|admin|track|refunds|delivery|privacy|vendors|thanks\.html|404\.html)(\/|$)/.test(slash)) return slash === '/vendors/' && sites.maayin ? 'maayin' : undefined;
  if (here) return here;
  return slash === '/' && sites.maayin ? 'maayin' : undefined;
}

let kept = { at: 0, closed: {} };
/** Read again every 5 seconds, so a click in the admin area works almost at once and pages stay fast. */
async function closedNow() {
  if (Date.now() - kept.at < 5000) return kept.closed;
  const store = getStore({ name: 'site', consistency: 'strong' });
  const late = new Promise((_, no) => setTimeout(() => no(new Error('The store is slow')), 2000));
  const closed = (await Promise.race([store.get('closed', { type: 'json' }), late])) ?? {};
  kept = { at: Date.now(), closed };
  return closed;
}

async function isStaff(request, url) {
  if (!/(?:^|; )__Host-maayin=/.test(request.headers.get('cookie') ?? '')) return false;
  const answer = await fetch(new URL('/api/closed?me', url.origin), { headers: { cookie: request.headers.get('cookie') } });
  return answer.ok;
}

export default async (request, context) => {
  const url = new URL(request.url);
  const site = siteOf(url);
  if (!site) return;
  let closed;
  try {
    closed = await closedNow();
  } catch (error) {
    console.error('Could not see whether the website is closed:', error.message);
    return;
  }
  const notice = Object.hasOwn(closed, site) && closed[site];
  if (!notice) return;
  // Someone who paid just before still gets to see that the order went through.
  if (/^cs_\w+$/.test(url.searchParams.get('paid') ?? '') && /\/bag\/?$/.test(url.pathname)) return;

  if (url.searchParams.get('view') !== 'customer' && (await isStaff(request, url).catch(() => false))) {
    const page = await context.next();
    if (!page.headers.get('content-type')?.includes('text/html')) return page;
    const headers = new Headers(page.headers);
    for (const name of ['content-length', 'content-encoding', 'etag', 'last-modified']) headers.delete(name);
    headers.set('cache-control', 'private, no-store');
    const bar = `<aside aria-label="Only for the team" style="padding:.7rem 1rem;background:#7E170E;color:#fff;font:600 1rem/1.4 sans-serif;text-align:center">Under construction. Customers cannot see this page. <a href="?view=customer" style="color:#fff">See what they see</a> <a href="/admin/#closed" style="color:#fff;margin-left:1rem">Open it again</a></aside>`;
    return new Response((await page.text()).replace(/<body[^>]*>/, (body) => body + bar), { status: page.status, headers });
  }
  return new Response(sites[site].html.replace('{{message}}', () => esc(notice.message || words).replace(/\n/g, '<br>')), {
    status: 503, // tells search engines to come back later instead of forgetting the page
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '3600', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'strict-origin-when-cross-origin' },
  });
};

export const config = {
  path: '/*',
  method: 'GET', // Netlify does not accept HEAD here
  onError: 'bypass',
  excludedPath: ['/api/*', '/.netlify/*', '/admin/*', '/account/*', '/track/*', '/vendors/area/*', '/fonts/*', '/uploads/*', '/*.css', '/*.js', '/*.json', '/*.svg', '/*.txt', '/*.xml', '/*.woff2', '/*.jpg', '/*.jpeg', '/*.png', '/*.webp', '/*.ico'],
};
