import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import Avatar from '../components/Avatar';
import { Button, Confirm, Field, Group, Note, PageHead, Row, Segmented, Sheet } from '../components/desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { formatDate, levelLabel } from '../lib/devoirs';
import Tablets from '../components/desk/Tablets';
import * as ecole from '../lib/ecole';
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
  const [freeing, setFreeing] = useState(null); // { id, name, reason }

  const load = useCallback(async () => {
    try {
      const [overview, schools, batches] = await Promise.all([db.adminOverview(), ecole.adminSchools(), ecole.adminTablets()]);
      setData({ ...overview, asks: schools.requests, schools: schools.schools, batches });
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
      <PageHead title="Administration" detail="Accès, écoles et tablettes" />
      {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}
      {!data && !error ? <p className="py-16 text-center text-label-2" role="status">Chargement…</p> : null}
      {data ? (
        <Segmented
          label="Administration"
          value={tab}
          onChange={setTab}
          items={[['demandes', 'Demandes', data.requests.length + data.asks.length], ['enseignants', 'Enseignants', data.teachers.length], ['classes', 'Classes', data.classes.length], ['ecoles', 'Écoles', data.schools.length], ['tablettes', 'Tablettes', data.batches.length]]}
        />
      ) : null}
      {data && tab === 'demandes' ? (
        <>
          {data.asks.length ? (
            <Group title="Administration d’école" footer="Vérifie auprès de l’école que cette personne y travaille : elle pourra bloquer et libérer ses tablettes.">
              {data.asks.map((r) => (
                <Row key={r.user_id} leading={<Avatar name={r.name} />} title={r.name} detail={`${r.school}, ${r.city} · ${r.email}${r.joins ? ' · rejoint une école déjà inscrite' : ''}`}>
                  <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                    <Button variant="destructive" disabled={busy} onClick={() => act(() => ecole.decideSchool(r, false), 'Demande refusée')}>Refuser</Button>
                    <Button variant="primary" disabled={busy} onClick={() => act(() => ecole.decideSchool(r, true), `${r.name} peut entrer`)}>Valider</Button>
                  </span>
                </Row>
              ))}
            </Group>
          ) : null}
          <Group title="Enseignants" empty="Aucune demande en attente.">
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
      {data && tab === 'ecoles' ? (
        data.schools.length ? data.schools.map((s) => (
          <Group key={s.id} title={[s.name, s.city].filter(Boolean).join(', ')} empty="Aucun administrateur." footer={many(s.groups, 'classe')}>
            {s.admins.map((a) => (
              <Row key={a.user_id} leading={<Avatar name={a.name} />} title={a.name} detail={a.email}>
                <Button variant="destructive" disabled={busy} onClick={() => setRevoking({ ...a, school: s.name })}>Retirer</Button>
              </Row>
            ))}
            <Row title="Libérer ses tablettes aujourd’hui" detail="Secours : l’école ne répond pas, ou son horaire est faux.">
              <Button disabled={busy} onClick={() => setFreeing({ id: s.id, name: s.name, reason: '' })}>Libérer</Button>
            </Row>
          </Group>
        )) : <Group empty="Aucune école inscrite. Son administration fait sa demande dans JokooNote." />
      ) : null}
      {data && tab === 'tablettes' ? <Tablets batches={data.batches} reload={load} /> : null}
      {freeing ? (
        <Sheet title={`Libérer ${freeing.name} ?`} description="Toutes ses tablettes, jusqu’à minuit. L’école le voit dans son journal, avec le motif." onClose={() => setFreeing(null)}>
          <form onSubmit={(e) => { e.preventDefault(); act(() => ecole.freeSchool(freeing.id, freeing.reason), 'Tablettes libérées aujourd’hui'); setFreeing(null); }}>
            <Field label="Motif"><input className="field" value={freeing.reason} onChange={(e) => setFreeing({ ...freeing, reason: e.target.value })} maxLength={60} autoFocus /></Field>
            <Button type="submit" variant="primary" className="w-full" disabled={freeing.reason.trim().length < 3}>Libérer</Button>
          </form>
        </Sheet>
      ) : null}
      {revoking ? (
        <Confirm
          title={`Retirer l’accès de ${revoking.name} ?`}
          description={revoking.school ? `L’emploi du temps de ${revoking.school} est conservé et continue de s’appliquer.` : 'JokooNote lui sera fermé. Ses classes, les devoirs et les copies sont conservés.'}
          label="Retirer"
          destructive
          onConfirm={() => act(() => (revoking.school ? ecole.revokeSchool(revoking.user_id) : db.revokeTeacher(revoking.user_id)), 'Accès retiré')}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </>
  );
};

export default AdminPage;
