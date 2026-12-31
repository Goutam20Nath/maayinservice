// Small helpers for building the page. Text is always set as text, never as HTML.
import { words } from '/words.js';

const tx = words('messages');

export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else if (key === 'checked') node.checked = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(3).filter((c) => c !== undefined && c !== null && c !== false && c !== ''));
  return node;
}
export const money = (n) => (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const readMoney = (v) => {
  const n = Number(String(v).replace(/[$,\s]/g, ''));
  return String(v).trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));

let timer;
export function say(message, bad = false) {
  document.querySelector('.say')?.remove();
  document.body.append(h('p', { class: `say${bad ? ' bad' : ''}`, role: bad ? 'alert' : 'status' }, message));
  clearTimeout(timer);
  timer = setTimeout(() => document.querySelector('.say')?.remove(), bad ? 12000 : 5000);
}

export function confirmBox(question, action, detail) {
  return new Promise((resolve) => {
    const box = h(
      'dialog',
      { class: 'confirm' },
      h('h2', {}, question),
      detail && h('p', {}, detail),
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', onclick: () => box.close('yes') }, action), h('button', { type: 'button', onclick: () => box.close() }, tx('Cancel'))),
    );
    box.addEventListener('close', () => {
      resolve(box.returnValue === 'yes');
      box.remove();
    });
    document.body.append(box);
    box.showModal();
  });
}

/** Shrinks a photo in the browser and turns it into a JPEG. clear: a logo or drawing may keep its clear background, as a PNG. */
export async function shrink(file, clear = false) {
  let picture;
  try {
    picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
  const scale = Math.min(1, (clear ? 1200 : 1600) / Math.max(picture.width, picture.height));
  const canvas = h('canvas', { width: Math.max(1, Math.round(picture.width * scale)), height: Math.max(1, Math.round(picture.height * scale)) });
  const pen = canvas.getContext('2d');
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  if (clear && pen.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v < 250)) return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  pen.globalCompositeOperation = 'destination-over'; // white behind everything that is clear
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
}

/** Saves rows as a spreadsheet file. Numbers are amounts of money, unless given as { plain }. */
export function download(name, rows) {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const cell = (v) => (typeof v === 'number' ? v.toFixed(2) : typeof v?.plain === 'number' ? String(v.plain) : `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`);
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  h('a', { href: url, download: `${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
