import { daysText, lessonError, lockOf, provisioning } from './ecole';

const L = (day, start, end, subject = 'Maths') => ({ day, start, end, subject, room: '' });

test('blocage : du premier cours au dernier, quel que soit l’ordre de saisie', () => {
  const lessons = [L(1, '15:00', '17:00'), L(1, '08:00', '10:00'), L(2, '09:00', '10:00')];
  expect(lockOf(lessons, 1)).toEqual(['08:00', '17:00']);
  expect(lockOf(lessons, 3)).toBeNull();
});

test('saisie : heures, jours et chevauchements', () => {
  const form = { days: [1], start: '08:00', end: '10:00', subject: 'SVT' };
  expect(lessonError(form, [])).toBeNull();
  expect(lessonError({ ...form, subject: ' ' }, [])).toMatch(/matière/);
  expect(lessonError({ ...form, days: [] }, [])).toMatch(/jour/);
  expect(lessonError({ ...form, end: '08:00' }, [])).toMatch(/après/);
  expect(lessonError(form, [L(1, '09:00', '11:00')])).toBe('Lundi, il y a déjà Maths de 09:00 à 11:00.');
  expect(lessonError(form, [L(1, '10:00', '11:00'), L(2, '08:00', '10:00')])).toBeNull();
  expect(daysText([1, 2, 3, 4, 5])).toBe('Lundi au vendredi');
  expect(daysText([3, 1])).toBe('Lundi, mercredi');
});

test('QR : SeNote signée, le lot, et le Wi-Fi seulement s’il est donné', () => {
  const plain = JSON.parse(provisioning('jeton'));
  expect(plain['android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE']).toEqual({ senote_lot: 'jeton' });
  expect(plain['android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM']).toMatch(/^[\w-]{43}$/);
  expect(Object.keys(plain).join()).not.toMatch(/WIFI/);
  const wifi = JSON.parse(provisioning('j', { ssid: ' École ', password: 'secret' }));
  expect(wifi['android.app.extra.PROVISIONING_WIFI_SSID']).toBe('École');
  expect(wifi['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE']).toBe('WPA');
  expect(JSON.parse(provisioning('j', { ssid: 'Libre' }))['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE']).toBe('NONE');
});
