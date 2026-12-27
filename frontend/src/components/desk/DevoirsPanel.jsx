import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Confirm, Field, Group, Note, Row, Sheet, State, TONES } from './kit';
import Students, { nameList } from './Students';
import { useTeacher } from '../../context/TeacherContext';
import * as db from '../../lib/senote';
import { copyState, devoirState, formatDate, formatMark, localInput, schoolYear, schoolYearLabel, toCorrect } from '../../lib/devoirs';
import { toPdfFile } from '../../lib/pdfDoc';
import { loadDraft } from '../../lib/drafts';
import { sendCorrection } from '../../lib/correction';
import { human } from '../../lib/errors';

const inAWeek = () => {
  const d = new Date(Date.now() + 7 * 86_400_000);
  d.setHours(18, 0, 0, 0);
  return localInput(d);
};

/** Un devoir : la ligne entière prend la couleur de son état. */
export const DevoirRow = ({ devoir: d, now, klass, onClick }) => {
  const state = devoirState(d, now);
  const facts = [
    klass?.name, d.targets ? `pour ${nameList(d.targets)}` : null, state.label, formatDate(d.due_at), `${d.submitted} / ${d.members} remise${d.submitted > 1 ? 's' : ''}`,
    d.late ? `${d.late} en retard` : null, toCorrect(d) ? `${toCorrect(d)} à corriger` : null,
  ];
  return (
    <Row tone={state.tone} title={d.title} detail={facts.filter(Boolean).join(' · ')} onClick={onClick}>
      <ChevronRight size={18} aria-hidden="true" className="shrink-0" />
    </Row>
  );
};

/** `classes` : une seule, elle est choisie d'office ; plusieurs, on choisit. */
export const NewDevoir = ({ classes, onClose, onCreated }) => {
  const [classId, setClassId] = useState(classes.length === 1 ? classes[0].uuid : '');
  const [form, setForm] = useState({ title: '', instructions: '', due: inAWeek(), max: '20' });
  const [students, setStudents] = useState(null); // null : toute la classe
  const [file, setFile] = useState(null);
  const members = classes.find((c) => c.uuid === classId)?.members || [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const due = new Date(form.due);
    const max = Number(form.max.replace(',', '.'));
    if (!classId) return setError('Choisis la classe.');
    if (students && !students.length) return setError('Coche au moins un élève.');
    if (!form.title.trim()) return setError('Donne un titre.');
    if (!(due.getTime() > Date.now())) return setError('La date limite doit être dans le futur.');
    if (!(max >= 1 && max <= 1000)) return setError('Choisis un barème entre 1 et 1000.');
    setBusy(true);
    setError('');
    try {
      const id = await db.createDevoir({
        classId, title: form.title, instructions: form.instructions, due: due.toISOString(), max, students,
        file: file ? await toPdfFile(file) : null, fileName: file?.name,
      });
      toast.success(!students ? 'Devoir envoyé à la classe' : students.length > 1 ? `Devoir envoyé à ${students.length} élèves` : 'Devoir envoyé à un élève');
      await onCreated(id);
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <Sheet title="Nouveau devoir" description={classes.length === 1 ? classes[0].name : undefined} onClose={onClose}>
      <form onSubmit={submit}>
        {classes.length > 1 ? (
          <Field label="Classe">
            <select className="field" value={classId} onChange={(e) => { setClassId(e.target.value); setStudents(null); }} autoFocus>
              <option value="">Choisir…</option>
              {classes.map((c) => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
            </select>
          </Field>
        ) : null}
        {classId ? <Students members={members} value={students} onChange={setStudents} /> : null}
        <Field label="Titre"><input className="field" value={form.title} onChange={change('title')} maxLength={120} autoFocus={classes.length === 1} /></Field>
        <Field label="Consignes"><textarea className="field py-2.5" rows={4} value={form.instructions} onChange={change('instructions')} maxLength={4000} /></Field>
        <Field label="Sujet (PDF ou image, facultatif)">
          <input className="field py-2.5 text-[14px]" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </Field>
        <div className="flex flex-wrap gap-3">
          <Field label="Date limite" className="min-w-0 flex-1 basis-52"><input className="field" type="datetime-local" value={form.due} onChange={change('due')} /></Field>
          <Field label="Noté sur" className="w-24"><input className="field" inputMode="decimal" value={form.max} onChange={change('max')} /></Field>
        </div>
        {error ? <p role="alert" className="mb-3 text-[14px] text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Envoi…' : students ? 'Envoyer aux élèves choisis' : 'Envoyer à la classe'}</Button>
      </form>
    </Sheet>
  );
};

export const DevoirDetail = ({ devoir, now, className, onBack, onCorrect, onChanged }) => {
  const { pulse } = useTeacher();
  const [copies, setCopies] = useState(null);
  const [error, setError] = useState('');
  const [due, setDue] = useState(() => localInput(new Date(devoir.due_at)));
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setCopies(await db.copiesOf(devoir.id));
      setError('');
    } catch (e) {
      setError(human(e));
    }
  }, [devoir.id]);
  // Une remise de plus (liste rafraîchie) : les copies sont relues.
  useEffect(() => {
    load();
  }, [load, devoir.submitted, pulse]);

  const run = (label, action) => async () => {
    setBusy(label);
    try {
      await action();
    } catch (e) {
      toast.error(human(e));
    }
    await Promise.all([load(), onChanged()]);
    setBusy('');
  };

  const openSujet = async () => {
    // Fenêtre ouverte pendant le geste, sinon le navigateur la bloque.
    const win = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await db.downloadFile(devoir.file_path));
      if (win) win.location = url;
      else window.location.assign(url);
    } catch (e) {
      win?.close();
      toast.error(human(e));
    }
  };

  const ready = (copies || []).filter((c) => c.graded_at && !c.returned_at);
  const returnAll = run('all', async () => {
    // Des traits ajoutés après la note sont envoyés avant de renvoyer les copies.
    for (const c of ready) {
      const draft = loadDraft(devoir.id, c);
      if (draft.dirty) await sendCorrection(devoir.id, c, draft, { mark: c.mark, comment: c.comment });
    }
    const n = await db.returnCopies(devoir.id);
    toast.success(`${n} copie${n > 1 ? 's' : ''} renvoyée${n > 1 ? 's' : ''}`);
  });

  return (
    <>
      <Button variant="plain" className="-ml-3 mb-1" onClick={onBack}><ChevronLeft size={18} aria-hidden="true" /> Retour</Button>
      <div data-tone={devoirState(devoir, now).tone} className={`mb-4 rounded-2xl p-4 ${TONES[devoirState(devoir, now).tone]}`}>
        <h1 className="break-words type-title">{devoir.title}</h1>
        {className ? <p className="type-callout">{className}{devoir.targets ? ` · pour ${nameList(devoir.targets) || 'un élève parti'}` : ''}</p> : null}
        <p className="mt-1 font-semibold tabular-nums">{devoirState(devoir, now).label}</p>
        <p className="text-[14px]">À rendre le {formatDate(devoir.due_at)} · noté sur {devoir.max_mark}</p>
        {devoir.instructions ? <p className="mt-2 whitespace-pre-wrap">{devoir.instructions}</p> : null}
        {devoir.file_path ? <Button className="mt-3 bg-surface text-label active:bg-surface" onClick={openSujet}>Voir le sujet</Button> : null}
      </div>

      {devoir.removed ? (
        <Note action={<Button variant="primary" onClick={run('restore', () => db.restoreDevoir(devoir.id))}>Restaurer le devoir</Button>}>
          Devoir supprimé : les copies, les notes et les corrections sont conservées.
        </Note>
      ) : devoir.archived ? (
        <Note>Classe archivée : restaure-la pour recevoir de nouvelles remises.</Note>
      ) : null}
      {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}

      <Group title={copies ? `Copies · ${copies.filter((c) => c.file_path).length} sur ${copies.length}` : 'Copies'} empty={copies ? (devoir.targets ? 'L’élève choisi n’est plus dans la classe.' : 'Aucun élève dans cette classe.') : 'Chargement…'}>
        {(copies || []).map((c) => (
          <Row
            key={c.student_id}
            title={c.name}
            detail={c.file_path ? `${formatDate(c.submitted_at)}${c.late ? ' · en retard' : ''}${c.mark !== null ? ` · ${formatMark(c.mark, devoir.max_mark)}` : ''}` : 'Aucune copie'}
            onClick={c.file_path ? () => onCorrect(c.student_id) : undefined}
          >
            <State state={copyState(c)} />
            {c.file_path ? <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" /> : null}
          </Row>
        ))}
      </Group>
      {ready.length ? (
        <Button variant="primary" className="mb-6 w-full" onClick={returnAll} disabled={Boolean(busy)}>
          {busy === 'all' ? 'Envoi…' : `Renvoyer les copies notées (${ready.length})`}
        </Button>
      ) : null}

      {devoir.removed || devoir.archived ? null : (
        <div className="card p-4">
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Changer la date limite" className="mb-0 min-w-0 flex-1 basis-52">
              <input type="datetime-local" className="field" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <Button
              disabled={!due || new Date(due).getTime() === Date.parse(devoir.due_at) || Boolean(busy)}
              onClick={run('due', async () => {
                await db.updateDevoir(devoir.id, { title: devoir.title, instructions: devoir.instructions, due: new Date(due).toISOString() });
                toast.success('Date limite changée');
              })}
            >
              Changer
            </Button>
          </div>
          <Button variant="destructive" className="mt-3" onClick={() => setDeleting(true)}>Supprimer le devoir</Button>
        </div>
      )}
      {deleting ? (
        <Confirm
          title={`Supprimer « ${devoir.title} » ?`}
          description="Il disparaît pour les élèves qui n’ont rien remis. Les copies, les notes et les corrections sont gardées, et tu peux le restaurer."
          label="Supprimer"
          destructive
          onConfirm={run('delete', () => db.deleteDevoir(devoir.id))}
          onClose={() => setDeleting(false)}
        />
      ) : null}
    </>
  );
};

/** Les devoirs d'une classe, par année scolaire. */
const DevoirsPanel = ({ klass, onOpen }) => {
  const { devoirs, devoirsError, refreshDevoirs } = useTeacher();
  const [creating, setCreating] = useState(false);
  const [year, setYear] = useState(null);
  const now = Date.now() + (devoirs?.offset || 0);
  const thisYear = schoolYear(now);
  const shown = year ?? thisYear;
  const all = (devoirs?.list || []).filter((d) => d.class_id === klass.uuid);

  const years = [...new Set([thisYear, ...all.map((d) => schoolYear(d.due_at))])].sort((a, b) => b - a);
  const inYear = all.filter((d) => schoolYear(d.due_at) === shown);
  const card = (d) => <DevoirRow key={d.id} devoir={d} now={now} onClick={() => onOpen(d.id)} />;

  return (
    <>
      {devoirsError ? <Note action={<Button onClick={refreshDevoirs}>Réessayer</Button>}>{devoirsError}</Note> : null}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[13px] text-label-2">
          Année scolaire
          <select className="field w-auto" value={shown} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{schoolYearLabel(y)}{y < thisYear ? ' · archive' : ''}</option>)}
          </select>
        </label>
        {klass.uuid ? <Button variant="primary" onClick={() => setCreating(true)}><Plus size={18} aria-hidden="true" /> Nouveau devoir</Button> : null}
      </div>
      {shown < thisYear ? <Note>Archive {schoolYearLabel(shown)} : devoirs, copies et notes sont conservés.</Note> : null}
      <Group empty={!devoirs ? 'Chargement…' : 'Aucun devoir cette année.'}>{inYear.filter((d) => !d.removed).map(card)}</Group>
      {inYear.some((d) => d.removed) ? <Group title="Devoirs supprimés">{inYear.filter((d) => d.removed).map(card)}</Group> : null}
      {creating ? (
        <NewDevoir
          classes={[klass]}
          onClose={() => setCreating(false)}
          onCreated={async () => {
            await refreshDevoirs();
            setCreating(false);
            setYear(null);
          }}
        />
      ) : null}
    </>
  );
};

export default DevoirsPanel;
