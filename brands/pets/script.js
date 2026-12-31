// Choosing a pet turns the front page over to it. The choice is remembered in this browser.
const picks = document.querySelector('[data-picks]');
const pets = [...document.querySelectorAll('[data-pet]')];
if (picks) {
  const cards = [...picks.querySelectorAll('.card')];
  const title = picks.querySelector('[data-picks-title]');
  const all = picks.querySelector('[data-picks-all]');
  const before = { href: all.getAttribute('href'), text: all.textContent };
  const show = (pet, name) => {
    let left = 8;
    cards.forEach((c) => {
      const fits = pet ? c.dataset.groups.split(' ').includes(pet) && left > 0 : !c.classList.contains('extra');
      if (fits) left -= 1;
      c.classList.toggle('in', fits);
    });
    title.textContent = pet ? `For ${name.toLowerCase()}` : title.dataset.any;
    all.href = pet ? `${before.href}#for-${pet}` : before.href;
    all.textContent = pet ? `See everything for ${name.toLowerCase()}` : before.text;
  };
  picks.classList.add('live');
  show();
  pets.forEach((p) =>
    p.addEventListener('change', () => {
      show(p.value, p.closest('label').textContent.trim());
      try { localStorage.setItem('maayin-pet', p.value); } catch { /* storage is blocked */ }
    }),
  );
  let known = '';
  try { known = localStorage.getItem('maayin-pet') ?? ''; } catch { /* storage is blocked */ }
  const last = pets.find((p) => p.value === known);
  if (last) {
    last.checked = true;
    show(last.value, last.closest('label').textContent.trim());
  }
}

// The size finder: the tape goes round the chest, the dog grows, the size follows.
const finder = document.querySelector('[data-finder]');
if (finder) {
  const guide = JSON.parse(finder.querySelector('[data-guide]').textContent);
  const range = finder.querySelector('input');
  const body = finder.querySelector('.body');
  const draw = () => {
    const n = Number(range.value);
    const g = guide.find((x) => n <= x.to) ?? guide.at(-1);
    const share = (n - range.min) / (range.max - range.min);
    body.style.scale = 0.42 + share * 0.58;
    finder.querySelector('[data-inches]').textContent = `${n} inches`;
    finder.querySelector('[data-size]').textContent = `Size ${g.size}`;
    finder.querySelector('[data-like]').textContent = `Back ${g.back}, such as a ${g.like}`;
  };
  range.addEventListener('input', draw);
  finder.hidden = false;
  draw();
}
