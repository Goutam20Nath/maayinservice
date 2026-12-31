// Home Improvement: built like a set of drawings. White paper, steel ink, one bright marker, everything on a grid.
import { esc, when, paragraphs, img, lockup, contactLinks, policyLinks, socialLinks, copyright, mainSite, settings, root, tx } from '../../core/site.mjs';
import { serviceBrand, buildService } from '../../core/service.mjs';
import { intro, opener, priceLine, enlarge, companyDetails, enquiryForm } from '../../core/enquiry.mjs';
import { house } from './house.mjs';

export const brand = serviceBrand('improvement', { form: 'enquiry', color: '#F4F6F7', preload: ['archivo.woff2'], script: 'improvement.js' });

const frame = (page, body) => {
  const ask = page.contactId && settings.header_button ? `<a class="button ask" href="#${page.contactId}">${esc(page.parent ? tx.raw('Apply') : settings.header_button)}</a>` : '';
  const links = page.parent ? `<a href="${root(brand.id)}/">${tx('Back to {page}', { page: brand.menu.toLowerCase() })}</a>` : page.menu.map((s) => `<a href="#${s.id}">${esc(s.menu_label)}</a>`).join('');
  return `
<header class="bar"><div class="wrap">${lockup(brand)}<nav aria-label="${tx('Main')}">${links}${when(page.jobs, `<a class="wide" href="${page.jobsUrl}">${esc(page.jobs?.menu_name)}</a>`)}</nav>${ask}</div></header>
<main id="main">${body}</main>
<footer class="base"><div class="wrap">
  <div><p>${copyright(brand)}</p>${when(settings.registration, `<p>${tx('Pennsylvania Home Improvement Contractor registration: {number}', { number: settings.registration })}</p>`)}<p class="links">${contactLinks()}</p></div>
  <p class="links">${when(page.jobs, `<a href="${page.jobsUrl}">${esc(page.jobs?.menu_name)}</a>`)}<a href="/vendors/">${tx('Become a vendor')}</a>${policyLinks()}${socialLinks()}</p>
  <p>${mainSite(brand)}</p>
</div></footer>`;
};

// "Roofing", "Siding", "Stucco" reads as one line: Roofing, siding, stucco
const scope = (list = []) => list.map((t, i) => (i && /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)).join(', ');

const sections = {
  hero: (s, page) => `
<section class="opening" id="${s.id}"><div class="wrap">
  <div class="say"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}${when(s.button_label && page.contactId, `<a class="button" href="#${page.contactId}">${esc(s.button_label)}</a>`)}</div>
  ${when(
    page.offered.length,
    `<div class="plan" data-plan>${s.plan_photo ? `<div class="plan-photo">${img(s.plan_photo, s.plan_photo_description, { eager: true, sizes: '(max-width: 900px) 100vw, 55vw' })}</div>` : house(page.offered, { esc, tx, opener: (x) => opener(x, page) })}
    <ul>${page.offered.map((x) => `<li><a ${opener(x, page)} data-zone="${x.id}">${esc(x.name)}</a></li>`).join('')}</ul></div>`,
  )}
  ${when(s.photo, `<div class="opening-photo">${img(s.photo, s.photo_description, { eager: true })}</div>`)}
</div></section>`,

  // A schedule of works: what it is, everything it includes, and what it looks like.
  services: (s, page) =>
    when(
      page.offered.length,
      `
<section class="wrap band" id="${s.id}">${intro(s)}
  <ul class="schedule">${page.offered
    .map(
      (x) => `
    <li><a ${opener(x, page)}><h3>${esc(x.name)}</h3><span class="scope">${esc(scope(x.includes) || x.summary)}${when(priceLine(x), `<b>${priceLine(x)}</b>`)}</span><span class="view">${img(x.photo, '', { sizes: '(max-width: 700px) 100vw, 30vw' })}</span></a></li>`,
    )
    .join('')}
  </ul>
</section>`,
    ),

  gallery: (s, page) =>
    when(
      page.photos.length,
      `
<section class="band looks" id="${s.id}"><div class="wrap">${intro(s)}</div>
  <div class="reel" tabindex="0" role="region" aria-label="${esc(s.heading)}">${page.photos.map((p) => enlarge(p, '(max-width: 700px) 85vw, 60vw')).join('')}</div>
</section>`,
    ),

  contact: (s, page) => `
<section class="contact" id="${s.id}"><div class="wrap contact-grid"><div class="contact-text"><h2>${esc(s.heading)}</h2>${paragraphs(s.text)}${companyDetails()}</div><div class="form-card">${enquiryForm(s, page)}</div></div></section>`,
};
const jobs = { hero: (s) => `<section class="wrap jobs-opening"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}</section>`, contact: sections.contact };

export const build = () => buildService(brand, { frame, sections, jobs }, 'HomeAndConstructionBusiness');
