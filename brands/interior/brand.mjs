// Home Interior: a room you can repaint. The page takes the wall color of the room you choose.
import { esc, when, paragraphs, img, lockup, contactLinks, policyLinks, socialLinks, copyright, mainSite, settings, hex, readableOn, root, tx } from '../../core/site.mjs';
import { serviceBrand, buildService } from '../../core/service.mjs';
import { intro, opener, priceLine, enlarge, companyDetails, enquiryForm, offerButtons, offerPrices } from '../../core/enquiry.mjs';

export const brand = serviceBrand('interior', { form: 'interior-enquiry', color: '#F7F5F6', preload: ['bodoni-moda.woff2', 'instrument-sans.woff2'], script: 'interior.js' });

const wall = (p) => `--wall:${p.tone};--on-wall:${readableOn(p.tone)}`;

const frame = (page, body) => {
  const links = page.parent ? [[`${root(brand.id)}/`, tx.raw('Back to {page}', { page: brand.menu.toLowerCase() })]] : page.menu.map((s) => [`#${s.id}`, s.menu_label]);
  return `
<header class="lintel"><div class="wrap">
  <button class="menu-button" type="button" popovertarget="rooms">${tx('Menu')}</button>
  ${lockup(brand)}
  ${page.contactId && settings.header_button ? `<a class="ask" href="#${page.contactId}">${esc(page.parent ? tx.raw('Apply') : settings.header_button)}</a>` : '<span></span>'}
</div></header>
<nav class="rooms" id="rooms" popover aria-label="${tx('Main')}">
  <button class="close" type="button" popovertarget="rooms" popovertargetaction="hide" aria-label="${tx('Close menu')}">&times;</button>
  <ul>${links.map(([href, text]) => `<li><a href="${esc(href)}">${esc(text)}</a></li>`).join('')}${when(page.jobs, `<li><a href="${page.jobsUrl}">${esc(page.jobs?.menu_name)}</a></li>`)}</ul>
  <p class="links">${contactLinks()}</p>
</nav>
<main id="main">${body}</main>
<footer class="skirting"><div class="wrap">
  <p>${copyright(brand)}</p>
  <p class="links">${contactLinks()}</p>
  <p class="links">${when(page.jobs, `<a href="${page.jobsUrl}">${esc(page.jobs?.menu_name)}</a>`)}<a href="/vendors/">${tx('Become a vendor')}</a>${policyLinks()}${socialLinks()}</p>
  <p>${mainSite(brand)}</p>
</div></footer>`;
};

const sections = {
  // Paint cards: each one is a real room and the color of its walls.
  hero(s, page) {
    const rooms = page.photos.filter((p) => hex(p.tone)).slice(0, 5);
    const photos = s.photo ? [{ photo: s.photo, photo_description: s.photo_description }] : rooms;
    return `
<section class="room" id="${s.id}" data-room${when(rooms[0], ` style="${rooms[0] ? wall(rooms[0]) : ''}"`)}><div class="wrap">
  <div class="canvas">${photos.map((p, i) => `<div class="view"${when(i, ' hidden')}>${img(p.photo, p.photo_description, { sizes: '(max-width: 860px) 100vw, 52vw', eager: i === 0 })}</div>`).join('')}</div>
  <h1>${esc(s.heading)}</h1>
  <div class="say">${paragraphs(s.text)}${when(s.button_label && page.contactId, `<a class="button" href="#${page.contactId}">${esc(s.button_label)}</a>`)}</div>
  ${when(
    !s.photo && rooms.length > 1,
    `<fieldset class="cards-of-paint"><legend>${tx('Try a room')}</legend><div>${rooms.map((p, i) => `<label style="${wall(p)}"><input type="radio" name="room"${when(i === 0, ' checked')} data-wall="${p.tone}" data-on="${readableOn(p.tone)}"><span class="chip"></span><span class="tag">${esc(p.caption)}</span></label>`).join('')}</div></fieldset>`,
  )}
</div></section>`;
  },

  // Services hang like pictures on a wall. "Large" ones get the wide frames.
  services: (s, page) =>
    when(
      page.offered.length,
      `
<section class="wrap band" id="${s.id}">${intro(s)}
  <ul class="hang">${page.offered
    .map(
      (x) => `
    <li class="${esc(x.size || 'medium')}"><a ${opener(x, page)}><span class="frame">${img(x.photo, '', { sizes: '(max-width: 700px) 100vw, 45vw' })}</span><h3>${esc(x.name)}</h3><p>${esc(x.summary)}${when(priceLine(x), ` <b>${priceLine(x)}</b>`)}</p></a></li>`,
    )
    .join('')}
  </ul>
</section>`,
    ),

  offers: (s, page) => `
<section class="meet" id="${s.id}"><div class="wrap band">${intro(s)}
  <div class="ways">${(s.items ?? []).map((x) => `<div><h3>${esc(x.title)}</h3>${paragraphs(x.text)}${offerPrices(x)}${offerButtons(x, page)}</div>`).join('')}</div>
</div></section>`,

  gallery: (s, page) =>
    when(
      page.photos.length,
      `
<section class="wrap band" id="${s.id}">${intro(s)}<div class="salon">${page.photos.map((p) => enlarge(p, '(max-width: 700px) 50vw, 33vw')).join('')}</div></section>`,
    ),

  contact: (s, page) => `
<section class="contact" id="${s.id}"><div class="wrap contact-grid"><div class="contact-text"><h2>${esc(s.heading)}</h2>${paragraphs(s.text)}${companyDetails()}</div>${enquiryCard(s, page)}</div></section>`,
};
const enquiryCard = (s, page) => `<div class="form-card">${enquiryForm(s, page)}</div>`;
const jobs = { hero: (s) => `<section class="wrap jobs-opening"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}</section>`, contact: sections.contact };

export const build = () => buildService(brand, { frame, sections, jobs }, 'ProfessionalService');
