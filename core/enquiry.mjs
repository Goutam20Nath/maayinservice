// The parts of a service business: its sections, services, pop-ups and the enquiry form.
// The form's field names are what the admin area, the emails and the tracking page read, so keep them.
import { read, settings, esc, when, paragraphs, link, telHref, img, root, tx } from './site.mjs';
import { slug } from '../catalogue.mjs';

const allServices = (read('services').services ?? []).filter((s) => s.name && s.visible !== false);
for (const [i, s] of allServices.entries()) s.id = `service-${i + 1}-${slug(s.name)}`;
const allPhotos = (read('gallery').photos ?? []).filter((p) => p.photo);

/** One page with sections, such as the front of Home Improvement or its "Work with us" page. */
export function openPage(side, content, { form, jobs, parent = false } = {}) {
  const sections = (content.sections ?? []).filter((s) => s.visible !== false).map((s) => ({ ...s }));
  const used = new Set();
  for (const s of sections) {
    const base = s.type === 'contact' ? 'enquiry' : slug(s.menu_label || s.heading || s.type);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    s.id = id;
  }
  const services = allServices.filter((s) => s.kind === side || (s.kind === 'form' && !parent));
  return {
    content,
    sections,
    services,
    offered: services.filter((s) => s.kind !== 'form'),
    photos: allPhotos.filter((p) => !p.page || p.page === 'both' || p.page === side),
    contactId: sections.find((s) => s.type === 'contact')?.id,
    menu: sections.filter((s) => s.menu_label),
    form,
    jobs,
    jobsUrl: `${root(side)}/work-with-us/`,
    parent,
  };
}

/** Draws every section with the business's own templates, or a plain one if it has none for that type. */
export function drawSections(page, templates) {
  return page.sections
    .map((s, at) => {
      const draw = templates[s.type] ?? plain[s.type];
      if (draw) return draw(s, page, at);
      console.warn(`Skipped a section with an unknown type: ${s.type}`);
      return '';
    })
    .join('');
}

export const intro = (s) => when(s.heading || s.text, `<div class="intro">${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}</div>`);
/** Makes a link open the pop-up of a service. Without JavaScript it goes to the form. */
export const opener = (x, page) => `href="#${page.contactId ?? 'main'}" data-open="${x.id}"`;
export const priceLine = (x) => esc([x.price, x.highlight].filter(Boolean).join('. '));

/** The buttons of one way to meet: a consultation, a visit or an online payment. */
export function offerButtons(x, page) {
  const service = page.services.find((v) => v.name === x.form_choice);
  const href = x.button_link ? link(x.button_link) : `#${page.contactId ?? ''}`;
  return `${when(x.button_label, `<a class="button" href="${esc(href)}"${when(page.contactId && !x.button_link && x.form_choice, service ? ` data-pick="${service.id}"` : ` data-answer="${esc(x.form_choice)}"`)}>${esc(x.button_label)}</a>`)}
      ${when(/^https:\/\//.test(x.pay_link ?? ''), `<a class="button pay" href="${esc(x.pay_link)}">${esc(x.pay_label || tx.raw('Pay online'))}</a>`)}`;
}
export const offerPrices = (x) => when(x.prices?.length, `<dl>${(x.prices ?? []).map((p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.price)}</dd></div>`).join('')}</dl>`);

/** A gallery photo that opens large. */
export const enlarge = (p, sizes) => `<figure><button type="button" data-photo="${esc(p.photo)}" aria-label="${tx('Enlarge photo: {photo}', { photo: p.photo_description || p.caption || tx.raw('gallery photo') })}">${img(p.photo, p.photo_description, { sizes })}</button>${when(p.caption, `<figcaption>${esc(p.caption)}</figcaption>`)}</figure>`;

/* ---------- sections most businesses draw the same way ---------- */

export const plain = {
  steps: (s) => `
<section class="wrap band" id="${s.id}">${intro(s)}<ol class="steps">${(s.items ?? []).map((x) => `<li><h3>${esc(x.title)}</h3>${paragraphs(x.text)}</li>`).join('')}</ol></section>`,

  reviews: (s) => `
<section class="wrap band" id="${s.id}">${intro(s)}<div class="quotes">${(s.items ?? [])
    .map((x) => `<figure><blockquote>${paragraphs(x.quote)}</blockquote><figcaption>${esc(x.name)}${when(x.detail, `<span>${esc(x.detail)}</span>`)}</figcaption></figure>`)
    .join('')}</div></section>`,

  faq: (s) => `
<section class="wrap band" id="${s.id}">${intro(s)}<div class="faq">${(s.items ?? []).map((x) => `<details><summary>${esc(x.question)}</summary>${paragraphs(x.answer)}</details>`).join('')}</div></section>`,

  text_photo: (s, page) => `
<section class="wrap band split${s.photo_side === 'left' ? ' photo-left' : ''}${s.photo ? '' : ' no-photo'}" id="${s.id}">
  <div>${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}${when(s.button_label, `<a class="button" href="${esc(s.button_link ? link(s.button_link) : `#${page.contactId ?? ''}`)}">${esc(s.button_label)}</a>`)}</div>
  ${when(s.photo, `<div class="split-photo">${img(s.photo, s.photo_description, { sizes: '(max-width: 760px) 100vw, 50vw' })}</div>`)}
</section>`,

  work_with_us: (s, page) =>
    when(
      page.jobs,
      `
<section class="wrap band join" id="${s.id}"><div>${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}</div><a class="button quiet" href="${page.jobsUrl}">${esc(s.button_label || tx.raw('Work with us'))}</a></section>`,
    ),

  hero: (s) => `
<section class="wrap band plain-hero" id="${s.id}"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}</section>`,

  contact: (s, page) => `
<section class="contact" id="${s.id}"><div class="wrap contact-grid"><div class="contact-text"><h2>${esc(s.heading)}</h2>${paragraphs(s.text)}${companyDetails()}</div><div class="form-card">${enquiryForm(s, page)}</div></div></section>`,
};

export function companyDetails() {
  const lines = (v) => esc(v).replace(/\n/g, '<br>');
  const details = [
    settings.phone && [tx('Phone'), `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`],
    settings.email && [tx('Email'), `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`],
    settings.address && [tx('Address'), lines(settings.address)],
    settings.service_area && [tx('Areas covered'), lines(settings.service_area)],
    settings.registration && [tx('PA contractor registration'), esc(settings.registration)],
    settings.hours && [tx('Hours'), lines(settings.hours)],
  ].filter(Boolean);
  return when(details.length, `<dl>${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`);
}

export function enquiryForm(s, page) {
  const limit = Number(s.message_limit) > 0 ? Math.floor(Number(s.message_limit)) : 500;
  const extra = (q, i) => {
    if (!q.label) return '';
    const id = `extra-${i}`;
    const attrs = `id="${id}" name="${esc(q.label)}"${q.required ? ' required' : ''}`;
    const field =
      q.kind === 'long'
        ? `<textarea ${attrs} rows="4"></textarea>`
        : q.kind === 'choice'
          ? `<select ${attrs}><option value="">${tx('Choose one')}</option>${(q.choices ?? []).map((c) => `<option>${esc(c)}</option>`).join('')}</select>`
          : `<input ${attrs} type="${q.kind === 'date' ? 'date' : 'text'}">`;
    return `<div class="field"><label for="${id}">${esc(q.label)}${q.required ? '' : ` ${tx('(optional)')}`}</label>${field}</div>`;
  };
  const uploads = (s.uploads ?? []).filter((u) => u.label);
  const upload = (u, i) => {
    const types = u.kind === 'document' ? '.pdf,.doc,.docx,.jpg,.jpeg,.png' : '.pdf,.jpg,.jpeg,.png,.webp,.heic';
    return `<div class="field upload"><label for="upload-${i}">${esc(u.label)}${u.required ? '' : ` ${tx('(optional)')}`}</label>
          <div><input id="upload-${i}" name="${esc(u.label)}" type="file" accept="${types}"${u.required ? ' required' : ''} aria-describedby="uploads-note uploads-error"><button type="button" class="remove" aria-label="${tx('Remove {name}', { name: u.label })}" hidden>${tx('Remove')}</button></div></div>`;
  };
  return `
      <form name="${page.form}" class="enquiry-form" method="POST"${when(uploads.length, ' enctype="multipart/form-data"')} action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
        <input type="hidden" name="form-name" value="${page.form}">
        <input type="hidden" name="subject" value="${esc(s.email_subject || 'New website enquiry')}">
        <input type="hidden" name="services">
        ${when(!page.parent, '<input type="hidden" name="tracking">')}
        <p hidden><label>${tx('Leave this empty')} <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
        <div class="field"><label for="name">${tx('Name')}</label><input id="name" name="name" autocomplete="name" required aria-describedby="name-error"><p class="error" id="name-error" hidden></p></div>
        <div class="pair">
          <div class="field"><label for="phone">${tx('Phone')}</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="${tx('(215) 555-0123')}" required aria-describedby="phone-error" pattern="[0-9+\\(\\).\\-\\s]{10,20}" title="${tx('A 10-digit US phone number')}"><p class="error" id="phone-error" hidden></p></div>
          <div class="field"><label for="email">${tx('Email')}</label><input id="email" name="email" type="email" autocomplete="email" placeholder="${tx('name@example.com')}" required aria-describedby="email-error" pattern="[^\\s@]+@[^\\s@]+\\.[A-Za-z]{2,}" title="${tx('An email address such as name@example.com')}"><p class="error" id="email-error" hidden></p></div>
        </div>
        <fieldset aria-describedby="services-error">
          <legend>${esc(s.services_label || tx.raw('Services required'))}</legend>
          <div class="choices">${page.services.map((x) => `<label><input type="checkbox" name="services[]" value="${esc(x.name)}" data-for="${x.id}"><span>${esc(x.name)}</span></label>`).join('')}</div>
          <p class="error" id="services-error" hidden>${esc(s.services_error || tx.raw('Choose at least one service.'))}</p>
        </fieldset>
        ${when(
          s.message_label,
          `<div class="field"><label for="message">${esc(s.message_label)} ${tx('(optional)')}</label><textarea id="message" name="message" rows="5" maxlength="${limit}" aria-describedby="message-count"></textarea><p class="count" id="message-count">${tx('Up to {limit} characters', { limit })}</p></div>`,
        )}
        ${(s.extra_questions ?? []).map(extra).join('')}
        ${when(
          uploads.length,
          `<div class="uploads">${uploads.map(upload).join('')}
          <p class="count" id="uploads-note">${tx('PDF, Word or photos, one file per box, up to 7 MB altogether. Large photos are made smaller for you.')}</p>
          <p class="error" id="uploads-error" role="alert" hidden></p></div>`,
        )}
        <button class="button" type="submit">${esc(s.button_label || tx.raw('Send enquiry'))}</button>
        <p class="error" id="form-error" role="alert" hidden>${settings.phone ? tx('Your details were not sent. Check your connection and try again, or call {phone}.', { phone: settings.phone }) : tx('Your details were not sent. Check your connection and try again.')}</p>
      </form>
      <div class="sent" tabindex="-1" hidden>
        <h3>${esc(s.success_heading || tx.raw('Enquiry sent'))}</h3>
        ${paragraphs(s.success_text)}
        ${when(!page.parent, `<div data-track hidden><p>${process.env.RESEND_API_KEY ? `${tx('We are also emailing you a confirmation.')} ` : ''}${tx('You can follow the progress of your request on your own page. Save the link, because it is only for you.')}</p><a class="button" href="/track/">${tx('See my request')}</a></div>`)}
      </div>`;
}

/** The pop-up of every service, and the one that shows a photo large. */
export const dialogs = (page) => `${page.sections.some((s) => s.type === 'services') ? page.offered.map((x) => dialog(x, page)).join('') : ''}
<dialog class="photo-dialog" aria-label="${tx('Photo')}"><img alt=""><button class="close" type="button" data-close aria-label="${tx('Close')}">&times;</button></dialog>
<script src="/script.js" defer></script>`;
const dialog = (x, page) => `
<dialog class="service-dialog" id="${x.id}" aria-labelledby="${x.id}-title">
  ${when(x.photo, `<div class="dialog-photo">${img(x.photo, x.photo_description, { sizes: '(max-width: 760px) 100vw, 460px' })}</div>`)}
  <div class="dialog-text">
    <h2 id="${x.id}-title">${esc(x.name)}</h2>
    ${when(x.price, `<p><strong>${esc(x.price)}</strong></p>`)}
    ${paragraphs(x.details || x.summary)}
    ${when(x.includes?.length, `<ul${x.includes?.length > 6 ? ' class="long"' : ''}>${(x.includes ?? []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`)}
    ${when(page.contactId, `<a class="button" href="#${page.contactId}" data-pick="${x.id}">${tx('Add to enquiry')}</a>`)}
  </div>
  <button class="close" type="button" data-close aria-label="${tx('Close')}">&times;</button>
</dialog>`;
