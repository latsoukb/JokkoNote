import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CalendarOff, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Confirm, Empty, Field, Group, IconButton, Note, PageHead, Row, Segmented, Sheet } from '../components/desk/kit';
import { useTeacher } from '../context/TeacherContext';
import * as api from '../lib/ecole';
import { human } from '../lib/errors';
import { cn } from '../lib/utils';

const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/** Aujourd'hui à l'heure de l'école, « AAAA-MM-JJ ». */
const todayIn = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Ajouter un cours à un ou plusieurs jours, ou corriger un cours. */
const LessonSheet = ({ lesson, firstDay, lessons, onSave, onClose }) => {
  const [form, setForm] = useState(lesson ? { ...lesson, days: [lesson.day] } : { days: [firstDay], start: '', end: '', subject: '', room: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setError(''); };
  const others = lessons.filter((l) => l !== lesson);
  const run = async (next) => {
    setBusy(true);
    try {
      await onSave(next);
      onClose();
    } catch (e) {
      setError(human(e));
      setBusy(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    const problem = api.lessonError(form, others);
    if (problem) return setError(problem);
    const { days, start, end, subject, room } = form;
    return run([...others, ...days.map((d) => ({ day: d, start, end, subject: subject.trim(), room: room.trim() }))]);
  };
  return (
    <Sheet title={lesson ? 'Modifier le cours' : 'Nouveau cours'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Matière"><input className="field" value={form.subject} onChange={set('subject')} maxLength={60} autoFocus /></Field>
        <fieldset className="mb-3">
          <legend className="mb-1 text-[13px] font-medium text-label-2">{lesson ? 'Jour' : 'Jours'}</legend>
          <div className="flex flex-wrap gap-1">
            {api.DAYS.map((name, i) => {
              const id = i + 1;
              const on = form.days.includes(id);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  aria-label={name}
                  onClick={() => {
                    setError('');
                    setForm({ ...form, days: lesson ? [id] : on ? form.days.filter((d) => d !== id) : [...form.days, id] });
                  }}
                  className={cn('min-h-11 min-w-0 flex-1 select-none rounded-xl type-callout font-semibold outline-none transition-transform duration-100 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent', on ? 'bg-accent text-white' : 'bg-fill/15')}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex gap-3">
          <Field label="Début" className="min-w-0 flex-1"><input type="time" className="field" value={form.start} onChange={set('start')} /></Field>
          <Field label="Fin" className="min-w-0 flex-1"><input type="time" className="field" value={form.end} onChange={set('end')} /></Field>
        </div>
        <Field label="Salle (facultatif)"><input className="field" value={form.room} onChange={set('room')} maxLength={30} /></Field>
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <div className="flex gap-2">
          {lesson ? <Button variant="destructive" disabled={busy} onClick={() => run(others)}>Supprimer</Button> : null}
          <Button type="submit" variant="primary" className="flex-1" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </div>
      </form>
    </Sheet>
  );
};

const NameSheet = ({ group, onSave, onClose }) => {
  const [name, setName] = useState(group?.name || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(name);
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title={group ? 'Renommer la classe' : 'Nouvelle classe'} description="La vraie classe de l’école : ses enseignants y relient ensuite la leur." onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nom de la classe"><input className="field" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} maxLength={30} placeholder="3e B" autoFocus /></Field>
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !name.trim()}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </form>
    </Sheet>
  );
};

/** Vacances, examen, urgence. `urgent` : aujourd'hui seulement, motif obligatoire. */
const ClosureSheet = ({ today, groups, urgent, onSave, onClose }) => {
  const [form, setForm] = useState({ from: today, to: today, label: '', group: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!form.from || !form.to || form.to < form.from) return setError('La fin doit être le même jour que le début, ou après.');
    if (urgent && form.label.trim().length < 3) return setError('Écris un motif : il reste dans le journal.');
    setBusy(true);
    try {
      await onSave(form.from, form.to, form.label, form.group);
      return onClose();
    } catch (err) {
      setError(human(err));
      return setBusy(false);
    }
  };
  return (
    <Sheet title={urgent ? 'Libérer aujourd’hui' : 'Jours sans cours'} description={urgent ? 'Le blocage s’arrête jusqu’à minuit.' : 'Vacances, fête, examen : les tablettes restent libres ces jours-là.'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Pour qui">
          <select className="field" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>
            <option value="">Toute l’école</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </Field>
        {urgent ? null : <div className="flex gap-3">
          <Field label="Du" className="min-w-0 flex-1"><input type="date" className="field" min={today} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, to: form.to < e.target.value ? e.target.value : form.to })} /></Field>
          <Field label="Au" className="min-w-0 flex-1"><input type="date" className="field" min={form.from} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></Field>
        </div>}
        <Field label={urgent ? 'Motif, gardé dans le journal' : 'Motif (facultatif)'}><input className="field" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} maxLength={60} placeholder="Vacances de Pâques" /></Field>
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Enregistrement…' : urgent ? 'Libérer' : 'Enregistrer'}</Button>
      </form>
    </Sheet>
  );
};

/** Une classe : ses sept jours, et ce que la tablette en fait. */
const GroupView = ({ group, save, act, onBack }) => {
  const [sheet, setSheet] = useState(null); // { lesson } | { day } | 'name' | 'archive' | { detach }
  const { lessons } = group;
  return (
    <>
      <Button variant="plain" className="-ml-3 mb-1" onClick={onBack}><ChevronLeft size={18} aria-hidden="true" /> Emploi du temps</Button>
      <PageHead title={group.name} detail={`${many(group.classes.length, 'enseignant')} · ${many(group.students, 'élève')}`}>
        <Button onClick={() => setSheet('name')}><Pencil size={17} aria-hidden="true" /> Renommer</Button>
        <Button onClick={() => setSheet('archive')}>Supprimer</Button>
        <Button variant="primary" onClick={() => setSheet({ day: 1 })}><Plus size={18} aria-hidden="true" /> Ajouter un cours</Button>
      </PageHead>
      <div className="grid items-start gap-x-6 lg:grid-cols-2">
        {api.DAYS.map((name, i) => {
          const list = api.lessonsOf(lessons, i + 1);
          const lock = api.lockOf(lessons, i + 1);
          return (
            <Group
              key={name}
              title={name}
              action={<IconButton icon={Plus} label={`Ajouter un cours le ${name.toLowerCase()}`} onClick={() => setSheet({ day: i + 1 })} />}
              empty="Pas de cours : tablettes libres."
              footer={lock ? `Tablettes sur SeNote seulement de ${lock[0]} à ${lock[1]}, pauses comprises.` : null}
            >
              {list.map((l) => (
                <Row key={l.start} title={l.subject} detail={[`${l.start} – ${l.end}`, l.room].filter(Boolean).join(' · ')} onClick={() => setSheet({ lesson: l })}>
                  <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
                </Row>
              ))}
            </Group>
          );
        })}
      </div>
      <Group title="Enseignants reliés" empty="Aucun. Accepte l’enseignant, puis il choisit cette classe dans la sienne." footer="L’horaire arrive sur la tablette de l’élève dès qu’un de ces enseignants l’accepte dans sa classe.">
        {group.classes.map((c) => (
          <Row key={c.id} title={c.teacher} detail={`${c.name} · ${many(c.members, 'élève')}`}>
            <Button variant="destructive" onClick={() => setSheet({ detach: c })}>Détacher</Button>
          </Row>
        ))}
        {(group.detached || []).map((c) => (
          <Row key={c.id} title={c.teacher} detail={`${c.name} · détachée`}>
            <Button onClick={() => act(() => api.reattachClass(c.id), 'Classe rattachée')}>Rattacher</Button>
          </Row>
        ))}
      </Group>
      {sheet?.day || sheet?.lesson ? <LessonSheet lesson={sheet.lesson} firstDay={sheet.day} lessons={lessons} onSave={(next) => save(group.id, group.name, next)} onClose={() => setSheet(null)} /> : null}
      {sheet === 'name' ? <NameSheet group={group} onSave={(name) => save(group.id, name, lessons)} onClose={() => setSheet(null)} /> : null}
      {sheet === 'archive' ? (
        <Confirm
          title={`Supprimer « ${group.name} » ?`}
          description="Son horaire ne bloque plus aucune tablette. Les classes des enseignants, les élèves et les devoirs restent."
          label="Supprimer"
          destructive
          onConfirm={async () => { if (await act(() => api.archiveGroup(group.id), 'Classe supprimée')) onBack(); }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.detach ? (
        <Confirm
          title={`Détacher la classe de ${sheet.detach.teacher} ?`}
          description="Ses élèves ne suivront plus cet horaire par cette classe. L’enseignant ne pourra pas la rattacher seul ; toi, si."
          label="Détacher"
          destructive
          onConfirm={() => act(() => api.detachClass(sheet.detach.id), 'Classe détachée')}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
};

/** Qui peut relier ses classes aux horaires. Refusé ou retiré, un enseignant ne revient que par l'école. */
const TeachersPanel = ({ teachers, act }) => {
  const [removing, setRemoving] = useState(null);
  const of = (status) => teachers.filter((t) => t.status === status);
  const decide = (t, ok, done) => act(() => api.decideSchoolTeacher(t.user_id, ok), done);
  return (
    <>
      <Group title="Demandes" empty="Aucune demande. L’enseignant choisit ton école dans une de ses classes." footer="Accepte seulement quelqu’un qui enseigne ici : ses élèves suivront l’horaire de l’école.">
        {of('pending').map((t) => (
          <Row key={t.user_id} title={t.name} detail={t.email}>
            <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
              <Button variant="destructive" onClick={() => decide(t, false, 'Demande refusée')}>Refuser</Button>
              <Button variant="primary" onClick={() => decide(t, true, `${t.name} est accepté`)}>Accepter</Button>
            </span>
          </Row>
        ))}
      </Group>
      <Group title="Acceptés" empty="Aucun enseignant accepté : aucun horaire ne descend sur les tablettes.">
        {of('approved').map((t) => (
          <Row key={t.user_id} title={t.name} detail={`${t.email} · ${many(t.classes, 'classe')} reliée${t.classes > 1 ? 's' : ''}`}>
            <Button variant="destructive" onClick={() => setRemoving(t)}>Retirer</Button>
          </Row>
        ))}
      </Group>
      {of('rejected').length ? (
        <Group title="Refusés ou retirés" footer="Ils ne peuvent pas redemander : toi seul peux les accepter.">
          {of('rejected').map((t) => <Row key={t.user_id} title={t.name} detail={t.email}><Button onClick={() => decide(t, true, `${t.name} est accepté`)}>Accepter</Button></Row>)}
        </Group>
      ) : null}
      {removing ? (
        <Confirm
          title={`Retirer ${removing.name} de l’école ?`}
          description="Ses élèves ne suivent plus aucun horaire par ses classes. Ses classes, ses élèves et ses devoirs restent."
          label="Retirer"
          destructive
          onConfirm={() => decide(removing, false, 'Enseignant retiré')}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
};

const LOG = {
  group_new: 'Classe créée', group_saved: 'Horaire enregistré', group_deleted: 'Classe supprimée', freed: 'Tablettes libérées', unfreed: 'Cours remis',
  teacher_in: 'Enseignant accepté', teacher_out: 'Enseignant refusé ou retiré', class_out: 'Classe détachée', class_in: 'Classe rattachée',
};
const LogPanel = ({ log }) => (
  <Group empty="Rien pour l’instant." footer="Les 50 dernières actions. Personne ne peut les effacer.">
    {log.map((l) => (
      <Row key={`${l.at}${l.action}${l.detail}`} title={LOG[l.action] || l.action} detail={[l.detail, l.by, new Date(l.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ')} />
    ))}
  </Group>
);

/** Bureau de l'administration d'une école : horaires, jours sans cours, enseignants acceptés, journal. */
const SchoolPage = ({ groupId, go }) => {
  const { pulse } = useTeacher();
  const [desk, setDesk] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('classes');
  const [sheet, setSheet] = useState(null); // 'group' | 'closure' | { today } | { remove }

  const load = useCallback(async () => {
    try {
      setDesk(await api.schoolDesk());
      setError('');
    } catch (e) {
      setError(human(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load, pulse]);

  const act = async (action, done) => {
    let ok = true;
    try {
      await action();
      toast.success(done);
    } catch (e) {
      ok = false;
      toast.error(human(e));
    }
    await load();
    return ok;
  };
  const save = async (id, name, lessons) => {
    const saved = await api.saveGroup(id, name, lessons);
    await load();
    toast.success('Horaire enregistré', { description: 'Les tablettes le reçoivent dès qu’elles ont Internet.' });
    return saved;
  };

  if (!desk) {
    return error
      ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note>
      : <p className="py-16 text-center text-label-2" role="status">Chargement…</p>;
  }
  const failed = error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null;
  const group = desk.groups.find((g) => g.id === groupId);
  if (group) return <>{failed}<GroupView key={group.id} group={group} save={save} act={act} onBack={() => go({ page: 'ecole' })} /></>;

  const today = todayIn(desk.timezone);
  const free = desk.closures.find((c) => !c.group && c.from <= today && c.to >= today);
  const teachers = desk.teachers || [];
  const asking = teachers.filter((t) => t.status === 'pending').length;
  const summary = (g) => {
    const days = api.DAYS.map((_, i) => i + 1).filter((d) => api.lockOf(g.lessons, d));
    return [days.length ? api.daysText(days) : 'Aucun cours : tablettes toujours libres', many(g.classes.length, 'enseignant'), many(g.students, 'élève')].join(' · ');
  };
  return (
    <>
      <PageHead title="Emploi du temps" detail={[desk.name, desk.city].filter(Boolean).join(', ')}>
        {tab === 'classes'
          ? desk.groups.length ? <Button variant="primary" onClick={() => setSheet('group')}><Plus size={18} aria-hidden="true" /> Nouvelle classe</Button> : null
          : tab === 'jours' ? <Button variant="primary" onClick={() => setSheet('closure')}><Plus size={18} aria-hidden="true" /> Ajouter des jours</Button> : null}
      </PageHead>
      {failed}
      {free ? <Note>Pas de cours aujourd’hui{free.label ? ` : ${free.label}` : ''}. Les tablettes sont libres.</Note> : null}
      <Segmented label="Emploi du temps" value={tab} onChange={setTab} items={[['classes', 'Classes', desk.groups.length], ['jours', 'Jours sans cours', desk.closures.length], ['enseignants', asking ? `Enseignants · ${asking} demande${asking > 1 ? 's' : ''}` : 'Enseignants', asking ? 0 : teachers.length], ['journal', 'Journal']]} />
      {asking && tab === 'classes' ? <Note action={<Button onClick={() => setTab('enseignants')}>Voir</Button>}>{many(asking, 'enseignant')} attend{asking > 1 ? 'ent' : ''} ta réponse.</Note> : null}
      {tab === 'enseignants' ? <TeachersPanel teachers={teachers} act={act} /> : tab === 'journal' ? <LogPanel log={desk.log || []} /> : tab === 'classes' ? (
        desk.groups.length ? (
          <Group footer="Pendant les cours, la tablette n’ouvre que SeNote. Après le dernier cours, elle est libre.">
            {desk.groups.map((g) => (
              <Row key={g.id} title={g.name} detail={summary(g)} onClick={() => go({ page: 'ecole', groupe: g.id })}>
                <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
              </Row>
            ))}
          </Group>
        ) : (
          <Empty icon={CalendarDays} title="Ajoute ta première classe" action={<Button variant="primary" onClick={() => setSheet('group')}>Nouvelle classe</Button>}>
            Mets l’horaire de chaque classe. Les tablettes de ses élèves restent sur SeNote pendant les cours.
          </Empty>
        )
      ) : (
        <>
          <Group title="À venir" empty="Aucun jour sans cours prévu.">
            {desk.closures.map((c) => (
              <Row key={c.id} title={c.label || 'Pas de cours'} detail={[c.group_name || 'Toute l’école', c.from === c.to ? day(c.from) : `${day(c.from)} – ${day(c.to)}`].join(' · ')}>
                <IconButton icon={Trash2} label="Supprimer ces jours" onClick={() => setSheet({ remove: c })} />
              </Row>
            ))}
          </Group>
          {free ? null : (
            <Group footer="Une tablette sans Internet garde l’horaire normal jusqu’à sa prochaine connexion.">
              <Row leading={<CalendarOff size={20} aria-hidden="true" className="shrink-0 text-label-2" />} title="Libérer les tablettes aujourd’hui" detail="Cours annulés, examen, urgence : une classe ou toute l’école, jusqu’à minuit." onClick={() => setSheet({ today: true })}>
                <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
              </Row>
            </Group>
          )}
        </>
      )}
      {sheet === 'group' ? <NameSheet onSave={async (name) => go({ page: 'ecole', groupe: await save(null, name, []) })} onClose={() => setSheet(null)} /> : null}
      {sheet === 'closure' || sheet?.today ? (
        <ClosureSheet
          today={today}
          groups={desk.groups}
          urgent={Boolean(sheet.today)}
          onSave={async (from, to, label, group) => { await api.addClosure(from, to, label, group); await load(); toast.success(sheet.today ? 'Tablettes libérées aujourd’hui' : 'Jours ajoutés'); }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.remove ? (
        <Confirm title="Remettre les cours ces jours-là ?" description={sheet.remove.from <= today ? 'Le blocage reprend tout de suite s’il est l’heure des cours.' : undefined} label="Remettre" onConfirm={() => act(() => api.removeClosure(sheet.remove.id), 'Cours remis')} onClose={() => setSheet(null)} />
      ) : null}
    </>
  );
};

export default SchoolPage;
