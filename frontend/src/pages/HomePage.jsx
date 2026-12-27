import React from 'react';
import { CircleCheck, Plus, Users } from 'lucide-react';
import { Button, Empty, Group, Note, PageHead } from '../components/desk/kit';
import { DevoirRow } from '../components/desk/DevoirsPanel';
import useRequestRows from '../components/desk/Requests';
import { useTeacher } from '../context/TeacherContext';
import { toCorrect } from '../lib/devoirs';

const today = () => {
  const text = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return text[0].toUpperCase() + text.slice(1);
};

/** Ce qui attend le professeur : les demandes, les copies à corriger, les dates qui approchent. */
const HomePage = ({ go, onNewClass, onNewDevoir }) => {
  const { teacher, classes, loadingClasses, classError, refreshClasses, devoirs, devoirsError, refreshDevoirs } = useTeacher();
  const now = Date.now() + (devoirs?.offset || 0);
  const live = (devoirs?.list || []).filter((d) => !d.removed && !d.archived);
  const waiting = live.filter((d) => toCorrect(d)).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
  const next = live.filter((d) => Date.parse(d.due_at) > now).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)).slice(0, 5);
  const requests = useRequestRows(classes, true);
  const row = (d) => <DevoirRow key={d.id} devoir={d} now={now} klass={classes.find((c) => c.uuid === d.class_id)} onClick={() => go({ page: 'accueil', devoir: d.id })} />;
  const loading = loadingClasses || (!devoirs && !devoirsError);
  const quiet = !requests.length && !waiting.length;

  return (
    <>
      <PageHead title={`Bonjour ${teacher.displayName}`} detail={today()}>
        {classes.length ? <Button variant="primary" onClick={onNewDevoir}><Plus size={18} aria-hidden="true" /> Nouveau devoir</Button> : null}
      </PageHead>
      {classError || devoirsError ? (
        <Note action={<Button onClick={() => { refreshClasses(); refreshDevoirs(); }}>Réessayer</Button>}>{classError || devoirsError}</Note>
      ) : null}
      {loading ? (
        <p className="py-16 text-center text-label-2" role="status">Chargement…</p>
      ) : !classes.length ? (
        classError ? null : (
          <Empty icon={Users} title="Crée ta première classe" action={<Button variant="primary" onClick={onNewClass}>Nouvelle classe</Button>}>
            Tu reçois un code à donner aux élèves. Ils demandent à rejoindre, tu acceptes.
          </Empty>
        )
      ) : (
        <div className="grid items-start gap-x-8 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0">
            {quiet ? (
              <div className="mb-6">
                <Empty icon={CircleCheck} title="Tout est à jour">Aucune demande en attente, aucune copie à corriger.</Empty>
              </div>
            ) : null}
            {requests.length ? <Group title="Demandes d’adhésion" footer="Vérifie le nom et l’adresse avant d’accepter.">{requests}</Group> : null}
            {waiting.length ? <Group title="À corriger">{waiting.map(row)}</Group> : null}
          </div>
          <Group title="Prochaines échéances" empty="Aucun devoir en cours.">{next.map(row)}</Group>
        </div>
      )}
    </>
  );
};

export default HomePage;
