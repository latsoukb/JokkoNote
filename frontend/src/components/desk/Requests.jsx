import React, { useState } from 'react';
import { toast } from 'sonner';
import Avatar from '../Avatar';
import { Button, Row } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { decideJoin } from '../../lib/senote';
import { human } from '../../lib/errors';

/** Les demandes d'adhésion d'une ou plusieurs classes : nom, adresse, et la décision sur la ligne. */
const useRequestRows = (classes, showClass = false) => {
  const { refreshClasses } = useTeacher();
  const [busy, setBusy] = useState(null);
  const decide = async (klass, request, accept) => {
    setBusy(request.user_id);
    try {
      await decideJoin(klass.uuid, request.user_id, accept);
      toast.success(accept ? `${request.name} est dans la classe` : `Demande de ${request.name} refusée`);
    } catch (e) {
      toast.error(human(e));
    }
    await refreshClasses();
    setBusy(null);
  };
  return classes.flatMap((c) => c.requests.map((r) => (
    <Row key={`${c.id}-${r.user_id}`} leading={<Avatar name={r.name} />} title={r.name} detail={showClass ? `${c.name} · ${r.email}` : r.email}>
      <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        <Button variant="destructive" disabled={busy === r.user_id} onClick={() => decide(c, r, false)}>Refuser</Button>
        <Button variant="primary" disabled={busy === r.user_id} onClick={() => decide(c, r, true)}>Accepter</Button>
      </span>
    </Row>
  )));
};

export default useRequestRows;
