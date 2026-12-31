// Maayin, the parent company: a quiet, neutral front door that introduces every business in its own lettering.
// It also draws the pages all businesses share: policies, vendor registration, tracking a request.
import { read, settings, company, esc, when, paragraphs, img, hex, readableOn, inPage, brands, home, document, write, colours, policies, policiesUpdated, policyLinks, contactLinks, socialLinks, copyright, publicUrl, link, social, textsOf } from '../../core/site.mjs';

const content = read('home');
const tx = textsOf('maayin');
const vendors = read('vendors');
export const brand = {
  id: 'maayin',
  label: content.brand_name || company,
  short: content.brand_name || company,
  menu: tx.raw('Main site'),
  color: hex(content.colours?.background, '#F6F7F4'),
  preload: ['newsreader.woff2', 'schibsted-grotesk-latin-wght-normal.woff2'],
  style: colours(content, { background: '--ground', panel: '--panel' }),
};

const choices = () =>
  (content.sections ?? [])
    .filter((s) => s.type === 'choices' && s.visible !== false)
    .flatMap((s) => s.items ?? [])
    .filter((x) => brands[x.page]);
const jobs = () => [brands.improvement, brands.interior].filter((b) => b?.jobs);
const own = (x) => when(hex(x.colour), ` style="--own:${x.colour};--on-own:${readableOn(x.colour ?? '#ffffff')}"`);

/** Everything on the main site, one step away. Only the front page lists the businesses. The browser opens and closes it by itself. */
function menu(front) {
  const entry = (href, text, more = '') => `<li><a href="${esc(href)}"${more}>${esc(text)}</a></li>`;
  return `<nav class="menu" id="menu" popover aria-label="${tx('Menu')}">
  <div class="menu-top"><strong>${tx('Menu')}</strong><button type="button" popovertarget="menu" popovertargetaction="hide" aria-label="${tx('Close menu')}">&times;</button></div>
  ${front ? `<ul class="menu-places">${choices().map((x) => `<li><a class="mark-${esc(x.page)}" href="${esc(home(x.page))}">${esc(x.title)}</a></li>`).join('')}</ul>` : ''}
  <ul>${front ? '' : entry('/', tx.raw('{company} main page', { company }))}${entry('/account/', tx.raw('Your account and orders'))}${(front ? jobs() : []).map((b) => entry(`${home(b.id)}work-with-us/`, `${b.jobs.menu_name}: ${b.menu.toLowerCase()}`)).join('')}${entry('/vendors/', tx.raw('Become a vendor'))}${policies.map((p) => entry(p.url, p.title)).join('')}${entry('/admin/', tx.raw('Admin'), ' rel="nofollow"')}</ul>
  <p>${contactLinks()}</p>
</nav>`;
}

export const frame = (body, front = false) => `${when(settings.announcement, `<aside class="notice" aria-label="${tx('Notice')}"><p>${esc(settings.announcement)}</p></aside>`)}
<header class="top wrap">
  <a class="mark" href="/">${settings.logo ? `<img src="${esc(settings.logo)}" alt="${settings.show_name === false ? esc(brand.label) : ''}" width="147" height="118">` : ''}${when(!settings.logo || settings.show_name !== false, `<span>${esc(brand.label)}</span>`)}</a>
  <button class="menu-button" type="button" popovertarget="menu"><span>${tx('Menu')}</span><svg viewBox="0 0 28 12" width="28" height="12" aria-hidden="true"><path d="M0 1h28M0 11h28" stroke="currentColor" stroke-width="1.5"/></svg></button>
</header>
${menu(front)}
<main id="main">${body}</main>
<footer class="foot"><div class="wrap">
  <p>${copyright(brand)}${when(settings.registration, `<br>${tx('Pennsylvania Home Improvement Contractor registration: {number}', { number: settings.registration })}`)}</p>
  <p class="links">${contactLinks()}</p>
  <p class="links">${policyLinks()}<a href="/admin/" rel="nofollow">${tx('Admin')}</a></p>
  ${when(social.length, `<p class="links">${socialLinks()}</p>`)}
</div></footer>`;

/* ---------- the front page ---------- */

function directory(s) {
  const items = (s.items ?? []).filter((x) => brands[x.page]);
  return `
<section class="wrap opening"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}</section>
<section class="wrap directory" aria-label="${tx('Our businesses')}">
  <ul>${items
    .map(
      (x) => `
    <li${own(x)}><a href="${esc(home(x.page))}">
      <span class="shot">${img(x.photo, x.photo_description, { sizes: '(max-width: 860px) 100vw, 44vw', eager: x === items[0] })}</span>
      <strong class="mark-${esc(x.page)}">${esc(x.title)}</strong>
      <span class="about">${esc(x.text)}</span>
      <span class="go">${esc(x.button_label)}</span>
    </a></li>`,
    )
    .join('')}
  </ul>
</section>`;
}

function together() {
  const work = jobs();
  return `
<section class="together"><div class="wrap">
  <div><h2>${tx('Your account')}</h2><p>${tx('One sign-in for all three shops. See what you ordered and follow it to your door.')}</p><a href="/account/">${tx('Go to your account')}</a></div>
  ${when(work.length, `<div><h2>${tx('Join us')}</h2><p>${esc(work[0].jobsText)}</p>${work.map((b) => `<a href="${esc(home(b.id))}work-with-us/">${esc(b.menu)}</a>`).join('')}</div>`)}
  <div><h2>${vendors.accept === false ? tx('Vendors') : tx('Supply us')}</h2><p>${esc(vendors.accept === false ? vendors.closed : tx.raw('Contractors, material suppliers and product sellers can register to work with us.'))}</p><a href="/vendors/">${tx('Become a vendor')}</a></div>
</div></section>`;
}

const data = () => ({
  '@type': 'Organization',
  name: company,
  url: publicUrl('maayin') || undefined,
  logo: settings.logo && publicUrl('maayin') ? new URL(settings.logo, publicUrl('maayin')).href : undefined,
  telephone: settings.phone || undefined,
  email: settings.email || undefined,
  address: settings.address || undefined,
  sameAs: social.length ? social.map((x) => link(x.url)) : undefined,
  subOrganization: Object.values(brands).filter((b) => b.id !== 'maayin').map((b) => ({ '@type': 'Organization', name: b.label, url: publicUrl(b.id) || undefined })),
});

export function build() {
  const sections = (content.sections ?? []).filter((s) => s.visible !== false && s.type === 'choices');
  const photo = choices()[0]?.photo;
  write('maayin', '/', document(brand, { title: content.seo_title || company, description: content.seo_description, image: photo, data: [data()], style: brand.style, body: frame(sections.map(directory).join('') + together(), true) }));
  console.log(`Built ${company}, the main site, with ${choices().length} businesses.`);
}

/* ---------- pages all businesses share ---------- */

const page = (title, body, more = {}) => document(brand, { title, index: false, style: brand.style, body: frame(body), ...more });

export function buildShared(save) {
  const contact = read('improvement').sections?.find((s) => s.type === 'contact');
  save('thanks.html', page(`${tx.raw('Enquiry sent')} | ${company}`, `<section class="wrap band message"><h1>${esc(contact?.success_heading || tx.raw('Enquiry sent'))}</h1>${paragraphs(contact?.success_text)}<a class="button" href="/">${tx('Back to the website')}</a></section>`));
  // Netlify shows this page for any address that does not exist.
  save('404.html', page(`${tx.raw('Page not found')} | ${company}`, `<section class="wrap band message"><h1>${tx('This page does not exist')}</h1><p>${tx('The address may be mistyped, or the page was moved.')}</p><a class="button" href="/">${tx('Go to the main page')}</a></section>`));

  const lines = [esc(company), esc(settings.address).replace(/\n/g, '<br>'), [settings.email && `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`, settings.phone && `<a href="tel:${esc(settings.phone.replace(/[^\d+]/g, ''))}">${esc(settings.phone)}</a>`].filter(Boolean).join(` ${tx('or')} `)];
  for (const p of policies)
    save(
      `${p.id ?? p.url.slice(1)}index.html`,
      page(
        `${p.title} | ${company}`,
        `<section class="wrap band policy"><h1>${esc(p.title)}</h1>${paragraphs(p.text)}${p.sections.map((s) => `<h2>${esc(s.heading)}</h2>${paragraphs(s.text)}`).join('')}
      <h2>${tx('Contact us')}</h2><p>${lines.filter(Boolean).join('<br>')}</p>
      <p class="small">${policiesUpdated ? tx('Last updated {date}.', { date: policiesUpdated }) : ''}${when(p.url !== '/privacy/', ' Parts of this policy are adapted from the <a href="https://stripe.com/stripe-shop/legal" rel="noopener">Stripe Shop Terms of Use</a> by Stripe, used and changed under the <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a> license.')}</p></section>`,
        { index: true, path: p.url, description: p.text },
      ),
    );

  const form = `<div data-register><noscript><p>${tx('Turn on JavaScript to register, or write to us.')}</p></noscript></div>
      <script type="application/json" id="vendor-lists">${inPage({ trades: vendors.trades ?? [], supplies: vendors.supplies ?? [], goods: vendors.goods ?? [] })}</script>
      <div class="sent" tabindex="-1" data-sent hidden><h3>${tx('Thank you for registering')}</h3><p>${tx('We check every registration ourselves. When yours is approved, we send you a link to choose a password for the vendor area.')}</p></div>`;
  save(
    'vendors/index.html',
    page(
      vendors.seo_title || `${tx.raw('Become a vendor')} | ${company}`,
      `<section class="wrap contact-grid vendor-grid"><div class="contact-text"><h1>${esc(vendors.title)}</h1>${paragraphs(vendors.text)}
      ${when((vendors.steps ?? []).length, `<ol class="vendor-steps">${(vendors.steps ?? []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`)}
      <p><a class="button" href="/vendors/area/">${tx('Vendor sign-in')}</a></p></div>
      <div class="form-card">${vendors.accept === false ? paragraphs(vendors.closed) : form}</div></section>`,
      { index: true, path: '/vendors/', description: vendors.text, scripts: when(vendors.accept !== false, '<script type="module" src="/vendors/register.js"></script>') },
    ),
  );
  save(
    'track/index.html',
    page(`${tx.raw('Your request')} | ${company}`, `<section class="wrap track" data-phone="${esc(settings.phone)}" data-email="${esc(settings.email)}"><h1>${tx('Your request')}</h1><div data-ticket role="status"><p>${tx('Opening')}</p></div><noscript><p>${tx('This page needs JavaScript. You can also contact us for an update.')}</p></noscript></section>`, { scripts: '<script type="module" src="/track.js"></script>' }),
  );
}
