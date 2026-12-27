import React, { useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import Logo from './Logo';
import { Button, Field, IconButton } from './desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { useTheme } from '../context/ThemeContext';
import { human } from '../lib/errors';

const TEXT = {
  ask: ['Accès enseignant', 'Ce compte n’a pas encore d’accès enseignant. Demande-le : l’équipe SeNote vérifie chaque demande avant d’ouvrir JokkoNote.'],
  pending: ['Demande envoyée', 'Ton compte enseignant attend sa validation. Tu pourras entrer dès qu’il sera validé.'],
  rejected: ['Demande refusée', 'Ce compte n’a pas été validé comme enseignant. Si c’est une erreur, contacte l’équipe SeNote.'],
  error: ['Impossible de vérifier ton compte', ''],
};

/** Connexion, et ce qui sépare un compte Google du bureau : la validation de l'enseignant. */
const TeacherLogin = () => {
  const { gate, check, logout, login, googleLogin, askAccess } = useTeacher();
  const { theme, toggleTheme } = useTheme();
  const [legacy, setLegacy] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  const signedIn = TEXT[gate.status];

  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <IconButton icon={theme === 'dark' ? Sun : Moon} label="Changer de thème" onClick={toggleTheme} className="absolute right-3 top-3" />
      <div className="w-full max-w-sm rounded-3xl bg-surface p-7 text-center shadow-sm">
        <Logo size="lg" />
        <p className="mb-6 mt-1 text-[15px] text-label-2">Le bureau du professeur</p>

        {gate.status === 'checking' ? (
          <p className="py-4 text-label-2" role="status">Vérification…</p>
        ) : signedIn ? (
          <>
            <h1 className="text-[20px] font-bold">{signedIn[0]}</h1>
            <p className="mt-2 text-[15px] text-label-2">{gate.status === 'error' ? gate.message : signedIn[1]}</p>
            {gate.email ? <p className="mt-2 break-all text-[13px] text-label-2">{gate.email}</p> : null}
            <div className="mt-5 flex flex-col gap-2">
              {gate.status === 'ask' ? (
                <Button variant="primary" disabled={busy} onClick={() => run(askAccess)}>Demander un accès enseignant</Button>
              ) : (
                <Button variant="primary" disabled={busy} onClick={() => run(check)}>Vérifier à nouveau</Button>
              )}
              <Button variant="plain" onClick={logout}>Changer de compte</Button>
            </div>
          </>
        ) : (
          <>
            <Button variant="primary" className="w-full" onClick={() => run(googleLogin)}>Se connecter avec Google</Button>
            <p className="mt-2 text-[13px] text-label-2">Le même compte Google que dans SeNote.</p>
            {gate.message ? <p role="alert" className="mt-3 text-[14px] text-accent-text">{gate.message}</p> : null}
            {legacy ? (
              <form className="mt-6 text-left" onSubmit={(e) => { e.preventDefault(); run(() => login(name, password)); }}>
                <Field label="Identifiant">
                  <input className="field" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="username" />
                </Field>
                <Field label="Mot de passe">
                  <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
                </Field>
                <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Connexion…' : 'Connexion'}</Button>
              </form>
            ) : (
              <Button variant="plain" className="mt-4" onClick={() => setLegacy(true)}>Ancien compte avec identifiant</Button>
            )}
          </>
        )}
        {error ? <p role="alert" className="mt-3 text-[14px] text-accent-text">{error}</p> : null}
      </div>
    </main>
  );
};

export default TeacherLogin;
