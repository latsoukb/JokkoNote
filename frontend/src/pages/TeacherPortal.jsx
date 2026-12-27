import React, { useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, GraduationCap, LogOut, Moon, Plus, Sun } from 'lucide-react';
import { toast } from 'sonner';
import Logo from '../components/Logo';
import { Button, Confirm, Group, IconButton, Note, Row, Segmented } from '../components/desk/kit';
import ClassSheet from '../components/desk/ClassSheet';
import DevoirsPanel from '../components/desk/DevoirsPanel';
import StudentsPanel from '../components/desk/StudentsPanel';
import MessagesPanel from '../components/desk/MessagesPanel';
import Correction from '../components/desk/Correction';
import { useTeacher } from '../context/TeacherContext';
import { useTheme } from '../context/ThemeContext';
import { levelLabel, toCorrect } from '../lib/devoirs';
import { setArchived } from '../lib/classes';
import { disablePush, enablePush, pushState } from '../lib/push';
import * as sync from '../lib/classSync';
import { human } from '../lib/errors';

/** Liste des classes à gauche, la classe à droite ; sur téléphone, l'une puis l'autre. */
const TeacherPortal = () => {
  const { teacher, logout, classes, archived, messaging, classError, loadingClasses, refreshClasses, devoirs, refreshDevoirs } = useTeacher();
  const { theme, toggleTheme } = useTheme();
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(null); // 'new' | 'edit' | 'archive'
  const [push, setPush] = useState(pushState);

  const togglePush = async () => {
    if (push === 'install') return toast('Sur iPhone et iPad : Partager, « Sur l’écran d’accueil », puis active ici les notifications.');
    if (push === 'denied') return toast('Les notifications sont bloquées dans les réglages du navigateur.');
    try {
      if (push === 'on') {
        await disablePush();
        setPush(pushState());
        return toast.success('Notifications coupées sur cet appareil');
      }
      const next = await enablePush();
      setPush(next);
      if (next === 'on') toast.success('Notifications activées', { description: 'Demandes d’adhésion et copies remises.' });
    } catch (e) {
      toast.error(human(e, 'Les notifications n’ont pas pu être activées.'));
    }
    return undefined;
  };

  const klass = classes.find((c) => c.id === params.get('classe')) || null;
  const tab = teacher.google ? params.get('onglet') || 'devoirs' : 'messages';
  const go = (next) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v));
    setParams(clean);
  };
  const open = (id) => go({ classe: id });
  const waiting = (c) => (devoirs?.list || []).filter((d) => d.class_id === c.uuid).reduce((n, d) => n + toCorrect(d), 0);

  const archive = async () => {
    try {
      if (teacher.google) await setArchived(klass.id, true);
      else await sync.archiveSyncClass(klass.id, true);
      go({});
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

  const devoir = devoirs?.list.find((d) => d.id === params.get('devoir')) || null;
  const student = params.get('copie');
  if (devoir && student) {
    return <Correction devoir={devoir} studentId={student} onClose={() => go({ classe: params.get('classe'), devoir: devoir.id })} />;
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line/70 bg-canvas/85 px-3 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] backdrop-blur-xl">
        {klass ? <IconButton icon={ChevronLeft} label="Mes classes" onClick={() => go({})} className="md:hidden" /> : null}
        <div className="min-w-0 flex-1 px-1">
          <Logo size="sm" />
          <p className="truncate text-[12px] text-label-2">{teacher.displayName}</p>
        </div>
        {teacher.google && push !== 'unsupported' ? (
          <IconButton
            icon={push === 'on' ? BellRing : Bell}
            label={push === 'on' ? 'Couper les notifications' : 'Activer les notifications'}
            aria-pressed={push === 'on'}
            onClick={togglePush}
          />
        ) : null}
        <IconButton icon={theme === 'dark' ? Sun : Moon} label="Changer de thème" onClick={toggleTheme} />
        <IconButton icon={LogOut} label="Se déconnecter" onClick={logout} />
      </header>

      <div className="mx-auto flex w-full max-w-6xl gap-6 px-4 py-5 md:px-6">
        <nav aria-label="Mes classes" className={`w-full shrink-0 md:w-72 ${klass ? 'hidden md:block' : ''}`}>
          {classError ? <Note action={<Button onClick={refreshClasses}>Réessayer</Button>}>{classError}</Note> : null}
          <Group
            title="Mes classes"
            empty={loadingClasses ? 'Chargement…' : 'Aucune classe : crée la première.'}
            action={<Button variant="plain" className="min-h-9" onClick={() => setSheet('new')}><Plus size={18} aria-hidden="true" /> Nouvelle</Button>}
          >
            {classes.map((c) => (
              <Row
                key={c.id}
                title={c.name}
                detail={teacher.google ? [
                  levelLabel(c.level, c.series),
                  `${c.members.length} élève${c.members.length > 1 ? 's' : ''}`,
                  c.requests.length ? `${c.requests.length} demande${c.requests.length > 1 ? 's' : ''}` : null,
                  waiting(c) ? `${waiting(c)} à corriger` : null,
                ].filter(Boolean).join(' · ') : c.id}
                selected={klass?.id === c.id}
                onClick={() => open(c.id)}
              />
            ))}
          </Group>
          {archived.length ? (
            <Group title="Classes archivées" footer="Élèves, devoirs, copies et notes sont conservés.">
              {archived.map((c) => (
                <Row key={c.id} title={c.name} detail={c.id}>
                  <Button onClick={() => restore(c.id)}>Restaurer</Button>
                </Row>
              ))}
            </Group>
          ) : null}
        </nav>

        <main className={`min-w-0 flex-1 ${klass ? '' : 'hidden md:block'}`}>
          {klass ? (
            <>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="break-words text-[28px] font-bold leading-tight tracking-tight">{klass.name}</h1>
                  <p className="text-[14px] text-label-2">{klass.id}{teacher.google ? ` · ${levelLabel(klass.level, klass.series)}` : ''}{klass.school ? ` · ${klass.school}` : ''}</p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => setSheet('edit')}>Modifier</Button>
                  <Button variant="destructive" onClick={() => setSheet('archive')}>Supprimer</Button>
                </div>
              </div>
              {!messaging && tab !== 'messages' ? <Note>La messagerie est momentanément indisponible. Tes classes et tes devoirs fonctionnent normalement.</Note> : null}
              {teacher.google ? (
                <Segmented
                  label="Rubriques de la classe"
                  value={tab}
                  onChange={(t) => go({ classe: klass.id, onglet: t })}
                  items={[['devoirs', 'Devoirs', waiting(klass)], ['eleves', klass.requests.length ? `Élèves · ${klass.requests.length} demande${klass.requests.length > 1 ? 's' : ''}` : 'Élèves', klass.requests.length ? 0 : klass.members.length], ['messages', 'Messages']]}
                />
              ) : null}
              {tab === 'devoirs' ? (
                <DevoirsPanel
                  key={klass.id}
                  klass={klass}
                  openId={params.get('devoir')}
                  onOpen={(id) => go({ classe: klass.id, devoir: id })}
                  onCorrect={(id, copie) => go({ classe: klass.id, devoir: id, copie })}
                />
              ) : tab === 'eleves' ? (
                <StudentsPanel klass={klass} />
              ) : (
                <MessagesPanel key={klass.id} klass={klass} />
              )}
            </>
          ) : (
            <div className="flex flex-col items-center px-6 py-24 text-center text-label-2">
              <GraduationCap size={44} aria-hidden="true" className="mb-3" />
              <p>Choisis une classe.</p>
            </div>
          )}
        </main>
      </div>

      {sheet === 'new' ? <ClassSheet onClose={() => setSheet(null)} onSaved={open} /> : null}
      {sheet === 'edit' && klass ? <ClassSheet klass={klass} onClose={() => setSheet(null)} onSaved={open} /> : null}
      {sheet === 'archive' && klass ? (
        <Confirm
          title={`Supprimer « ${klass.name} » ?`}
          description="La classe est archivée, rien n’est effacé : élèves, devoirs, copies et notes sont conservés, et tu peux la restaurer."
          label="Supprimer la classe"
          destructive
          onConfirm={archive}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </div>
  );
};

export default TeacherPortal;
