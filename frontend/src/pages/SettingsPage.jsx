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

/** Profil, apparence, notifications, correction, déconnexion. */
const SettingsPage = () => {
  const { teacher, admin, logout, askAccess } = useTeacher();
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

  const status = !teacher.google ? 'Ancien compte : messages seulement' : teacher.approved ? 'Enseignant vérifié' : 'Accès enseignant non demandé';

  return (
    <div className="mx-auto max-w-2xl">
      <PageHead title="Profil et réglages" />

      <section aria-label="Profil" className="card mb-6 flex flex-wrap items-center gap-4 p-5">
        <Avatar name={teacher.displayName} photo={teacher.photo} size={76} />
        <div className="min-w-0 flex-1 basis-44">
          <p className="break-words type-title">{teacher.displayName}</p>
          {teacher.email ? <p className="break-all type-callout text-label-2">{teacher.email}</p> : null}
          <p className="mt-1 type-footnote font-semibold text-accent-text">{[status, admin !== null && 'Administrateur'].filter(Boolean).join(' · ')}</p>
        </div>
        {teacher.google ? <Button onClick={() => setSheet('name')}>Modifier le nom</Button> : null}
      </section>
      {teacher.google ? <p className="-mt-4 mb-6 px-1 type-footnote text-label-2">Ta photo est celle de ton compte Google.</p> : null}

      {teacher.google && !teacher.approved ? (
        <Group title="Enseigner">
          <Row title={teacher.pending ? 'Demande envoyée' : 'Accès enseignant'} detail={teacher.pending ? 'Elle est dans Administration, à valider.' : 'Pour créer tes propres classes.'}>
            {teacher.pending ? null : <Button variant="primary" onClick={() => askAccess().catch((e) => toast.error(human(e)))}>Demander</Button>}
          </Row>
        </Group>
      ) : null}

      <h2 className="mb-2 px-1 type-headline">Apparence</h2>
      <Segmented label="Apparence" value={choice} onChange={setChoice} items={[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]} />

      {teacher.google ? (
        <Group title="Notifications">
          <li><Switch label="Me prévenir" detail={PUSH[push]} checked={push === 'on'} disabled={busy || !['on', 'off'].includes(push)} onChange={togglePush} /></li>
        </Group>
      ) : null}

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

      {sheet === 'name' ? <NameSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'gemini' ? <GeminiKey onClose={() => setSheet(null)} /> : null}
      {sheet === 'leave' ? (
        <Confirm title="Se déconnecter ?" description="Envoie d’abord tes corrections en cours : les traits non enregistrés ne sont que sur cet appareil." label="Se déconnecter" onConfirm={logout} onClose={() => setSheet(null)} />
      ) : null}
    </div>
  );
};

export default SettingsPage;
