import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  buildCommPayload,
  clearAuthToken,
  createClass,
  setClassArchivedApi,
  deleteCommunication,
  enrollStudent,
  fetchClassDetails,
  fetchTeacherClasses,
  isSyncConfigured,
  loginTeacher,
  pushClassCommunication,
  registerTeacher,
  removeStudent,
  updateClass,
  loginWithGoogle,
  setAuthToken,
} from '../lib/classSync';
import {
  archiveSeniaClass,
  restoreSeniaClass,
  endGoogleSession,
  finishGoogleLogin,
  freshGoogleSession,
  startGoogleLogin,
} from '../lib/senote';

const SESSION_KEY = 'jokko-teacher-session';

const TeacherContext = createContext(null);

export const TeacherProvider = ({ children }) => {
  const [teacher, setTeacher] = useState(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [classes, setClasses] = useState([]);
  const [archivedClasses, setArchivedClasses] = useState([]);
  const [activeClassId, setActiveClassId] = useState('');
  const [classData, setClassData] = useState({ students: [], communications: [], name: '' });
  const [loadingClass, setLoadingClass] = useState(false);
  const [sending, setSending] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const persistTeacher = useCallback((t) => {
    setTeacher(t);
    if (t) sessionStorage.setItem(SESSION_KEY, JSON.stringify(t));
    else sessionStorage.removeItem(SESSION_KEY);
  }, []);

  // Retour de Google : le serveur sync ne laisse entrer qu'un enseignant validé.
  useEffect(() => {
    finishGoogleLogin()
      .then(async (session) => {
        if (!session) return;
        const t = await loginWithGoogle(session.access_token);
        setAuthToken(session.access_token);
        persistTeacher(t);
      })
      .catch((e) => {
        endGoogleSession();
        setGoogleError(e.message);
      });
  }, [persistTeacher]);

  // Le jeton Google dure une heure : renouvelé tant que le portail est ouvert.
  useEffect(() => {
    if (!teacher?.google) return undefined;
    const renew = () => freshGoogleSession()
      .then((s) => s && setAuthToken(s.access_token))
      .catch(() => {});
    renew();
    const timer = setInterval(renew, 60_000);
    document.addEventListener('visibilitychange', renew);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', renew);
    };
  }, [teacher?.google]);

  const loadClasses = useCallback(async () => {
    if (!teacher?.id || !isSyncConfigured()) {
      setClasses([]);
      setArchivedClasses([]);
      return;
    }
    const { classes: list, archived } = await fetchTeacherClasses(teacher.id);
    setClasses(list);
    setArchivedClasses(archived);
    setActiveClassId((prev) => {
      if (prev && list.some((c) => c.id === prev)) return prev;
      return list[0]?.id || '';
    });
  }, [teacher?.id]);

  useEffect(() => {
    if (teacher) loadClasses();
    else {
      setClasses([]);
      setArchivedClasses([]);
    }
  }, [teacher, loadClasses]);

  const register = useCallback(
    async (login, password, displayName) => {
      const { teacher: t } = await registerTeacher(login, password, displayName);
      persistTeacher(t);
      return t;
    },
    [persistTeacher],
  );

  const login = useCallback(
    async (loginName, password) => {
      const { teacher: t } = await loginTeacher(loginName, password);
      persistTeacher(t);
      return t;
    },
    [persistTeacher],
  );

  const logout = useCallback(() => {
    clearAuthToken();
    endGoogleSession();
    persistTeacher(null);
    setClasses([]);
    setArchivedClasses([]);
    setActiveClassId('');
    setClassData({ students: [], communications: [], name: '' });
  }, [persistTeacher]);

  const refreshClass = useCallback(async () => {
    if (!activeClassId || !isSyncConfigured()) {
      setClassData({ students: [], communications: [], name: '' });
      return;
    }
    setLoadingClass(true);
    try {
      const data = await fetchClassDetails(activeClassId);
      setClassData({
        students: data.students || [],
        communications: data.communications || [],
        name: data.name || activeClassId,
      });
    } catch {
      setClassData({ students: [], communications: [], name: '' });
    } finally {
      setLoadingClass(false);
    }
  }, [activeClassId]);

  useEffect(() => {
    // Sans classe active (la dernière vient d'être archivée), refreshClass vide l'écran.
    if (teacher) refreshClass();
  }, [teacher, activeClassId, refreshClass]);

  const addClass = useCallback(
    async ({ classId, name }) => {
      if (!teacher) throw new Error('Non connecté');
      const created = await createClass(teacher.id, { classId, name });
      await loadClasses();
      setActiveClassId(created.id);
      return created;
    },
    [teacher, loadClasses],
  );

  const editClass = useCallback(
    async (classId, name) => {
      if (!teacher) throw new Error('Non connecté');
      await updateClass(classId, { name, teacherId: teacher.id });
      await loadClasses();
      if (classId === activeClassId) await refreshClass();
    },
    [teacher, activeClassId, loadClasses, refreshClass],
  );

  // Les deux côtés (SeNote puis messages) ; si le second échoue, le premier est remis comme avant.
  const setArchived = useCallback(
    async (classId, archive) => {
      if (!teacher) throw new Error('Non connecté');
      const [senia, undo] = archive ? [archiveSeniaClass, restoreSeniaClass] : [restoreSeniaClass, archiveSeniaClass];
      if (teacher.google) await senia(classId);
      try {
        await setClassArchivedApi(classId, archive ? 'archive' : 'restore');
      } catch (e) {
        if (teacher.google) await undo(classId).catch(() => {});
        throw e;
      }
      await loadClasses();
    },
    [teacher, loadClasses],
  );
  const archiveClass = useCallback((classId) => setArchived(classId, true), [setArchived]);
  const restoreClass = useCallback((classId) => setArchived(classId, false), [setArchived]);

  const enroll = useCallback(
    async (deviceId, displayName) => {
      await enrollStudent(activeClassId, deviceId, displayName);
      await refreshClass();
    },
    [activeClassId, refreshClass],
  );

  const unenroll = useCallback(
    async (deviceId) => {
      await removeStudent(activeClassId, deviceId);
      await refreshClass();
    },
    [activeClassId, refreshClass],
  );

  const sendToClass = useCallback(
    async ({ title, body, attachments, deadlineAt, targetDeviceIds }) => {
      if (!teacher || !activeClassId) throw new Error('Non connecté');
      if (!isSyncConfigured()) throw new Error('Serveur sync non configuré');
      setSending(true);
      try {
        const payload = buildCommPayload({
          title,
          body,
          attachments,
          teacherId: teacher.id,
          teacherName: teacher.displayName,
          deadlineAt,
          targetDeviceIds,
        });
        const comm = await pushClassCommunication(activeClassId, payload);
        await refreshClass();
        return comm;
      } finally {
        setSending(false);
      }
    },
    [teacher, activeClassId, refreshClass],
  );

  const removeCommunication = useCallback(
    async (commId) => {
      await deleteCommunication(activeClassId, commId);
      await refreshClass();
    },
    [activeClassId, refreshClass],
  );

  const value = useMemo(
    () => ({
      teacher,
      classes,
      activeClassId,
      setActiveClassId,
      classData,
      loadingClass,
      register,
      login,
      googleLogin: startGoogleLogin,
      googleError,
      logout,
      sendToClass,
      sending,
      refreshClass,
      enrollStudent: enroll,
      removeStudent: unenroll,
      addClass,
      editClass,
      archiveClass,
      restoreClass,
      archivedClasses,
      removeCommunication,
      loadClasses,
      syncConfigured: isSyncConfigured(),
    }),
    [
      googleError,
      teacher,
      classes,
      activeClassId,
      classData,
      loadingClass,
      register,
      login,
      logout,
      sendToClass,
      sending,
      refreshClass,
      enroll,
      unenroll,
      addClass,
      editClass,
      archiveClass,
      restoreClass,
      archivedClasses,
      removeCommunication,
      loadClasses,
    ],
  );

  return <TeacherContext.Provider value={value}>{children}</TeacherContext.Provider>;
};

export const useTeacher = () => {
  const ctx = useContext(TeacherContext);
  if (!ctx) throw new Error('useTeacher requires TeacherProvider');
  return ctx;
};
