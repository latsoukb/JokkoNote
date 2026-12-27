import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button, Field } from './kit';
import GeminiKey from './GeminiKey';
import { askSenia } from '../../lib/senia';
import { geminiFirst, loadKey } from '../../lib/gemini';
import { formatMark } from '../../lib/devoirs';
import { human } from '../../lib/errors';

const fr = (n) => String(n).replace('.', ',');
const key = (id) => `jokko-bareme:${id}`;

/** La proposition de SeNia. Rien n'entre dans la note sans que l'enseignant le reprenne, puis enregistre. */
const SeniaHelp = ({ devoir, copy, onMark, onComment }) => {
  const [bareme, setBareme] = useState(() => localStorage.getItem(key(devoir.id)) || '');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);

  const ask = async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await askSenia(devoir, copy, bareme));
    } catch (e) {
      setError(human(e, 'SeNia n’a pas pu lire cette copie.'));
    }
    setBusy(false);
  };

  const s = result?.suggestion;
  return (
    <section aria-label="SeNia" className="mt-5 rounded-2xl bg-fill/10 p-3">
      <h3 className="flex items-center gap-2 font-semibold"><Sparkles size={18} aria-hidden="true" /> SeNia</h3>
      <p className="mt-1 text-[13px] text-label-2">
        Elle lit le sujet et la copie, repère des erreurs et propose une note. Toi seul décides. Le sujet et la copie, sans le nom du compte, sont envoyés à un service d’IA extérieur.
      </p>
      <Field label="Barème : points de chaque question" className="mt-2">
        <textarea
          className="field py-2 text-[14px]"
          rows={3}
          maxLength={3000}
          value={bareme}
          placeholder="Q1 : 4 points, AB = 5 cm…"
          onChange={(e) => {
            setBareme(e.target.value);
            localStorage.setItem(key(devoir.id), e.target.value);
          }}
        />
      </Field>
      <p className="-mt-2 mb-2 text-[13px] text-label-2">Inutile si les points sont écrits sur le sujet. Sans barème, SeNia ne donne pas de note.</p>
      <Button className="w-full" onClick={ask} disabled={busy}>{busy ? 'SeNia lit la copie…' : s ? 'Relire la copie' : 'Pré-corriger avec SeNia'}</Button>
      {error ? <p role="alert" className="mt-2 text-[14px] text-accent-text">{error}</p> : null}
      <Button variant="plain" className="mt-1 w-full" onClick={() => setConnecting(true)}>
        {loadKey() ? (geminiFirst() ? 'Gemini corrige' : 'Gemini en secours') : 'Connecte Gemini'}
      </Button>
      {connecting ? <GeminiKey onClose={() => setConnecting(false)} /> : null}
      {s ? (
        <div className="mt-3 text-[14px]" data-testid="senia-suggestion">
          <p className="font-semibold">À vérifier : SeNia peut se tromper, surtout sur l’écriture manuscrite.</p>
          {result.viaGemini ? <p className="text-label-2">Lu par Gemini, avec ta clé.</p> : null}
          {result.left != null ? <p className="text-label-2">Il te reste {result.left} message{result.left > 1 ? 's' : ''} SeNia aujourd’hui.</p> : null}
          {s.unreadable ? <p className="text-label-2">Non lu : {s.unreadable}</p> : null}
          {s.questions.length ? (
            <ul className="mt-2 space-y-2">
              {s.questions.map((q, i) => (
                <li key={i} className="rounded-xl bg-surface p-2.5">
                  <span className="flex justify-between gap-2 font-semibold">
                    <span className="min-w-0 break-words">{q.question}</span>
                    {q.got !== null ? <span className="shrink-0 tabular-nums">{fr(q.got)} / {fr(q.of)}</span> : null}
                  </span>
                  {q.statement ? <span className="block text-label-2">Sujet : {q.statement}</span> : null}
                  <span className="block text-label-2">
                    {q.state === 'lu' ? `L’élève a écrit : « ${q.answer} »` : q.state === 'vide' ? 'L’élève n’a rien écrit.' : 'Réponse non lue : à corriger par toi.'}
                  </span>
                  {q.state === 'lu' ? <span className="block">{q.issue || 'Aucune erreur repérée.'}</span> : null}
                  {q.advice ? <span className="block text-label-2">À revoir : {q.advice}</span> : null}
                </li>
              ))}
            </ul>
          ) : s.errors.length ? (
            <ul className="mt-2 space-y-2">
              {s.errors.map((e, i) => (
                <li key={i} className="rounded-xl bg-surface p-2.5">
                  {e.where ? <span className="font-semibold">{e.where} · </span> : null}{e.issue}
                  {e.advice ? <span className="block text-label-2">À revoir : {e.advice}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {!s.questions.length && s.points.length ? (
            <p className="mt-2 tabular-nums">{s.points.map((p) => `${p.question} : ${fr(p.got)}/${fr(p.of)}`).join(' · ')}</p>
          ) : null}
          {s.mark !== null ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold tabular-nums">Note proposée : {formatMark(s.mark, devoir.max_mark)}</p>
              <Button onClick={() => onMark(fr(s.mark))}>Reprendre la note</Button>
            </div>
          ) : (
            <div className="mt-3">
              <p className="font-semibold">Pas de note proposée</p>
              <ul className="list-disc pl-5 text-label-2">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
          {s.comment ? (
            <div className="mt-2">
              <p>« {s.comment} »</p>
              <Button variant="plain" onClick={() => onComment(s.comment)}>Reprendre l’appréciation</Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

export default SeniaHelp;
