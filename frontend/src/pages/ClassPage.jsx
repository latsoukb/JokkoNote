import React, { useState } from 'react';
import { Archive, ChevronLeft, Pencil } from 'lucide-react';
import { Button, Note, PageHead, Segmented } from '../components/desk/kit';
import DevoirsPanel from '../components/desk/DevoirsPanel';
import JoinSchool from '../components/desk/JoinSchool';
import MessagesPanel from '../components/desk/MessagesPanel';
import StudentsPanel from '../components/desk/StudentsPanel';
import { useTeacher } from '../context/TeacherContext';
import { levelLabel, toCorrect } from '../lib/devoirs';

const ClassPage = ({ klass, tab, go, onEdit, onArchive }) => {
  const { messaging, devoirs, schools } = useTeacher();
  const official = schools.flatMap((s) => s.groups.map((g) => ({ ...g, school: s.name }))).find((g) => g.id === klass.groupId);
  const [joining, setJoining] = useState(false);
  const accepted = schools.some((s) => s.status === 'approved');
  const asked = schools.find((s) => s.status === 'pending');
  const waiting = (devoirs?.list || []).filter((d) => d.class_id === klass.uuid).reduce((n, d) => n + toCorrect(d), 0);
  const shown = tab || 'devoirs';
  const requests = klass.requests.length;
  return (
    <>
      <Button variant="plain" className="-ml-3 mb-1 md:hidden" onClick={() => go({ page: 'classes' })}><ChevronLeft size={18} aria-hidden="true" /> Classes</Button>
      <PageHead title={klass.name} detail={[levelLabel(klass.level, klass.series), official ? `Horaire : ${official.name}, ${official.school}` : klass.school].filter(Boolean).join(' · ')}>
        <Button onClick={onEdit}><Pencil size={17} aria-hidden="true" /> Modifier</Button>
        <Button onClick={onArchive}><Archive size={17} aria-hidden="true" /> Archiver</Button>
      </PageHead>
      {!messaging && shown !== 'messages' ? <Note>La messagerie est momentanément indisponible. Tes classes et tes devoirs fonctionnent normalement.</Note> : null}
      {!schools.length || official ? null : accepted ? (
        <Note action={<Button onClick={onEdit}>Relier</Button>}>Relie cette classe à celle de ton école : ses élèves reçoivent alors l’emploi du temps.</Note>
      ) : (
        <Note action={<Button onClick={() => setJoining(true)}>{asked ? 'Voir' : 'Choisir'}</Button>}>{asked ? `${asked.name} n’a pas encore répondu à ta demande.` : 'Ton école est dans SeNote ? Demande-lui de t’accepter pour suivre son emploi du temps.'}</Note>
      )}
      {joining ? <JoinSchool onClose={() => setJoining(false)} /> : null}
        <Segmented
          label="Rubriques de la classe"
          value={shown}
          onChange={(onglet) => go({ page: 'classes', classe: klass.id, onglet })}
          items={[
            ['devoirs', 'Devoirs', waiting],
            ['eleves', requests ? `Élèves · ${requests} demande${requests > 1 ? 's' : ''}` : 'Élèves', requests ? 0 : klass.members.length],
            ['messages', 'Messages'],
          ]}
        />
      {shown === 'devoirs' ? (
        <DevoirsPanel key={klass.id} klass={klass} onOpen={(devoir) => go({ page: 'classes', classe: klass.id, devoir })} />
      ) : shown === 'eleves' ? (
        <StudentsPanel klass={klass} />
      ) : (
        <MessagesPanel key={klass.id} klass={klass} />
      )}
    </>
  );
};

export default ClassPage;
