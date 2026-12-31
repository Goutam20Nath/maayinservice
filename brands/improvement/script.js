// Pointing at a part of the house marks its name, and the other way round.
document.querySelectorAll('[data-plan]').forEach((plan) => {
  const mark = (id) => plan.querySelectorAll('[data-zone]').forEach((e) => e.classList.toggle('on', e.dataset.zone === id));
  const from = (e) => e.target.closest?.('[data-zone]')?.dataset.zone;
  plan.addEventListener('pointerover', (e) => mark(from(e)));
  plan.addEventListener('pointerleave', () => mark());
  plan.addEventListener('focusin', (e) => mark(from(e)));
  plan.addEventListener('focusout', () => mark());
});
