import React, { useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { Button, Empty, Group, Note, PageHead, Segmented } from '../components/desk/kit';
import { DevoirRow } from '../components/desk/DevoirsPanel';
import { useTeacher } from '../context/TeacherContext';
import { schoolYear, schoolYearLabel, toCorrect } from '../lib/devoirs';

const NOTHING = {
  cours: 'Aucun devoir en cours.',
  corriger: 'Aucune copie à corriger.',
  termines: 'Aucun devoir terminé.',
};

/** Tous les devoirs, toutes classes confondues. */
const DevoirsPage = ({ go, onNewDevoir }) => {
  const { classes, devoirs, devoirsError, refreshDevoirs } = useTeacher();
  const [tab, setTab] = useState('cours');
  const [klass, setKlass] = useState('');
  const now = Date.now() + (devoirs?.offset || 0);
  const [year, setYear] = useState(() => schoolYear(now));
  const all = devoirs?.list || [];
  const years = [...new Set([schoolYear(now), ...all.map((d) => schoolYear(d.due_at))])].sort((a, b) => b - a);
  const mine = all.filter((d) => schoolYear(d.due_at) === year && (!klass || d.class_id === klass));
  const closed = (d) => d.removed || d.archived;
  const lists = {
    cours: mine.filter((d) => !closed(d) && Date.parse(d.due_at) > now).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)),
    corriger: mine.filter((d) => toCorrect(d)).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)),
    termines: mine.filter((d) => closed(d) || (Date.parse(d.due_at) <= now && !toCorrect(d))).sort((a, b) => Date.parse(b.due_at) - Date.parse(a.due_at)),
  };
  const copies = lists.corriger.reduce((n, d) => n + toCorrect(d), 0);

  return (
    <>
      <PageHead title="Devoirs" detail={copies ? `${copies} copie${copies > 1 ? 's' : ''} à corriger` : 'Toutes tes classes'}>
        {classes.length ? <Button variant="primary" onClick={onNewDevoir}><Plus size={18} aria-hidden="true" /> Nouveau devoir</Button> : null}
      </PageHead>
      {devoirsError ? <Note action={<Button onClick={refreshDevoirs}>Réessayer</Button>}>{devoirsError}</Note> : null}
      {!devoirs && !devoirsError ? <p className="py-16 text-center text-label-2" role="status">Chargement…</p> : null}
      {devoirs && !all.length ? (
        <Empty icon={ClipboardList} title="Aucun devoir" action={classes.length ? null : <Button variant="primary" onClick={() => go({ page: 'classes' })}>Voir mes classes</Button>}>
          {classes.length ? 'Envoie un sujet, reçois les copies, corrige-les au stylo rouge.' : 'Il faut d’abord une classe.'}
        </Empty>
      ) : null}
      {all.length ? (
        <>
          <Segmented
            label="État des devoirs"
            value={tab}
            onChange={setTab}
            items={[['cours', 'En cours', lists.cours.length], ['corriger', 'À corriger', lists.corriger.length], ['termines', 'Terminés']]}
          />
          <div className="mb-4 grid grid-cols-2 gap-3 sm:flex">
            <select aria-label="Classe" className="field min-w-0 bg-surface sm:w-60" value={klass} onChange={(e) => setKlass(e.target.value)}>
              <option value="">Toutes les classes</option>
              {classes.map((c) => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
            </select>
            <select aria-label="Année scolaire" className="field min-w-0 bg-surface sm:w-44" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{schoolYearLabel(y)}</option>)}
            </select>
          </div>
          <Group empty={NOTHING[tab]}>
            {lists[tab].map((d) => (
              <DevoirRow key={d.id} devoir={d} now={now} klass={classes.find((c) => c.uuid === d.class_id)} onClick={() => go({ page: 'devoirs', devoir: d.id })} />
            ))}
          </Group>
        </>
      ) : null}
    </>
  );
};

export default DevoirsPage;
