import React, { useState } from 'react';
import Avatar from './Avatar';
import EntryScreen from './entry/EntryScreen';
import { Button, Field } from './desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { enablePush, pushState } from '../lib/push';
import { human } from '../lib/errors';

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

const TEXT = {
  ask: ['Demande ton accès', 'Chaque enseignant est vérifié avant d’entrer. Un geste suffit.'],
  pending: ['Demande envoyée', 'Ton accès attend sa validation. Tu pourras entrer dès qu’il sera accepté.'],
  rejected: ['Demande refusée', 'Cet accès n’a pas été accepté. Si c’est une erreur, refais une demande ou contacte l’administrateur.'],
  error: ['Compte non vérifié', ''],
};

/** Connexion, puis ce qui sépare un compte Google du bureau : l'accès enseignant. */
const TeacherLogin = () => {
  const { gate, check, logout, login, googleLogin, askAccess } = useTeacher();
  const [legacy, setLegacy] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState(pushState);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(human(e));
    } finally {
      setBusy(false);
    }
  };
  const alert = error || gate.message;
  const Alert = alert ? <p role="alert" className="mt-3 type-callout font-medium text-accent-text">{alert}</p> : null;

  if (gate.status === 'checking') {
    return <EntryScreen><p className="entry-note text-label-2" role="status">Vérification du compte…</p></EntryScreen>;
  }

  const [title, text] = TEXT[gate.status] || [];
  if (title) {
    return (
      <EntryScreen footer={<button type="button" onClick={logout}>Changer de compte</button>}>
        {gate.email ? (
          <div className="mt-6 flex items-center gap-3">
            <Avatar name={gate.name} photo={gate.photo} size={44} />
            <span className="min-w-0">
              <span className="block truncate type-headline">{gate.name}</span>
              <span className="block truncate type-footnote text-label-2">{gate.email}</span>
            </span>
          </div>
        ) : null}
        <h2 className="mt-5 type-title">{title}</h2>
        {text ? <p className="mt-1 type-body text-label-2">{text}</p> : null}
        {Alert}
        <Button
          variant="primary"
          className="entry-cta mt-5 w-full"
          disabled={busy}
          onClick={() => run(gate.status === 'ask' || gate.status === 'rejected' ? askAccess : check)}
        >
          {gate.status === 'ask' ? 'Demander l’accès' : gate.status === 'rejected' ? 'Refaire une demande' : 'Vérifier à nouveau'}
        </Button>
        {gate.status === 'pending' && push === 'off' ? (
          <Button variant="plain" className="mt-2 w-full" disabled={busy} onClick={() => run(async () => setPush(await enablePush()))}>Me prévenir de la réponse</Button>
        ) : null}
        {gate.status === 'pending' && push === 'on' ? <p className="mt-3 type-callout text-label-2">Une notification arrivera ici avec la réponse.</p> : null}
      </EntryScreen>
    );
  }

  return (
    <EntryScreen footer={legacy ? null : <button type="button" onClick={() => setLegacy(true)}>Ancien compte avec identifiant</button>}>
      <Button variant="primary" className="entry-cta entry-action w-full" disabled={busy} onClick={() => run(googleLogin)}>
        <span className="entry-google"><GoogleMark /></span>
        Se connecter avec Google
      </Button>
      {legacy ? null : <p className="entry-note text-label-2">Classes, devoirs, copies et notes au même endroit.</p>}
      {Alert}
      {legacy ? (
        <form className="mt-6" onSubmit={(e) => { e.preventDefault(); run(() => login(name, password)); }}>
          <Field label="Identifiant">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="username" autoFocus />
          </Field>
          <Field label="Mot de passe">
            <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setLegacy(false)}>Annuler</Button>
            <Button type="submit" className="flex-1" disabled={busy}>{busy ? 'Connexion…' : 'Entrer'}</Button>
          </div>
        </form>
      ) : null}
    </EntryScreen>
  );
};

export default TeacherLogin;
