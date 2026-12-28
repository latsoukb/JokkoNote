/** École : administration, emploi du temps, tablettes (SeNote : `supabase/ecole.sql`). La base décide de tous les droits. */
import { rpc } from './senote';

/* Administration d'une école */
/** { status: none|pending|approved|rejected, school, city, requests }. Base plus ancienne : aucun accès école. */
export const mySchool = () => rpc('my_school_access').catch((e) => {
  if (e.code === 'Could not find the function') return { status: 'none', requests: 0 };
  throw e;
});
export const askSchool = (school, city) => rpc('ask_school_admin', { p_school: school, p_city: city });
export const schoolDesk = () => rpc('school_desk');
export const saveGroup = (id, name, lessons) => rpc('school_save_group', { p_id: id, p_name: name, p_lessons: lessons });
export const archiveGroup = (id) => rpc('school_archive_group', { p_id: id });
export const addClosure = (from, to, label) => rpc('school_add_closure', { p_from: from, p_to: to, p_label: label });
export const removeClosure = (id) => rpc('school_remove_closure', { p_id: id });
export const detachClass = (id) => rpc('school_detach_class', { p_class: id });

/* Enseignant : relier sa classe à celle de l'école */
export const teacherSchools = () => rpc('teacher_schools');
export const linkClass = (syncId, group) => rpc('teacher_link_class', { p_sync_id: syncId, p_group: group || null });

/* Administrateur de SeNote */
export const adminSchools = () => rpc('admin_schools');
/** L'accord porte sur l'école lue à l'écran : la base refuse si la demande a changé. */
export const decideSchool = (r, approve) => rpc('admin_decide_school', { p_user: r.user_id, p_approve: approve, p_school: r.school, p_city: r.city, p_joins: r.joins || null });
export const revokeSchool = (user) => rpc('admin_revoke_school', { p_user: user });
export const newBatch = (label, quantity) => rpc('admin_new_batch', { p_label: label, p_quantity: quantity });
export const revokeBatch = (id) => rpc('admin_revoke_batch', { p_batch: id });
export const releaseTablet = (device) => rpc('admin_release_tablet', { p_device: device });
export const grantLifetime = (email) => rpc('admin_grant_lifetime', { p_email: email });

/* ── Horaire : calculs purs ── */
export const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** Les cours d'un jour (1 = lundi), dans l'ordre. */
export const lessonsOf = (lessons, day) => lessons.filter((l) => l.day === day).sort((a, b) => a.start.localeCompare(b.start));

/** Heures de blocage de ce jour : du premier cours au dernier, pauses comprises ; null sans cours. */
export const lockOf = (lessons, day) => {
  const list = lessonsOf(lessons, day);
  return list.length ? [list[0].start, list.reduce((m, l) => (l.end > m ? l.end : m), '')] : null;
};

/** Message si ces cours ne peuvent pas être enregistrés, sinon null. */
export const lessonError = ({ days, start, end, subject }, others) => {
  if (!subject.trim()) return 'Écris la matière.';
  if (!days.length) return 'Choisis au moins un jour.';
  if (!start || !end) return 'Choisis les heures de début et de fin.';
  if (end <= start) return 'La fin doit être après le début.';
  const clash = others.find((l) => days.includes(l.day) && l.start < end && start < l.end);
  return clash ? `${DAYS[clash.day - 1]}, il y a déjà ${clash.subject} de ${clash.start} à ${clash.end}.` : null;
};

/** « Lundi au vendredi », « Lundi, mercredi ». */
export const daysText = (days) => {
  const d = [...days].sort((a, b) => a - b);
  if (d.length > 2 && d[d.length - 1] - d[0] === d.length - 1) return `${DAYS[d[0] - 1]} au ${DAYS[d[d.length - 1] - 1].toLowerCase()}`;
  return d.map((x, i) => (i ? DAYS[x - 1].toLowerCase() : DAYS[x - 1])).join(', ');
};

/* ── QR de mise en service ── */
const EXTRA = 'android.app.extra.PROVISIONING_';
const APK = 'https://latsoukb.github.io/SeNote/SeNote-tablet.apk';
/** Empreinte du certificat qui signe SeNote : Android refuse toute autre application à cette adresse. */
export const SIGNATURE = 'CLzppo6s8it7ixqusF9KIEJ2ORrlOW54t1L4sfPN9G0';

/** Contenu du QR lu par une tablette neuve. Le Wi-Fi, facultatif, n'est jamais envoyé ni gardé : il n'est que dans le QR. */
export const provisioning = (token, wifi = {}) => JSON.stringify({
  [`${EXTRA}DEVICE_ADMIN_COMPONENT_NAME`]: 'com.senote.tablet/com.senote.tablet.SeNoteDeviceAdminReceiver',
  [`${EXTRA}DEVICE_ADMIN_SIGNATURE_CHECKSUM`]: SIGNATURE,
  [`${EXTRA}DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION`]: APK,
  [`${EXTRA}LEAVE_ALL_SYSTEM_APPS_ENABLED`]: true,
  [`${EXTRA}LOCALE`]: 'fr_FR',
  [`${EXTRA}TIME_ZONE`]: 'Africa/Dakar',
  ...(wifi.ssid?.trim() ? {
    [`${EXTRA}WIFI_SSID`]: wifi.ssid.trim(),
    [`${EXTRA}WIFI_SECURITY_TYPE`]: wifi.password ? 'WPA' : 'NONE',
    ...(wifi.password ? { [`${EXTRA}WIFI_PASSWORD`]: wifi.password } : {}),
  } : {}),
  [`${EXTRA}ADMIN_EXTRAS_BUNDLE`]: { senote_lot: token },
});
