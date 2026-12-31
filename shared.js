// Words and small pieces used by the vendor area and by the admin page.
import { h, money } from '/admin/dom.js';

export const WHERE = { inside: 'Inside', outside: 'Outside', both: 'Inside and outside' };
export const MATERIALS = { vendor: 'You supply the materials', us: 'We supply the materials', either: 'You can include materials or not' };
export const PAYS = { client: 'The client', us: 'We do', vendor: 'The vendor', other: 'Someone else' };
export const INCLUDES = { all: 'All materials included', some: 'Some materials included', none: 'No materials included' };
export const nice = (date, year = true) => (date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) }) : '');
export const stamp = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
export const file = (id) => `/api/vendor-file?id=${id}`;

/** Everything about the work, for vendors and for the owner. */
export function facts(j, forUs) {
  const rows = [
    ['Area', j.area],
    ['Property', j.property],
    ['Inside or outside', WHERE[j.where]],
    ['Rooms', j.rooms],
    ['Size', j.size],
    ['Floors', j.floors],
    ...j.details.map((d) => [d.label, d.value]),
    ['Materials', forUs ? { vendor: 'Vendor supplies them', us: 'We supply them', either: 'Vendor may include them or not' }[j.materials] : MATERIALS[j.materials]],
    ['Who pays for materials', j.pays === 'other' ? j.paysOther : j.pays === 'us' ? (forUs ? 'We do' : 'Maayin') : j.pays === 'vendor' ? (forUs ? 'The vendor' : 'You do. Include them in your price.') : PAYS[j.pays]],
    ['Preferred start', nice(j.start)],
    ['Finished by', nice(j.finish)],
    ['Seeing the place', j.visit],
  ].filter(([, v]) => v);
  return [
    h('p', { class: 'long' }, j.description),
    h('dl', { class: 'facts-list' }, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { class: 'long' }, v)))),
    j.photos.length > 0 && h('div', { class: 'shots' }, j.photos.map((id, n) => h('a', { href: file(id), target: '_blank', rel: 'noopener' }, h('img', { src: file(id), alt: `Photo ${n + 1} of the job`, loading: 'lazy' })))),
  ];
}
export const quoteFacts = (q) =>
  h(
    'dl',
    { class: 'facts-list' },
    [
      ...(q.goods
        ? [['Goods', money(q.materials)], ['Delivery', q.labor ? money(q.labor) : 'Free or none'], ['Delivered in', days(q.days)]]
        : [['Labor', money(q.labor)], ['Materials', q.includes === 'none' ? 'Not included' : `${money(q.materials)}. ${INCLUDES[q.includes]}.`], ['Time needed', days(q.days)], ['Can start', nice(q.start)], ['People on the job', q.crew || '']]),
      ['Included', q.included],
      ['Not included', q.excluded],
      ['Warranty', q.warranty],
      ['Price is valid until', nice(q.validUntil)],
      ['Note', q.note],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { class: 'long' }, String(v)))),
    q.file && h('div', {}, h('dt', {}, 'File'), h('dd', {}, h('a', { href: file(q.file) }, q.fileName || 'Download'))),
  );
