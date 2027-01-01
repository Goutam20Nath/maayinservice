// Builds a service business: its front page and, if it takes applications, its "Work with us" page.
import { read, settings, esc, when, document, write, publicUrl, parentCompany, colours, link, social, hex, tx, speakFor, root, home, lockup } from './site.mjs';
import { openPage, drawSections, dialogs } from './enquiry.mjs';

/** What a service business is, read from its content. look: { color, preload } */
export function serviceBrand(id, look) {
  const content = read(id);
  const jobs = read(`${id}-jobs`);
  const label = content.brand_name || settings.company_name;
  return {
    id,
    label,
    short: label.replace(/^Maayin\s+/i, ''),
    menu: content.menu_name,
    content,
    jobs: jobs.visible === false ? null : jobs,
    jobsText: (jobs.sections ?? []).find((s) => s.type === 'hero')?.text ?? '',
    style: colours(content),
    ...look,
    color: hex(content.colours?.background, look.color),
  };
}

/** The header of both home services: the name on the left, the sections and the other home service beside it, the way to ask on the right. */
const sister = { improvement: 'interior', interior: 'improvement' };
export const serviceHeader = (brand, page) => {
  const other = sister[brand.id];
  const links = page.parent ? `<a href="${root(brand.id)}/">${tx('Back to {page}', { page: brand.menu.toLowerCase() })}</a>` : page.menu.map((s) => `<a href="#${s.id}">${esc(s.menu_label)}</a>`).join('');
  const ask = when(page.contactId && settings.header_button, `<a class="button ask" href="#${page.contactId}">${esc(page.parent ? tx.raw('Apply') : settings.header_button)}</a>`);
  return `<header class="bar"><div class="wrap">${lockup(brand)}<nav aria-label="${tx('Main')}">${links}${when(page.jobs, `<a class="wide" href="${page.jobsUrl}">${esc(page.jobs?.menu_name)}</a>`)}${when(other, `<a class="sister" href="${esc(home(other, brand.id))}">${esc(other && read(other).menu_name)}</a>`)}</nav>${ask}</div></header>`;
};

/** templates: { frame(page, body, brand), sections: { hero, services, … }, jobs: { … } }, all written by the business. */
export function buildService(brand, templates, type) {
  const { id, content, jobs } = brand;
  speakFor(id);
  const make = (page, path, drawings, more) => {
    const body = drawSections(page, drawings);
    write(
      id,
      path,
      document(brand, {
        title: page.content.seo_title || brand.label,
        description: page.content.seo_description,
        path,
        style: brand.style,
        sheets: ['service'],
        body: `${when(settings.announcement, `<aside class="notice" aria-label="${tx('Notice')}"><p>${esc(settings.announcement)}</p></aside>`)}${templates.frame(page, body, brand)}`,
        scripts: `${dialogs(page)}${when(brand.script && !page.parent, `\n<script src="/${brand.script}" defer></script>`)}`,
        ...more,
      }),
    );
  };
  const page = openPage(id, content, { form: brand.form, jobs });
  make(page, '/', templates.sections, {
    image: page.sections.find((s) => s.photo)?.photo || page.offered.find((s) => s.photo)?.photo,
    data: [
      {
        '@type': type,
        name: brand.label,
        description: content.seo_description,
        url: publicUrl(id) || undefined,
        telephone: settings.phone || undefined,
        email: settings.email || undefined,
        address: settings.address || undefined,
        areaServed: settings.service_area || undefined,
        parentOrganization: parentCompany(),
        sameAs: social.length ? social.map((x) => link(x.url)) : undefined,
        makesOffer: page.offered.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, description: s.summary || undefined } })),
      },
    ],
  });
  if (jobs) make(openPage(id, jobs, { form: `${id}-application`, parent: true }), '/work-with-us/', templates.jobs ?? {}, { attrs: ' data-page="jobs"' });
  console.log(`Built ${brand.label} with ${page.sections.length} sections, ${page.offered.length} services and ${page.photos.length} photos.`);
}
