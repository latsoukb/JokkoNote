import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { JOKKO } from '../lib/jokkoTheme';
import { removeSeniaMember, saveSeniaClass, teacherClasses } from '../lib/senote';

const LEVELS = [
  ['ci', 'CI'], ['cp', 'CP'], ['ce1', 'CE1'], ['ce2', 'CE2'], ['cm1', 'CM1'], ['cm2', 'CM2'],
  ['6e', '6e'], ['5e', '5e'], ['4e', '4e'], ['3e', '3e'], ['2nde', '2nde'], ['1re', '1re'], ['tle', 'Terminale'],
  ['l1', 'Licence 1'], ['l2', 'Licence 2'], ['l3', 'Licence 3'], ['m1', 'Master 1'], ['m2', 'Master 2'], ['doctorat', 'Doctorat'],
];
const SERIES = ['L', 'S1', 'S2', 'S3'];
const LYCEE = ['2nde', '1re', 'tle'];
const select = 'h-11 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3';

/** Niveau de SeNia pour les élèves de la classe, code pour la rejoindre, élèves qui l'ont rejointe. */
const SeniaClass = ({ classId, name }) => {
  const [klass, setKlass] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      let found = (await teacherClasses()).find((c) => c.sync_id === classId);
      if (!found || found.name !== name) {
        await saveSeniaClass({ syncId: classId, name, level: found?.level, series: found?.series });
        found = (await teacherClasses()).find((c) => c.sync_id === classId);
      }
      setKlass(found);
    } catch (e) {
      setKlass(null);
      setError(e.message);
    }
  }, [classId, name]);

  useEffect(() => {
    load();
  }, [load]);

  const setLevel = async (level, series) => {
    try {
      await saveSeniaClass({ syncId: classId, name, level, series });
      await load();
      toast.success('Niveau enregistré');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const remove = async (member) => {
    if (!window.confirm(`Retirer ${member.name} de la classe ?`)) return;
    try {
      await removeSeniaMember(klass.id, member.user_id);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <section className={`${JOKKO.card} p-4 space-y-3`}>
      <h2 className="font-semibold">SeNia dans cette classe</h2>
      {error ? (
        <p className="text-sm text-jokko">{error} <button type="button" className="underline" onClick={load}>Réessayer</button></p>
      ) : null}
      {klass ? (
        <>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Niveau de la classe" className={select} value={klass.level || ''} onChange={(e) => setLevel(e.target.value, klass.series)}>
              <option value="">Niveau libre</option>
              {LEVELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            {LYCEE.includes(klass.level) ? (
              <select aria-label="Série" className={select} value={klass.series || ''} onChange={(e) => setLevel(klass.level, e.target.value)}>
                <option value="">Série</option>
                {SERIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            ) : null}
          </div>
          <p className="text-sm">
            Code à donner aux élèves : <span className="font-mono text-lg font-semibold tracking-widest">{klass.join_code}</span>
          </p>
          <p className={`text-xs ${JOKKO.muted}`}>Dans SeNote : Réglages, Mon rôle, Ma classe. SeNia ne donne jamais la solution.</p>
          <p className="text-sm font-medium">Comptes dans la classe ({klass.members.length})</p>
          <ul className="space-y-1">
            {klass.members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between text-sm">
                <span>{m.name}</span>
                <Button variant="ghost" size="sm" onClick={() => remove(m)}>Retirer</Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
};

export default SeniaClass;
