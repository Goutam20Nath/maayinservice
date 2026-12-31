// Choosing a paint card hangs that room's photo and paints the page in its wall color.
const room = document.querySelector('[data-room]');
const views = [...room.querySelectorAll('.view')];
room.querySelectorAll('[data-wall]').forEach((card, n) =>
  card.addEventListener('change', () => {
    room.style.setProperty('--wall', card.dataset.wall);
    room.style.setProperty('--on-wall', card.dataset.on);
    views.forEach((v, i) => (v.hidden = i !== n));
  }),
);
// The menu closes when it has taken you somewhere on this page.
document.querySelectorAll('#rooms a[href^="#"]').forEach((a) => a.addEventListener('click', () => document.getElementById('rooms').hidePopover?.()));
