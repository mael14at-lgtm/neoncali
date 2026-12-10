// Rappels pour noter ses séances.
// 1) Rappel dans l'app + notification quand l'app est ouverte après l'heure choisie sans séance notée.
// 2) Rappel calendrier (.ics) récurrent : fiable sur iPhone même app fermée, une alarme par jour choisi.
const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function reminderDue(profile, workouts, now = new Date()) {
  const r = profile?.reminder;
  if (!r?.enabled) return false;
  if (!r.days.includes(now.getDay())) return false;
  const [h, m] = r.time.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return false;
  return !workouts.some((w) => w.date === todayISO());
}

export async function askPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export async function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'cx-reminder' };
  if (reg) reg.showNotification(title, opts); else new Notification(title, opts);
}

let timer;
// Programme une notification pour aujourd'hui si l'app reste ouverte jusqu'à l'heure du rappel.
export function scheduleToday(profile, hasLoggedToday) {
  clearTimeout(timer);
  const r = profile?.reminder;
  if (!r?.enabled || hasLoggedToday() || !r.days.includes(new Date().getDay())) return;
  const [h, m] = r.time.split(':').map(Number);
  const t = new Date(); t.setHours(h, m, 0, 0);
  const ms = t - Date.now();
  if (ms > 0 && ms < 864e5) timer = setTimeout(() => { if (!hasLoggedToday()) notify('Séance du jour 💪', "N'oublie pas de noter ton entraînement."); }, ms);
}

export function downloadICS(reminder, appUrl) {
  const [h, m] = reminder.time.split(':');
  const start = new Date(); start.setHours(+h, +m, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  const dt = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}T${pad(h)}${pad(m)}00`;
  const end = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}T${pad(h)}${pad(+m + 10 > 59 ? 59 : +m + 10)}00`;
  const days = reminder.days.map((d) => DAY_CODES[d]).join(',');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeonCali//FR', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:neoncali-reminder-${Date.now()}@neoncali`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${dt}`, `DTEND:${end}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${days}`,
    'SUMMARY:💪 Noter ma séance (NeonCali)',
    `DESCRIPTION:Ouvre l'app et note ton entraînement : ${appUrl}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Noter ma séance', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'rappel-neoncali.ics';
  a.click();
}
