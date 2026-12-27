import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button, Confirm, Group, Row } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { decideJoin, removeMember } from '../../lib/senote';
import { human } from '../../lib/errors';

/** Les comptes SeNote qui ont rejoint la classe avec son code : ce sont eux qui reçoivent les devoirs. */
const StudentsPanel = ({ klass }) => {
  const { refreshClasses } = useTeacher();
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null); // user_id de la demande en cours

  const decide = async (request, accept) => {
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

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(klass.joinCode);
      toast.success('Code copié');
    } catch {
      toast.error('Copie impossible : recopie le code à la main.');
    }
  };

  return (
    <>
      <div className="mb-6 rounded-2xl bg-surface p-4 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-label-2">Code à donner aux élèves</p>
        <p className="my-2 select-all break-all font-mono text-[24px] font-bold tracking-[0.1em] sm:text-[34px]">{klass.joinCode}</p>
        <Button onClick={copy}>Copier</Button>
        <p className="mt-2 text-[13px] text-label-2">Dans SeNote : Réglages, Mon rôle, Ma classe.</p>
      </div>
      {klass.requests.length ? (
        <Group title={`Demandes en attente · ${klass.requests.length}`} footer="Vérifie le nom et l’adresse : un élève accepté reçoit les devoirs de la classe.">
          {klass.requests.map((r) => (
            <Row key={r.user_id} title={r.name} detail={r.email}>
              <span className="flex gap-2">
                <Button variant="destructive" disabled={busy === r.user_id} onClick={() => decide(r, false)}>Refuser</Button>
                <Button variant="primary" disabled={busy === r.user_id} onClick={() => decide(r, true)}>Accepter</Button>
              </span>
            </Row>
          ))}
        </Group>
      ) : null}
      <Group title={`Élèves · ${klass.members.length}`} empty="Personne n’a encore rejoint la classe." footer="Retirer un élève ne supprime ni ses copies ni ses notes.">
        {klass.members.map((m) => (
          <Row key={m.user_id} title={m.name}>
            <Button variant="destructive" onClick={() => setRemoving(m)}>Retirer</Button>
          </Row>
        ))}
      </Group>
      {removing ? (
        <Confirm
          title={`Retirer ${removing.name} ?`}
          description="Plus de nouveaux devoirs pour ce compte, sauf nouvelle demande acceptée. Copies et notes sont gardées."
          label="Retirer"
          destructive
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            try {
              await removeMember(klass.uuid, removing.user_id);
            } catch (e) {
              toast.error(human(e));
            }
            await refreshClasses();
          }}
        />
      ) : null}
    </>
  );
};

export default StudentsPanel;
