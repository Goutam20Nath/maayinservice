// The stages of a job, in order. Used by the admin page, the customer's progress page and the emails.
// "text" is what the customer reads. Change the wording freely, but keep each id.
const received = { id: 'received', name: 'Request received', text: 'We have your request and will contact you to arrange the next step.' };
const done = { id: 'done', name: 'Completed', text: 'The work is finished. Thank you for choosing Maayin.' };
export const STAGES = {
  improvement: [
    received,
    { id: 'visit', name: 'Appointment', text: 'We meet to look at the job and take measurements.' },
    { id: 'estimate', name: 'Estimate', text: 'We are preparing your estimate, or waiting for your answer to it.' },
    { id: 'scheduled', name: 'Work scheduled', text: 'Your job is on our calendar.' },
    { id: 'working', name: 'Work in progress', text: 'We are working on your job.' },
    done,
  ],
  interior: [
    received,
    { id: 'visit', name: 'Consultation', text: 'We meet online or at your home to talk about your space.' },
    { id: 'design', name: 'Design in progress', text: 'We are working on your design.' },
    { id: 'review', name: 'Your review', text: 'Your design is ready to look at. Tell us what you would like to change.' },
    done,
  ],
};
export const CANCELLED = { id: 'cancelled', name: 'Cancelled', text: 'This request is closed. Contact us if you would like to open it again.' };
export const stageOf = (business, id) => (id === 'cancelled' ? CANCELLED : (STAGES[business] ?? []).find((s) => s.id === id));
export const isOpen = (ticket) => ticket.stage !== 'done' && ticket.stage !== 'cancelled';
export const WHERE = { home: 'At your address', online: 'Online', phone: 'By phone', office: 'At our office' };

/** "Tuesday, January 5, 2027 at 2:30 PM". Dates and times are kept as typed, in local time. */
export function when(a) {
  if (!a?.date) return '';
  const [y, m, d] = a.date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  if (!a.time) return day;
  const [h, min] = a.time.split(':').map(Number);
  return `${day} at ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
