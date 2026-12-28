import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button, Field, Sheet } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { LEVELS, LYCEE, SERIES, SUBJECTS } from '../../lib/devoirs';
import { createClass, editClass } from '../../lib/classes';
import { human } from '../../lib/errors';

// L'école revient d'une classe à l'autre : on ne la retape pas.
const SCHOOL_KEY = 'jokko-school';
const lastSchool = () => {
  try {
    return localStorage.getItem(SCHOOL_KEY) || '';
  } catch {
    return '';
  }
};

const schoolLabel = (s) => [s.name, s.city].filter(Boolean).join(', ');

const ClassSheet = ({ klass, onClose, onSaved }) => {
  const { schools: all, refreshClasses } = useTeacher();
  const schools = all.filter((s) => s.status === 'approved'); // les autres : demande à faire, voir JoinSchool
  const [name, setName] = useState(klass?.name || '');
  const [school, setSchool] = useState(lastSchool);
  // École inscrite : on choisit sa vraie classe, l'horaire suit. Sinon, tout s'écrit à la main.
  const [official, setOfficial] = useState(() => (schools.find((s) => s.name === lastSchool()) || (schools.length === 1 && !lastSchool() ? schools[0] : null))?.id || '');
  const [groupId, setGroupId] = useState(klass?.groupId || '');
  const place = schools.find((s) => s.id === official) || null;
  const room = place?.groups.find((g) => g.id === groupId) || null;
  const [subject, setSubject] = useState('');
  const [group, setGroup] = useState('');
  const [level, setLevel] = useState(klass?.level || '');
  const [series, setSeries] = useState(klass?.series || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (klass && !name.trim()) return setError('Donne un nom à la classe.');
    if (!klass && ((place ? 9 : school.trim().length) < 2 || subject.trim().length < 2 || !(place ? room : group.trim()))) {
      return setError('Remplis l’école, la matière et la classe.');
    }
    setBusy(true);
    setError('');
    const data = { name: name.trim(), level, series: LYCEE.includes(level) ? series : '', groupId: groupId || null };
    try {
      if (klass) {
        await editClass(klass, data);
      } else {
        const made = await createClass({ school: place?.name || school, subject, group: room?.name || group, level, series: data.series, groupId: place ? groupId : null });
        try {
          localStorage.setItem(SCHOOL_KEY, made.school);
        } catch {
          /* à retaper la prochaine fois */
        }
        await refreshClasses();
        toast.success('Classe créée', { description: made.linked ? `Code : ${made.code}` : `Code : ${made.code}. L’emploi du temps n’a pas pu être relié : ouvre « Modifier ».`, duration: 10_000 });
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
          <>
            <Field label="Nom de la classe">
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
            </Field>
            {schools.length ? (
              <Field label="Emploi du temps de l’école">
                <select className="field" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">Aucun</option>
                  {schools.map((s) => (
                    <optgroup key={s.id} label={schoolLabel(s)}>
                      {s.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Field>
            ) : null}
          </>
        ) : (
          <>
            {schools.length ? (
              <Field label="École">
                <select className="field" value={official} onChange={(e) => { setOfficial(e.target.value); setGroupId(''); }}>
                  {schools.map((s) => <option key={s.id} value={s.id}>{schoolLabel(s)}</option>)}
                  <option value="">Autre école, sans emploi du temps</option>
                </select>
              </Field>
            ) : null}
            {place ? null : <Field label={schools.length ? 'Nom de l’école' : 'École'}>
              <input className="field" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} placeholder="Lycée Lamine Guèye, Dakar" autoFocus={!school} />
            </Field>}
            <Field label="Matière">
              <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={60} list="subjects" placeholder="Mathématiques" autoFocus={Boolean(school)} />
              <datalist id="subjects">
                {SUBJECTS.map((s) => <option key={s} value={s} />)}
              </datalist>
            </Field>
            <Field label="Classe">
              {place ? (
                <select className="field" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">{place.groups.length ? 'Choisir' : 'Aucune classe : vois avec l’administration de l’école'}</option>
                  {place.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              ) : <input className="field" value={group} onChange={(e) => setGroup(e.target.value)} maxLength={30} placeholder="3e A" />}
            </Field>
          </>
        )}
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
        {error ? <p role="alert" className="mb-3 text-[14px] text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'Enregistrement…' : klass ? 'Enregistrer' : 'Créer la classe'}
        </Button>
      </form>
    </Sheet>
  );
};

export default ClassSheet;
