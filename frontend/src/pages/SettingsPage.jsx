import React, { useState } from 'react';
import { ChevronRight, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import Avatar from '../components/Avatar';
import GeminiKey from '../components/desk/GeminiKey';
import { Button, Confirm, Field, Group, PageHead, Row, Segmented, Sheet, Switch } from '../components/desk/kit';
import { useTeacher } from '../context/TeacherContext';
import { useTheme } from '../context/ThemeContext';
import { geminiFirst, loadKey } from '../lib/gemini';
import { disablePush, enablePush, pushState } from '../lib/push';
import { human } from '../lib/errors';

const PUSH = {
  on: 'Demandes d’adhésion et copies remises, sur cet appareil.',
  off: 'Demandes d’adhésion et copies remises, sur cet appareil.',
  install: 'Sur iPhone et iPad : Partager, « Sur l’écran d’accueil », puis reviens ici.',
  denied: 'Bloquées par le navigateur : autorise-les dans ses réglages.',
  unsupported: 'Ce navigateur ne sait pas les recevoir.',
};

const NameSheet = ({ onClose }) => {
  const { teacher, rename } = useTeacher();
  const [name, setName] = useState(teacher.displayName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await rename(name.trim());
      toast.success('Nom enregistré');
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Ton nom" description="Celui que voient tes élèves. C’est aussi ton nom dans SeNote." onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Nom affiché">
          <input className="field" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} minLength={2} maxLength={40} required autoComplete="name" autoFocus />
        </Field>
        {error ? <p role="alert" className="mb-3 type-callout text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || name.trim().length < 2}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </form>
    </Sheet>
  );
};

const SchoolSheet = ({ ask, onClose }) => {
  const [form, setForm] = useState({ name: '', city: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await ask(form.name, form.city);
      toast.success('Demande envoyée');
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Administrer une école" description="La demande est vérifiée avant d’ouvrir l’emploi du temps." onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nom de l’école"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={120} required autoFocus /></Field>
        <Field label="Ville"><input className="field" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} required /></Field>
        {error ? <p role="alert" className="mb-3 type-callout text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Envoi…' : 'Demander'}</Button>
      </form>
    </Sheet>
  );
};

/** Profil, apparence, notifications, correction, déconnexion. */
const SettingsPage = () => {
  const { teacher, admin, logout, askAccess, askSchoolAccess } = useTeacher();
  const { choice, setChoice } = useTheme();
  const [push, setPush] = useState(pushState);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null); // 'name' | 'gemini' | 'leave'

  const togglePush = async (on) => {
    setBusy(true);
    try {
      if (on) await enablePush();
      else await disablePush();
    } catch (e) {
      toast.error(human(e, 'Les notifications n’ont pas pu être changées.'));
    }
    setPush(pushState());
    setBusy(false);
  };

  const school = teacher.school || {};
  const status = teacher.approved ? 'Enseignant vérifié' : null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHead title="Profil et réglages" />

      <section aria-label="Profil" className="card mb-6 flex flex-wrap items-center gap-4 p-5">
        <Avatar name={teacher.displayName} photo={teacher.photo} size={76} />
        <div className="min-w-0 flex-1 basis-44">
          <p className="break-words type-title">{teacher.displayName}</p>
          {teacher.email ? <p className="break-all type-callout text-label-2">{teacher.email}</p> : null}
          <p className="mt-1 type-footnote font-semibold text-accent-text">{[status, school.status === 'approved' && `Administration : ${school.school}`, admin !== null && 'Administrateur SeNote'].filter(Boolean).join(' · ')}</p>
        </div>
        <Button onClick={() => setSheet('name')}>Modifier le nom</Button>
      </section>
      <p className="-mt-4 mb-6 px-1 type-footnote text-label-2">Ta photo est celle de ton compte Google.</p>

      {!teacher.approved ? (
        <Group title="Enseigner">
          <Row title={teacher.pending ? 'Demande envoyée' : 'Accès enseignant'} detail={teacher.pending ? 'Elle est dans Administration, à valider.' : 'Pour créer tes propres classes.'}>
            {teacher.pending ? null : <Button variant="primary" onClick={() => askAccess().catch((e) => toast.error(human(e)))}>Demander</Button>}
          </Row>
        </Group>
      ) : null}

      {school.status !== 'approved' ? (
        <Group title="Administrer une école">
          <Row title={school.status === 'pending' ? 'Demande envoyée' : 'Emploi du temps d’une école'} detail={school.status === 'pending' ? `${school.school}. Elle attend sa validation.` : 'Pour la direction ou le secrétariat : horaires des classes et jours sans cours.'}>
            {school.status === 'pending' ? null : <Button onClick={() => setSheet('school')}>Demander</Button>}
          </Row>
        </Group>
      ) : null}

      <h2 className="mb-2 px-1 type-headline">Apparence</h2>
      <Segmented label="Apparence" value={choice} onChange={setChoice} items={[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]} />

        <Group title="Notifications">
          <li><Switch label="Me prévenir" detail={PUSH[push]} checked={push === 'on'} disabled={busy || !['on', 'off'].includes(push)} onChange={togglePush} /></li>
        </Group>

      {teacher.approved ? (
        <Group title="Correction avec SeNia" footer="La clé reste sur cet appareil.">
          <Row
            title={loadKey() ? 'Gemini est connecté' : 'Connecte Gemini'}
            detail={loadKey() ? (geminiFirst() ? 'Il corrige toujours.' : 'Il prend le relais quand SeNia se repose.') : 'Ta clé gratuite, pour continuer quand SeNia se repose.'}
            onClick={() => setSheet('gemini')}
          >
            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
          </Row>
        </Group>
      ) : null}

      <Group title="Compte">
        <Row title="Se déconnecter" detail="Tes classes et tes corrections envoyées sont gardées." onClick={() => setSheet('leave')}>
          <LogOut size={18} aria-hidden="true" className="shrink-0 text-label-2" />
        </Row>
      </Group>

      {sheet === 'school' ? <SchoolSheet ask={askSchoolAccess} onClose={() => setSheet(null)} /> : null}
      {sheet === 'name' ? <NameSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'gemini' ? <GeminiKey onClose={() => setSheet(null)} /> : null}
      {sheet === 'leave' ? (
        <Confirm title="Se déconnecter ?" description="Envoie d’abord tes corrections en cours : les traits non enregistrés ne sont que sur cet appareil." label="Se déconnecter" onConfirm={logout} onClose={() => setSheet(null)} />
      ) : null}
    </div>
  );
};

export default SettingsPage;
