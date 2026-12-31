export const AREAS = {
  improvement: { name: 'Home improvement', kind: 'services', url: '/home-improvement/' },
  interior: { name: 'Home interior', kind: 'services', url: '/home-interior/' },
  baby: { name: 'Baby', kind: 'shop', url: '/baby/' },
  bazaar: { name: 'Bazaar', kind: 'shop', url: '/bazaar/' },
  pets: { name: 'Pets', kind: 'shop', url: '/pets/' },
};
export const TASKS = {
  orders: { name: 'Orders, stock and reviews', hint: 'For the shops. Includes customer addresses and sales figures.', kind: 'shop' },
  products: { name: 'Products, services and prices', hint: 'Change pictures, texts and prices, and publish them.' },
  tickets: { name: 'Tickets', hint: 'Requests and appointments for home improvement and interior.', kind: 'services' },
  invoices: { name: 'Invoices', hint: 'Includes customer details and what was paid.' },
};

/** Who is signed in. The server checks every request again; this only decides what to show. */
export const me = { user: null };
export const can = (task, area) => !!me.user && Object.hasOwn(AREAS, area ?? '') && (me.user.owner || (me.user.tasks.includes(task) && me.user.areas.includes(area)));
/** The businesses someone may use for a task, as [id, business]. */
export const mine = (task) => Object.entries(AREAS).filter(([id, a]) => (!TASKS[task].kind || a.kind === TASKS[task].kind) && can(task, id));
