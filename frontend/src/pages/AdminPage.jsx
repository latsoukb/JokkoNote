import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import Avatar from '../components/Avatar';
import { Button, Confirm, Group, Note, PageHead, Row, Segmented } from '../components/desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { formatDate, levelLabel } from '../lib/devoirs';
import * as db from '../lib/senote';
import { human } from '../lib/errors';

const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Accès des enseignants et vue des classes. La base refuse tout autre compte que l'administrateur. */
const AdminPage = () => {
  const { admin, refreshAdmin } = useTeacher();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('demandes');
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await db.adminOverview());
      setError('');
    } catch (e) {
      setError(human(e));
    }
  }, []);
  // `admin` : le nombre de demandes. Il change quand une nouvelle arrive, la liste est alors relue.
  useEffect(() => {
    load();
  }, [load, admin]);

  const act = async (action, done) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (e) {
      toast.error(human(e));
    }
    await Promise.all([load(), refreshAdmin()]);
    setBusy(false);
  };
  const accept = (p) => <Button variant="primary" disabled={busy} onClick={() => act(() => db.decideTeacher(p.user_id, true), `${p.name} peut entrer`)}>Valider</Button>;

  return (
    <>
      <PageHead title="Administration" detail="Accès des enseignants et classes" />
      {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}
      {!data && !error ? <p className="py-16 text-center text-label-2" role="status">Chargement…</p> : null}
      {data ? (
        <Segmented
          label="Administration"
          value={tab}
          onChange={setTab}
          items={[['demandes', 'Demandes', data.requests.length], ['enseignants', 'Enseignants', data.teachers.length], ['classes', 'Classes', data.classes.length]]}
        />
      ) : null}
      {data && tab === 'demandes' ? (
        <>
          <Group title="En attente" empty="Aucune demande en attente.">
            {data.requests.map((r) => (
              <Row key={r.user_id} leading={<Avatar name={r.name} />} title={r.name} detail={`${r.email} · ${formatDate(r.asked_at)}`}>
                <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                  <Button variant="destructive" disabled={busy} onClick={() => act(() => db.decideTeacher(r.user_id, false), 'Demande refusée')}>Refuser</Button>
                  {accept(r)}
                </span>
              </Row>
            ))}
          </Group>
          {data.rejected.length ? (
            <Group title="Refusées">
              {data.rejected.map((r) => <Row key={r.user_id} leading={<Avatar name={r.name} />} title={r.name} detail={r.email}>{accept(r)}</Row>)}
            </Group>
          ) : null}
        </>
      ) : null}
      {data && tab === 'enseignants' ? (
        <Group empty="Aucun enseignant validé.">
          {data.teachers.map((t) => (
            <Row key={t.user_id} leading={<Avatar name={t.name} />} title={t.name} detail={`${t.email} · ${many(t.classes, 'classe')}`}>
              <Button variant="destructive" disabled={busy} onClick={() => setRevoking(t)}>Retirer</Button>
            </Row>
          ))}
        </Group>
      ) : null}
      {data && tab === 'classes' ? (
        <Group empty="Aucune classe.">
          {data.classes.map((c) => (
            <Row key={c.id} title={c.archived ? `${c.name} · archivée` : c.name} detail={`${c.teacher || 'Compte supprimé'} · ${levelLabel(c.level, c.series)} · ${many(c.members, 'élève')} · ${c.devoirs} devoir${c.devoirs > 1 ? 's' : ''}`} />
          ))}
        </Group>
      ) : null}
      {revoking ? (
        <Confirm
          title={`Retirer l’accès de ${revoking.name} ?`}
          description="JokooNote lui sera fermé. Ses classes, les devoirs et les copies sont conservés."
          label="Retirer"
          destructive
          onConfirm={() => act(() => db.revokeTeacher(revoking.user_id), 'Accès retiré')}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </>
  );
};

export default AdminPage;
