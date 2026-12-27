import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button, Field, Sheet } from './kit';
import { geminiFirst, KEY_URL, loadKey, looksLikeKey, maskKey, removeKey, saveKey, setGeminiFirst, testKey } from '../../lib/gemini';
import { human } from '../../lib/errors';

/** « Connecte Gemini », comme dans SeNote. La clé reste sur cet appareil. */
const GeminiKey = ({ onClose }) => {
  const [key, setKey] = useState(loadKey);
  const [first, setFirst] = useState(geminiFirst);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const connect = async (e) => {
    e.preventDefault();
    if (!looksLikeKey(text)) {
      setError('Ce n’est pas une clé Gemini complète : elle commence par « AQ. » ou « AIza ».');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await testKey(text);
      saveKey(text);
      setKey(loadKey());
      setText('');
    } catch (err) {
      setError(human(err, 'Le test n’a pas abouti. Réessaie.'));
    }
    setBusy(false);
  };

  return (
    <Sheet title={key ? 'Gemini est connecté' : 'Connecte Gemini'} description="L’IA de Google, avec ta clé gratuite, corrige quand SeNia se repose." onClose={onClose}>
      {key ? (
        <>
          <p className="text-[14px] text-label-2">Clé {maskKey(key)}, gardée sur cet appareil seulement.</p>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-[15px] font-medium">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[hsl(var(--accent))]"
              checked={first}
              onChange={(e) => {
                setGeminiFirst(e.target.checked);
                setFirst(e.target.checked);
              }}
            />
            Passer à Gemini
          </label>
          <p className="text-[13px] text-label-2">Allumé : Gemini corrige toujours. Éteint : il prend le relais quand ton quota du jour est atteint ou que SeNia se repose.</p>
          <Button
            variant="destructive"
            className="mt-4"
            onClick={() => {
              removeKey();
              setKey('');
              setFirst(false);
            }}
          >
            Supprimer la clé
          </Button>
        </>
      ) : (
        <form onSubmit={connect}>
          <ol className="list-decimal space-y-2 pl-5 text-[14px]">
            <li>
              <a href={KEY_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent-text underline">
                Ouvre Google AI Studio <ExternalLink size={16} aria-hidden="true" />
              </a>
              <span className="block text-label-2">Crée une clé gratuite. Ne mets pas de carte bancaire.</span>
            </li>
            <li>Copie la clé, puis colle-la ici.</li>
          </ol>
          <Field label="Ta clé Gemini" className="mt-3">
            <input
              type="password"
              className="field"
              autoComplete="off"
              spellCheck={false}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError('');
              }}
            />
          </Field>
          {error ? <p role="alert" className="mb-3 text-[14px] text-accent-text">{error}</p> : null}
          <Button type="submit" variant="primary" disabled={busy || !text.trim()}>{busy ? 'Test en cours…' : 'Tester ma clé'}</Button>
        </form>
      )}
      <p className="mt-4 text-[13px] text-label-2">
        Avec une clé gratuite, Google peut relire et réutiliser ce qui lui est envoyé, donc aussi les copies de tes élèves. Vérifie que ton établissement l’accepte.
      </p>
    </Sheet>
  );
};

export default GeminiKey;
