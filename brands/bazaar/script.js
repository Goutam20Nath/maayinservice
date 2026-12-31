// The menu closes once it has taken you somewhere, also when that is on the same page.
const menu = document.getElementById('menu');
menu.querySelectorAll('a').forEach((a) =>
  a.addEventListener('click', () => {
    menu.hidePopover?.();
    if (a.pathname === location.pathname) scrollTo({ top: 0 });
  }),
);
