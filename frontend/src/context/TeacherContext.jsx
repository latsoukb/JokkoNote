import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as db from '../lib/senote';
import * as sync from '../lib/classSync';
import { disablePush, syncPush } from '../lib/push';
import * as classesApi from '../lib/classes';
import { watchClass } from '../lib/live';
import { askSchool, mySchool } from '../lib/ecole';
import { human } from '../lib/errors';

const SESSION_KEY = 'jokko-teacher-session';
const TeacherContext = createContext(null);

const stored = () => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    return kept?.google ? kept : null; // les anciens comptes à identifiant n'existent plus
  } catch {
    return null;
  }
};

/** Qui est connecté : un compte Google validé par la base, enseignant, administration d'une école, ou les deux. */
export const TeacherProvider = ({ children }) => {
  const [teacher, setTeacher] = useState(stored);
  const [admin, setAdmin] = useState(null); // null : pas administrateur ; sinon le nombre de demandes d'accès
  // { status: 'checking' | 'out' | 'ask' | 'pending' | 'rejected' | 'error', kind: 'teacher' | 'school', email }
  const [gate, setGate] = useState({ status: stored() ? 'out' : 'checking' });
  const [classes, setClasses] = useState([]);
  const [archived, setArchived] = useState([]);
  const [schools, setSchools] = useState([]); // écoles inscrites, pour relier une classe à son horaire
  const [messaging, setMessaging] = useState(true);
  const [classError, setClassError] = useState('');
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [devoirs, setDevoirs] = useState(null);
  const [devoirsError, setDevoirsError] = useState('');
  const [pulse, setPulse] = useState(0); // change à chaque relecture : copies et messages ouverts se relisent aussi

  const enter = useCallback((t) => {
    setTeacher(t);
    if (t) sessionStorage.setItem(SESSION_KEY, JSON.stringify(t));
    else sessionStorage.removeItem(SESSION_KEY);
  }, []);

  /** Demande à la base ce que ce compte Google a le droit de faire. */
  const check = useCallback(async () => {
    try {
      const session = await db.freshGoogleSession();
      if (!session) {
        enter(null);
        setGate({ status: 'out' });
        return;
      }
      sync.setAuthToken(session.access_token);
      const [me, school] = await Promise.all([db.myAccount(), mySchool()]);
      setAdmin(me.admin ? (me.requests || 0) + (school.requests || 0) : null);
      const name = await db.displayName().catch(() => null);
      if (me.teacher === 'approved' || me.admin || school.status === 'approved') {
        enter({
          id: `sb-${me.user_id}`, displayName: name || session.name, email: session.email, photo: session.photo,
          google: true, approved: me.teacher === 'approved', pending: me.teacher === 'pending', school,
        });
        return;
      }
      enter(null);
      const kind = me.teacher === 'pending' || (me.teacher === 'rejected' && school.status !== 'pending') ? 'teacher' : 'school';
      const status = kind === 'teacher' ? me.teacher : school.status === 'none' ? 'ask' : school.status;
      setGate({ status, kind, school: school.school, both: me.teacher === 'pending' && school.status === 'pending', email: session.email, name: name || session.name, photo: session.photo });
    } catch (e) {
      if (e?.code !== 'session') setGate({ status: 'error', message: human(e) }); // sinon : écran de connexion, ci-dessous
    }
  }, [enter]);

  const leave = useCallback((message) => {
    sync.setAuthToken('');
    enter(null);
    setGate({ status: 'out', message });
    setClasses([]);
    setArchived([]);
    setDevoirs(null);
    setAdmin(null);
    setLoadingClasses(true);
  }, [enter]);

  // Session terminée ailleurs : retour à la connexion, au lieu d'un bureau où rien ne répond.
  useEffect(() => {
    const onLost = (e) => leave(e.detail);
    window.addEventListener(db.SESSION_LOST, onLost);
    return () => window.removeEventListener(db.SESSION_LOST, onLost);
  }, [leave]);

  useEffect(() => {
    // Session gardée d'une visite : l'écran est déjà là, le compte est relu derrière.
    db.finishGoogleLogin()
      .then(check)
      .catch((e) => setGate({ status: 'out', message: human(e, 'La connexion Google n’a pas abouti. Recommence.') }));
    // Une seule fois à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Le jeton Google dure une heure : renouvelé tant que le portail est ouvert, pour les messages aussi.
  useEffect(() => {
    if (!teacher?.google) return undefined;
    const renew = () => db.freshGoogleSession().then((s) => s && sync.setAuthToken(s.access_token)).catch(() => {});
    const timer = setInterval(renew, 60_000);
    return () => clearInterval(timer);
  }, [teacher?.google]);

  const refreshClasses = useCallback(async () => {
    if (!teacher) return;
    if (!teacher.approved) {
      setLoadingClasses(false);
      return;
    }
    try {
      const next = await classesApi.loadClasses(teacher.id);
      setClasses(next.classes);
      setArchived(next.archived);
      setMessaging(next.messaging);
      setSchools(next.schools);
      setClassError('');
    } catch (e) {
      setClassError(human(e));
    } finally {
      setLoadingClasses(false);
    }
  }, [teacher]);

  const refreshDevoirs = useCallback(async () => {
    if (!teacher?.google || !teacher.approved) return;
    try {
      const data = await db.listDevoirs();
      setDevoirs({ list: data.teaching, offset: Date.parse(data.now) - Date.now() });
      setDevoirsError('');
    } catch (e) {
      setDevoirsError(human(e));
    }
  }, [teacher]);

  const refreshAdmin = useCallback(async () => {
    if (!teacher?.google) return;
    try {
      const [me, school] = await Promise.all([db.myAccount(), mySchool()]);
      setAdmin(me.admin ? (me.requests || 0) + (school.requests || 0) : null);
    } catch {
      /* relu à la prochaine minute */
    }
  }, [teacher?.google]);

  // Les remises arrivent pendant que le portail est ouvert.
  useEffect(() => {
    if (!teacher) return undefined;
    setLoadingClasses(true);
    refreshClasses();
    refreshDevoirs();
    // Demandes d'adhésion et remises : relues chaque minute, et dès qu'une notification arrive.
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      setPulse((n) => n + 1);
      refreshDevoirs();
      refreshClasses();
      refreshAdmin();
    };
    const onPush = ({ data }) => data?.type === 'jokko-refresh' && again();
    navigator.serviceWorker?.addEventListener('message', onPush);
    const timer = setInterval(again, 60_000);
    // Un onglet caché relit à son retour (« visibilitychange »).
    const unwatch = watchClass(again);
    document.addEventListener('visibilitychange', again);
    window.addEventListener('online', again);
    return () => {
      clearInterval(timer);
      unwatch();
      navigator.serviceWorker?.removeEventListener('message', onPush);
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('online', again);
    };
  }, [teacher, refreshClasses, refreshDevoirs, refreshAdmin]);

  // Le bureau ouvert redonne au serveur l'abonnement de cet appareil (il peut changer).
  useEffect(() => {
    if (teacher?.google) syncPush().catch(() => {});
  }, [teacher?.google]);

  const logout = useCallback(async () => {
    // Retiré avant de fermer la session : un appareil déconnecté ne reçoit plus les noms des élèves.
    await disablePush().catch(() => {});
    db.endGoogleSession();
    leave();
  }, [leave]);

  const value = useMemo(
    () => ({
      teacher, gate, check, logout,
      googleLogin: db.startGoogleLogin,
      askAccess: async () => {
        await db.askTeacher();
        await check();
      },
      askSchoolAccess: async (name, city) => {
        await askSchool(name, city);
        await check();
      },
      rename: async (name) => {
        const displayName = await db.setDisplayName(name);
        enter({ ...teacher, displayName });
      },
      admin, refreshAdmin,
      classes, archived, schools, messaging, classError, loadingClasses, refreshClasses,
      devoirs, devoirsError, refreshDevoirs, pulse,
    }),
    [teacher, gate, check, logout, enter, admin, refreshAdmin, classes, archived, schools, messaging, classError, loadingClasses, refreshClasses, devoirs, devoirsError, refreshDevoirs, pulse]
  );

  return <TeacherContext.Provider value={value}>{children}</TeacherContext.Provider>;
};

export const useTeacher = () => useContext(TeacherContext);
