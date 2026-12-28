import React from 'react';
import { CalendarDays, ClipboardList, Home, Plus, Settings, ShieldCheck, Users } from 'lucide-react';
import { cn } from '../../lib/utils';
import Avatar from '../Avatar';
import Logo from '../Logo';
import { IconButton } from '../desk/kit';
import { useTeacher } from '../../context/TeacherContext';
import { toCorrect } from '../../lib/devoirs';

/** Les rubriques ouvertes à ce compte : enseignant, administration d'une école, administrateur de SeNote. */
export const useSections = () => {
  const { teacher, admin, classes, devoirs } = useTeacher();
  const desk = Boolean(teacher.approved);
  const requests = classes.reduce((n, c) => n + c.requests.length, 0);
  const waiting = (devoirs?.list || []).reduce((n, d) => n + toCorrect(d), 0);
  return [
    desk && { id: 'accueil', label: 'Accueil', icon: Home },
    desk && { id: 'devoirs', label: 'Devoirs', icon: ClipboardList, count: waiting, about: 'à corriger' },
    desk && { id: 'classes', label: 'Classes', icon: Users, count: requests, about: requests > 1 ? 'demandes' : 'demande' },
    teacher.school?.status === 'approved' && { id: 'ecole', label: 'Emploi du temps', short: 'Horaires', icon: CalendarDays },
    admin !== null && { id: 'administration', label: 'Administration', short: 'Admin', icon: ShieldCheck, count: admin, about: admin > 1 ? 'demandes' : 'demande' },
  ].filter(Boolean);
};

const SideRow = ({ icon: Icon, label, count, about, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'flex min-h-11 w-full select-none items-center gap-3 rounded-xl px-3 text-left type-callout outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-accent',
      active ? 'bg-accent/[0.13] font-semibold text-accent-text dark:bg-accent/30' : 'active:bg-fill/15 [@media(hover:hover)]:hover:bg-fill/10',
    )}
  >
    {Icon ? <Icon size={20} aria-hidden="true" className={active ? '' : 'text-label-2'} /> : null}
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {count ? <span className="type-footnote font-bold tabular-nums text-label">{count}<span className="sr-only"> {about}</span></span> : null}
  </button>
);

const Sidebar = ({ sections, page, classId, go, onNewClass }) => {
  const { teacher, classes } = useTeacher();
  return (
    <nav aria-label="Navigation principale" className="sticky top-0 hidden h-dvh w-[17rem] shrink-0 flex-col border-r border-line/70 bg-bar md:flex lg:w-[18.5rem]">
      <div className="flex h-16 shrink-0 items-center px-6 pt-[env(safe-area-inset-top)]"><Logo size="md" /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sections.map((s) => (
          <SideRow key={s.id} {...s} active={page === s.id && !classId} onClick={() => go({ page: s.id })} />
        ))}
        {sections.some((s) => s.id === 'classes') ? (
          <>
            <div className="flex items-center justify-between pb-0.5 pl-3 pt-4">
              <h2 className="type-footnote font-semibold text-label-2">Mes classes</h2>
              <IconButton icon={Plus} label="Nouvelle classe" className="text-label-2" onClick={onNewClass} />
            </div>
            {classes.map((c) => (
              <SideRow
                key={c.id}
                label={c.name}
                count={c.requests.length}
                about={c.requests.length > 1 ? 'demandes' : 'demande'}
                active={classId === c.id}
                onClick={() => go({ page: 'classes', classe: c.id })}
              />
            ))}
          </>
        ) : null}
      </div>
      <div className="shrink-0 border-t border-line/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => go({ page: 'reglages' })}
          aria-label={`Profil et réglages de ${teacher.displayName}`}
          aria-current={page === 'reglages' ? 'page' : undefined}
          className={cn('flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-accent', page === 'reglages' ? 'bg-accent/[0.13] dark:bg-accent/30' : 'active:bg-fill/15 [@media(hover:hover)]:hover:bg-fill/10')}
        >
          <Avatar name={teacher.displayName} photo={teacher.photo} />
          <span className="min-w-0 flex-1">
            <span className="block truncate type-callout font-semibold">{teacher.displayName}</span>
            <span className="block truncate type-caption text-label-2">{teacher.email}</span>
          </span>
          <Settings size={18} aria-hidden="true" className="shrink-0 text-label-2" />
        </button>
      </div>
    </nav>
  );
};

/** Téléphone : les mêmes rubriques, en bas, sous le pouce. */
const TabBar = ({ sections, page, go }) => {
  const { teacher } = useTeacher();
  const tab = (id, label, face, count, about) => (
    <button
      key={id}
      type="button"
      onClick={() => go({ page: id })}
      aria-current={page === id ? 'page' : undefined}
      className={cn('relative flex min-h-[3.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent', page === id ? 'text-accent-text' : 'text-label-2')}
    >
      <span className="relative">
        {face}
        {count ? <span className="absolute -top-1.5 left-full ml-0.5 type-caption font-bold tabular-nums text-label">{count}<span className="sr-only"> {about}, </span></span> : null}
      </span>
      <span className="max-w-full truncate type-caption font-semibold">{label}</span>
    </button>
  );
  return (
    <nav aria-label="Navigation principale" className="material-bar fixed inset-x-0 bottom-0 z-30 flex border-t border-line/70 px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
      {sections.map(({ id, label, short, icon: Icon, count, about }) => tab(id, short || label, <Icon size={23} aria-hidden="true" />, count, about))}
      {tab('reglages', 'Profil', <Avatar name={teacher.displayName} photo={teacher.photo} size={24} className={page === 'reglages' ? 'ring-2 ring-accent' : ''} />)}
    </nav>
  );
};

/** Barre latérale dès la tablette, onglets en bas sur téléphone ; la page au milieu. */
const Shell = ({ children, ...nav }) => {
  const sections = useSections();
  return (
    <div className="flex min-h-dvh">
      <Sidebar sections={sections} {...nav} />
      <main className="min-w-0 flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] md:px-8 md:pb-10 md:pt-8 lg:px-12">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
      <TabBar sections={sections} {...nav} />
    </div>
  );
};

export default Shell;
