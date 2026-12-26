import React, { useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import Logo from './Logo';
import { useTeacher } from '../context/TeacherContext';
import { useTheme } from '../context/ThemeContext';
import { JOKKO } from '../lib/jokkoTheme';

const TeacherLogin = () => {
  const { login, googleLogin, googleError, syncConfigured } = useTeacher();
  const { theme, toggleTheme } = useTheme();
  const [legacy, setLegacy] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(loginUser, loginPass);
    } catch (err) {
      setError(err.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`relative flex items-center justify-center px-4 ${JOKKO.page}`}>
      <Button variant="ghost" size="icon" className="absolute top-4 right-4" onClick={toggleTheme} aria-label="Thème" type="button">
        {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </Button>
      <div className={`w-full max-w-sm p-8 ${JOKKO.card} text-center`}>
        <div className="flex justify-center mb-6">
          <Logo size="lg" />
        </div>
        <h1 className="text-xl font-semibold mb-1">Portail professeur</h1>
        <p className={`text-sm mb-6 ${JOKKO.muted}`}>Messages, PDF et images vers vos classes.</p>

        <Button type="button" className={`w-full ${JOKKO.btnPrimary}`} onClick={googleLogin}>
          Se connecter avec Google
        </Button>
        <p className={`text-xs mt-2 ${JOKKO.muted}`}>Le même compte que dans SeNote, avec le rôle « Enseignant » validé.</p>
        {googleError && <p role="alert" className="text-sm text-jokko mt-3">{googleError}</p>}
        {!syncConfigured && <p className="text-xs text-amber-600 mt-3">Serveur sync non configuré.</p>}

        {legacy ? (
          <form onSubmit={submit} className="mt-6 space-y-3 text-left">
            <div className="space-y-1">
              <Label htmlFor="login">Identifiant</Label>
              <Input id="login" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} className={JOKKO.input} required autoComplete="username" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pass">Mot de passe</Label>
              <Input id="pass" type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} className={JOKKO.input} required autoComplete="current-password" />
            </div>
            {error && <p className="text-sm text-jokko">{error}</p>}
            <Button type="submit" variant="outline" className={`w-full ${JOKKO.btnGhost}`} disabled={loading}>
              {loading ? '…' : 'Connexion'}
            </Button>
          </form>
        ) : (
          <button type="button" className={`mt-6 text-sm underline ${JOKKO.muted}`} onClick={() => setLegacy(true)}>
            Ancien compte avec identifiant
          </button>
        )}
      </div>
    </div>
  );
};

export default TeacherLogin;
