import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import Shell, { useSections } from '../components/shell/Shell';
import { Confirm } from '../components/desk/kit';
import ClassSheet from '../components/desk/ClassSheet';
import Correction from '../components/desk/Correction';
import { DevoirDetail, NewDevoir } from '../components/desk/DevoirsPanel';
import AdminPage from './AdminPage';
import ClassesPage from './ClassesPage';
import ClassPage from './ClassPage';
import DevoirsPage from './DevoirsPage';
import HomePage from './HomePage';
import SettingsPage from './SettingsPage';
import { useTeacher } from '../context/TeacherContext';
import { setArchived } from '../lib/classes';
import * as sync from '../lib/classSync';
import { human } from '../lib/errors';

/** L'adresse dit tout : ?page=…&classe=…&onglet=…&devoir=…&copie=… — le bouton Retour du navigateur marche partout. */
const TeacherPortal = () => {
  const { teacher, classes, refreshClasses, devoirs, refreshDevoirs } = useTeacher();
  const sections = useSections();
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(null); // 'new' | 'edit' | 'archive' | 'devoir'

  const go = (next) => {
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
    window.scrollTo(0, 0);
  };
  // Notification touchée alors que le bureau est déjà ouvert.
  useEffect(() => {
    const onOpen = ({ data }) => data?.type === 'jokko-open' && setParams(new URLSearchParams(data.page));
    navigator.serviceWorker?.addEventListener('message', onOpen);
    return () => navigator.serviceWorker?.removeEventListener('message', onOpen);
  }, [setParams]);

  const asked = params.get('page') || (params.get('classe') ? 'classes' : '');
  const page = asked === 'reglages' || sections.some((s) => s.id === asked) ? asked : sections[0]?.id || 'reglages';
  const klass = page === 'classes' ? classes.find((c) => c.id === params.get('classe')) || null : null;
  const devoir = devoirs?.list.find((d) => d.id === params.get('devoir')) || null;
  const copie = params.get('copie');
  const from = { page, classe: klass?.id };
  const open = (id) => go({ page: 'classes', classe: id });

  const archive = async () => {
    try {
      if (teacher.google) await setArchived(klass.id, true);
      else await sync.archiveSyncClass(klass.id, true);
      go({ page: 'classes' });
      toast.success('Classe archivée : elle reste restaurable.');
    } catch (e) {
      toast.error(human(e));
    }
    await refreshClasses();
  };
  const restore = async (id) => {
    try {
      if (teacher.google) await setArchived(id, false);
      else await sync.archiveSyncClass(id, false);
      await Promise.all([refreshClasses(), refreshDevoirs()]);
      open(id);
      toast.success('Classe restaurée');
    } catch (e) {
      toast.error(human(e));
    }
  };

  if (devoir && copie) {
    return <Correction devoir={devoir} studentId={copie} onClose={() => go({ ...from, devoir: devoir.id })} />;
  }

  const content = () => {
    if (devoir) {
      return (
        <DevoirDetail
          key={devoir.id}
          devoir={devoir}
          now={Date.now() + (devoirs?.offset || 0)}
          className={classes.find((c) => c.uuid === devoir.class_id)?.name}
          onBack={() => go(from)}
          onCorrect={(student) => go({ ...from, devoir: devoir.id, copie: student })}
          onChanged={refreshDevoirs}
        />
      );
    }
    if (page === 'reglages') return <SettingsPage />;
    if (page === 'administration') return <AdminPage />;
    if (page === 'devoirs') return <DevoirsPage go={go} onNewDevoir={() => setSheet('devoir')} />;
    if (page === 'accueil') return <HomePage go={go} onNewClass={() => setSheet('new')} onNewDevoir={() => setSheet('devoir')} />;
    if (klass) return <ClassPage klass={klass} tab={params.get('onglet')} go={go} onEdit={() => setSheet('edit')} onArchive={() => setSheet('archive')} />;
    return <ClassesPage go={go} onNewClass={() => setSheet('new')} onRestore={restore} />;
  };

  return (
    <Shell page={page} classId={klass?.id} go={go} onNewClass={() => setSheet('new')}>
      {content()}
      {sheet === 'new' ? <ClassSheet onClose={() => setSheet(null)} onSaved={open} /> : null}
      {sheet === 'edit' && klass ? <ClassSheet klass={klass} onClose={() => setSheet(null)} onSaved={open} /> : null}
      {sheet === 'devoir' ? (
        <NewDevoir
          classes={classes.filter((c) => c.uuid)}
          onClose={() => setSheet(null)}
          onCreated={async (id) => {
            await refreshDevoirs();
            setSheet(null);
            go({ page, devoir: id });
          }}
        />
      ) : null}
      {sheet === 'archive' && klass ? (
        <Confirm
          title={`Archiver « ${klass.name} » ?`}
          description="Rien n’est effacé : élèves, devoirs, copies et notes sont conservés, et tu peux la restaurer."
          label="Archiver"
          onConfirm={archive}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </Shell>
  );
};

export default TeacherPortal;
