// Builds a service business: its front page and, if it takes applications, its "Work with us" page.
import { read, settings, esc, when, document, write, publicUrl, parentCompany, colours, link, social, hex, tx, speakFor } from './site.mjs';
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
