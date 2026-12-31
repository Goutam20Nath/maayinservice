// The sun follows you through the day, and the sky changes with it.
const day = document.querySelector('[data-day]');
const moments = [...day.querySelectorAll('[data-moment]')];
const links = [...day.querySelectorAll('.dial a')];
const sun = day.querySelector('.sun');
function now() {
  const middle = innerHeight * 0.45;
  let at = 0;
  moments.forEach((m, i) => { if (m.getBoundingClientRect().top < middle) at = i; });
  if (day.dataset.now === String(at)) return;
  day.dataset.now = at;
  const share = moments.length > 1 ? at / (moments.length - 1) : 0;
  sun.style.rotate = `${share * 180}deg`;
  day.classList.toggle('dusk', share > 0.7);
  links.forEach((a, i) => (i === at ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}
let waiting = false;
addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; now(); });
}, { passive: true });
now();
