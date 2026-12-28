import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button, Group, Row, Sheet } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { joinSchool } from '../../lib/ecole';
import { human } from '../../lib/errors';

const STATUS = {
  pending: 'Demande envoyée. L’administration de l’école doit t’accepter.',
  approved: 'Tu es accepté : relie tes classes par « Modifier ».',
  rejected: 'Refusé par l’école. Vois avec son administration : elle seule peut changer d’avis.',
};

/** Demander à entrer dans une école inscrite. L'horaire ne descend sur les tablettes qu'après son accord. */
const JoinSchool = ({ onClose }) => {
  const { schools, refreshClasses } = useTeacher();
  const [busy, setBusy] = useState('');
  const ask = async (s) => {
    setBusy(s.id);
    try {
      await joinSchool(s.id);
      await refreshClasses();
      toast.success('Demande envoyée', { description: `L’administration de ${s.name} doit t’accepter.` });
    } catch (e) {
      toast.error(human(e));
    }
    setBusy('');
  };
  return (
    <Sheet title="Ton école" description="Une fois accepté, tu relies tes classes à l’emploi du temps de l’école." onClose={onClose}>
      <Group>
        {schools.map((s) => (
          <Row key={s.id} title={[s.name, s.city].filter(Boolean).join(', ')} detail={STATUS[s.status]}>
            {s.status === 'none' ? <Button variant="primary" disabled={Boolean(busy)} onClick={() => ask(s)}>{busy === s.id ? 'Envoi…' : 'Demander'}</Button> : null}
          </Row>
        ))}
      </Group>
    </Sheet>
  );
};

export default JoinSchool;
