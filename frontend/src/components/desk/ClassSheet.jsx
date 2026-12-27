import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button, Field, Sheet } from './kit';
import { useTeacher } from '../../context/TeacherContext';
import { codeFrom, LEVELS, LYCEE, SERIES } from '../../lib/devoirs';
import { createClass, editClass } from '../../lib/classes';
import * as sync from '../../lib/classSync';
import { human } from '../../lib/errors';

const ClassSheet = ({ klass, onClose, onSaved }) => {
  const { teacher, classes, archived, refreshClasses } = useTeacher();
  const [name, setName] = useState(klass?.name || '');
  const [code, setCode] = useState('');
  const [level, setLevel] = useState(klass?.level || '');
  const [series, setSeries] = useState(klass?.series || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = code || codeFrom(name);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Donne un nom à la classe.');
    setBusy(true);
    setError('');
    const data = { name: name.trim(), level, series: LYCEE.includes(level) ? series : '' };
    try {
      if (klass) {
        if (teacher.google) await editClass(klass, data);
        else await sync.renameSyncClass(klass.id, data.name);
      } else if (teacher.google) {
        await createClass({ ...data, code: chosen }, [...classes, ...archived]);
      } else {
        await sync.createSyncClass(chosen, data.name);
      }
      await refreshClasses();
      toast.success(klass ? 'Classe mise à jour' : 'Classe créée');
      if (!klass) onSaved(chosen);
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
        <Field label="Nom de la classe">
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Mathématiques 3e A" autoFocus />
        </Field>
        {klass ? null : (
          <Field label="Code court (rempli à partir du nom)">
            <input className="field" value={chosen} onChange={(e) => setCode(codeFrom(e.target.value) + (e.target.value.endsWith('-') ? '-' : ''))} maxLength={40} />
          </Field>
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
