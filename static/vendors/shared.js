// Words and small pieces used by the vendor area and by the admin page.
import { h, money } from '/admin/dom.js';
import { site, words } from '/words.js';

const tx = words('vendors');

export const WHERE = { inside: tx('Inside'), outside: tx('Outside'), both: tx('Inside and outside') };
export const MATERIALS = { vendor: tx('You supply the materials'), us: tx('We supply the materials'), either: tx('You can include materials or not') };
export const PAYS = { client: tx('The client'), us: tx('We do'), vendor: tx('The vendor'), other: tx('Someone else') };
export const INCLUDES = { all: tx('All materials included'), some: tx('Some materials included'), none: tx('No materials included') };
export const nice = (date, year = true) => (date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) }) : '');
export const stamp = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const days = (n) => (n === 1 ? tx('{n} day', { n }) : tx('{n} days', { n }));
export const file = (id) => `/api/vendor-file?id=${id}`;

/** Everything about the work, for vendors and for the owner. */
export function facts(j, forUs) {
  const rows = [
    [tx('Area'), j.area],
    [tx('Property'), j.property],
    [tx('Inside or outside'), WHERE[j.where]],
    [tx('Rooms'), j.rooms],
    [tx('Size'), j.size],
    [tx('Floors'), j.floors],
    ...j.details.map((d) => [d.label, d.value]),
    [tx('Materials'), forUs ? { vendor: tx('Vendor supplies them'), us: tx('We supply them'), either: tx('Vendor may include them or not') }[j.materials] : MATERIALS[j.materials]],
    [tx('Who pays for materials'), j.pays === 'other' ? j.paysOther : j.pays === 'us' ? (forUs ? tx('We do') : site.company) : j.pays === 'vendor' ? (forUs ? tx('The vendor') : tx('You do. Include them in your price.')) : PAYS[j.pays]],
    [tx('Preferred start'), nice(j.start)],
    [tx('Finished by'), nice(j.finish)],
    [tx('Seeing the place'), j.visit],
  ].filter(([, v]) => v);
  return [
    h('p', { class: 'long' }, j.description),
    h('dl', { class: 'facts-list' }, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { class: 'long' }, v)))),
    j.photos.length > 0 && h('div', { class: 'shots' }, j.photos.map((id, n) => h('a', { href: file(id), target: '_blank', rel: 'noopener' }, h('img', { src: file(id), alt: tx('Photo {n} of the job', { n: n + 1 }), loading: 'lazy' })))),
  ];
}
export const quoteFacts = (q) =>
  h(
    'dl',
    { class: 'facts-list' },
    [
      ...(q.goods
        ? [[tx('Goods'), money(q.materials)], [tx('Delivery'), q.labor ? money(q.labor) : tx('Free or none')], [tx('Delivered in'), days(q.days)]]
        : [[tx('Labor'), money(q.labor)], [tx('Materials'), q.includes === 'none' ? tx('Not included') : `${money(q.materials)}. ${INCLUDES[q.includes]}.`], [tx('Time needed'), days(q.days)], [tx('Can start'), nice(q.start)], [tx('People on the job'), q.crew || '']]),
      [tx('Included'), q.included],
      [tx('Not included'), q.excluded],
      [tx('Warranty'), q.warranty],
      [tx('Price is valid until'), nice(q.validUntil)],
      [tx('Note'), q.note],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { class: 'long' }, String(v)))),
    q.file && h('div', {}, h('dt', {}, tx('File')), h('dd', {}, h('a', { href: file(q.file) }, q.fileName || tx('Download')))),
  );
