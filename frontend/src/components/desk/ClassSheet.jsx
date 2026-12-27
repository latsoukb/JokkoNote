import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button, Field, Sheet } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { LEVELS, LYCEE, SERIES, SUBJECTS } from '../../lib/devoirs';
import { createClass, editClass } from '../../lib/classes';
import * as sync from '../../lib/classSync';

// L'école revient d'une classe à l'autre : on ne la retape pas.
const SCHOOL_KEY = 'jokko-school';
const lastSchool = () => {
  try {
    return localStorage.getItem(SCHOOL_KEY) || '';
  } catch {
    return '';
  }
};
import { human } from '../../lib/errors';

const ClassSheet = ({ klass, onClose, onSaved }) => {
  const { teacher, refreshClasses } = useTeacher();
  const [name, setName] = useState(klass?.name || '');
  const [school, setSchool] = useState(lastSchool);
  const [subject, setSubject] = useState('');
  const [group, setGroup] = useState('');
  const [level, setLevel] = useState(klass?.level || '');
  const [series, setSeries] = useState(klass?.series || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (klass && !name.trim()) return setError('Donne un nom à la classe.');
    if (!klass && (school.trim().length < 2 || subject.trim().length < 2 || !group.trim())) {
      return setError('Remplis l’école, la matière et la classe.');
    }
    setBusy(true);
    setError('');
    const data = { name: name.trim(), level, series: LYCEE.includes(level) ? series : '' };
    try {
      if (klass) {
        if (teacher.google) await editClass(klass, data);
        else await sync.renameSyncClass(klass.id, data.name);
      } else {
        const made = await createClass({ school, subject, group, level, series: data.series });
        try {
          localStorage.setItem(SCHOOL_KEY, made.school);
        } catch {
          /* à retaper la prochaine fois */
        }
        await refreshClasses();
        toast.success('Classe créée', { description: `Code : ${made.code}`, duration: 10_000 });
        onSaved(made.code);
        onClose();
        return undefined;
      }
      await refreshClasses();
      toast.success('Classe mise à jour');
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <Sheet title={klass ? 'Modifier la classe' : 'Nouvelle classe'} description={klass ? `Code : ${klass.id}` : undefined} onClose={onClose}>
      <form onSubmit={submit}>
        {klass ? (
          <Field label="Nom de la classe">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
          </Field>
        ) : (
          <>
            <Field label="École">
              <input className="field" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} placeholder="Lycée Lamine Guèye, Dakar" autoFocus={!school} />
            </Field>
            <Field label="Matière">
              <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={60} list="subjects" placeholder="Mathématiques" autoFocus={Boolean(school)} />
              <datalist id="subjects">
                {SUBJECTS.map((s) => <option key={s} value={s} />)}
              </datalist>
            </Field>
            <Field label="Classe">
              <input className="field" value={group} onChange={(e) => setGroup(e.target.value)} maxLength={30} placeholder="3e A" />
            </Field>
          </>
        )}
        {teacher.google ? (
          <div className="flex gap-3">
            <Field label="Niveau (SeNia s’y adapte)" className="min-w-0 flex-1">
              <select className="field" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Niveau libre</option>
                {LEVELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </Field>
            {LYCEE.includes(level) ? (
              <Field label="Série" className="w-28">
                <select className="field" value={series} onChange={(e) => setSeries(e.target.value)}>
                  <option value="">—</option>
                  {SERIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
            ) : null}
          </div>
        ) : null}
        {error ? <p role="alert" className="mb-3 text-[14px] text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'Enregistrement…' : klass ? 'Enregistrer' : 'Créer la classe'}
        </Button>
      </form>
    </Sheet>
  );
};

export default ClassSheet;
