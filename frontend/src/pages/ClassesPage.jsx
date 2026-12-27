import React from 'react';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { Button, Empty, Group, Note, PageHead, Row } from '../components/desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { levelLabel, toCorrect } from '../lib/devoirs';

const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const ClassesPage = ({ go, onNewClass, onRestore }) => {
  const { teacher, classes, archived, classError, loadingClasses, refreshClasses, devoirs } = useTeacher();
  const waiting = (c) => (devoirs?.list || []).filter((d) => d.class_id === c.uuid).reduce((n, d) => n + toCorrect(d), 0);
  return (
    <>
      <PageHead title="Classes" detail={classes.length ? many(classes.length, 'classe') : null}>
        {teacher.google && classes.length ? <Button variant="primary" onClick={onNewClass}><Plus size={18} aria-hidden="true" /> Nouvelle classe</Button> : null}
      </PageHead>
      {classError ? <Note action={<Button onClick={refreshClasses}>Réessayer</Button>}>{classError}</Note> : null}
      {loadingClasses ? <p className="py-16 text-center text-label-2" role="status">Chargement…</p> : null}
      {!loadingClasses && !classes.length && !classError ? (
        <div className="mb-6">
          <Empty icon={Users} title="Aucune classe" action={teacher.google ? <Button variant="primary" onClick={onNewClass}>Nouvelle classe</Button> : null}>
            {teacher.google ? 'Crée ta classe, puis donne son code aux élèves.' : 'Les nouvelles classes se créent avec un compte Google.'}
          </Empty>
        </div>
      ) : null}
      <ul className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {classes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => go({ page: 'classes', classe: c.id })}
              className="card flex h-full w-full flex-col p-4 text-left outline-none transition-[transform,background-color] duration-100 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex w-full items-start gap-2">
                <span className="min-w-0 flex-1 break-words type-title">{c.name}</span>
                <ChevronRight size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-label-2" />
              </span>
              <span className="mt-0.5 type-footnote text-label-2">{[teacher.google && levelLabel(c.level, c.series), c.school].filter(Boolean).join(' · ') || c.id}</span>
              {teacher.google ? (
                <span className="mt-4 type-callout">
                  {many(c.members.length, 'élève')}
                  {c.requests.length ? <strong className="font-semibold text-accent-text"> · {many(c.requests.length, 'demande')}</strong> : null}
                  {waiting(c) ? <strong className="font-semibold text-accent-text"> · {waiting(c)} à corriger</strong> : null}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      {archived.length ? (
        <Group title="Classes archivées" footer="Élèves, devoirs, copies et notes sont conservés.">
          {archived.map((c) => (
            <Row key={c.id} title={c.name} detail={c.id}>
              <Button onClick={() => onRestore(c.id)}>Restaurer</Button>
            </Row>
          ))}
        </Group>
      ) : null}
    </>
  );
};

export default ClassesPage;
