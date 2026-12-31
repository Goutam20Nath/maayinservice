// Words: the small texts that are the same on many pages, such as labels, buttons, messages and emails.
// Changes are kept in content/words.json as { part: { "standard text": "your text" } } and go live with Publish.
import { h } from './dom.js';
import { edit, show, typing } from './admin.js';
import { AREAS } from './areas.js';
import { schema } from './settings.js';

const FILE = 'content/words.json';
const list = fetch('/admin/words.json').then((r) => r.json());
const holes = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
let wanted = '';

/** What is wrong with a text, or nothing. {n} and the like are filled in by the website, so they have to stay. */
export function wrong(standard, text) {
  const need = holes(standard);
  const got = holes(text);
  const lost = need.filter((x) => !got.includes(x));
  if (lost.length) return `Not saved. Keep ${lost.join(' and ')} in the text. The website fills it in.`;
  const extra = got.filter((x) => !need.includes(x));
  return extra.length ? `Not saved. The website cannot fill in ${extra.join(' and ')} here.` : '';
}

export function wording({ id, docs }) {
  const place = h('div', { class: 'word-groups' });
  const main = h('main', { class: 'wrap' }, h('p', { role: 'status' }, 'Opening'));
  list.then((parts) => {
    const doc = docs[FILE];
    const title = h('div', { class: 'title' }, h('h1', {}, 'Words'));
    if (!doc) return main.replaceChildren(title, h('p', {}, 'This page is not on the website yet. Upload the latest website files to GitHub first.'));
    const part = parts.find((p) => p.id === id) ?? parts[0];
    const everywhere = (text) => parts.filter((p) => p.groups.some((g) => g.texts.includes(text)));
    const set = (where, text, value) => edit(() => {
      for (const p of where) {
        const own = (doc[p.id] ??= {});
        if (value && value !== text) own[text] = value;
        else delete own[text];
        if (!Object.keys(own).length) delete doc[p.id];
      }
    });

    const row = (p, text) => {
      const now = () => doc[p.id]?.[text];
      const problem = h('p', { class: 'error', role: 'alert', hidden: true });
      const more = h('p', { class: 'own small' });
      const box = h('textarea', { rows: 1, 'aria-label': `Your text for: ${text}`, value: now() ?? text, oninput: typing, onchange: () => {
        const value = box.value.trim();
        problem.textContent = value ? wrong(text, value) : '';
        problem.hidden = !problem.textContent;
        if (!problem.hidden) return edit(() => {});
        set([p], text, value);
        draw();
      } });
      const item = h('li', {}, h('p', {}, text), box, more, problem);
      function draw() {
        const own = now();
        box.value = own ?? text;
        item.classList.toggle('new', own !== undefined);
        const others = everywhere(text).filter((x) => x !== p && doc[x.id]?.[text] !== own);
        more.hidden = own === undefined;
        more.replaceChildren(
          ...(own === undefined
            ? []
            : [
                h('button', { class: 'plain', type: 'button', onclick: () => (set([p], text, ''), draw()) }, 'Use the standard text'),
                others.length ? h('button', { class: 'plain', type: 'button', onclick: () => (set(others, text, own), draw()) }, `Use mine for ${others.map((x) => x.name).join(', ')} too`) : '',
              ].filter(Boolean)),
        );
      }
      draw();
      return item;
    };
    const group = (name, p, texts) => texts.length > 0 && h('section', { class: 'form' }, h('h2', {}, name), h('ul', { class: 'words' }, texts.map((t) => row(p, t))));

    // Texts that are written on the other pages of the admin area are found here too.
    const elsewhere = h('div', {});
    async function look() {
      const q = wanted.trim().toLowerCase();
      if (!q) {
        elsewhere.replaceChildren();
        return place.replaceChildren(...part.groups.map((g) => group(g.name, part, g.texts)));
      }
      const fits = (p, t) => t.toLowerCase().includes(q) || doc[p.id]?.[t]?.toLowerCase().includes(q);
      const found = parts.map((p) => group(p.name, p, p.groups.flatMap((g) => g.texts).filter((t) => fits(p, t)))).filter(Boolean);
      const has = (v) => (typeof v === 'string' ? v.toLowerCase().includes(q) : v && typeof v === 'object' && Object.values(v).some(has));
      const links = [
        ...(await schema).filter((f) => has(docs[f.file])).map((f) => [`#settings/${f.name}`, `Settings, ${f.label}`]),
        ...Object.entries(AREAS).filter(([a]) => has(docs[`content/${a}-products.json`])).map(([a, x]) => [`#products/${a}`, `Products, ${x.name}`]),
      ];
      if (q !== wanted.trim().toLowerCase()) return;
      place.replaceChildren(...found);
      elsewhere.replaceChildren(
        links.length ? h('p', {}, 'Also written in: ', links.flatMap(([href, name], n) => [n ? '; ' : '', h('a', { href }, name)])) : '',
        !found.length && !links.length ? h('p', {}, 'Nothing found. Try one word of the text, exactly as it is on the website.') : '',
      );
    }
    main.replaceChildren(
      title,
      h('p', {}, 'Change any label, button, message or email of the website. Headings, descriptions and pictures of a page are under ', h('a', { href: '#settings' }, 'Settings'), ', and goods and services under ', h('a', { href: '#products' }, 'Products'), '.'),
      h('label', { class: 'field find-text' }, h('span', {}, 'Find a text'), h('input', { type: 'search', value: wanted, placeholder: 'Type a few words from the website', oninput: (e) => ((wanted = e.target.value), look()) })),
      elsewhere,
      h('nav', { class: 'tabs', 'aria-label': 'Part of the website' }, parts.map((p) => h('a', { href: `#words/${p.id}`, 'aria-current': p === part && !wanted && 'page', onclick: () => ((wanted = ''), location.hash === `#words/${p.id}` && show()) }, p.name))),
      h('p', { class: 'small' }, 'Next to each standard text is the box for yours. Empty a box to get the standard text back. Keep parts in braces, such as {name}: the website fills them in.'),
      place,
    );
    look();
  });
  return main;
}
