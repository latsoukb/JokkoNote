import React, { useCallback, useEffect, useState } from 'react';
import qrcode from 'qrcode-generator';
import { ChevronRight, Printer, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Confirm, Field, Group, Note, Row, Sheet } from './kit';
import * as api from '../../lib/ecole';
import { formatDate } from '../../lib/devoirs';
import { human } from '../../lib/errors';

const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Une petite feuille avec un formulaire : l'erreur reste affichée, la feuille se ferme seulement si c'est fait. */
const FormSheet = ({ title, description, label, onSubmit, onClose, ready = true, children }) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title={title} description={description} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !ready}>{busy ? 'Un instant…' : label}</Button>
      </form>
    </Sheet>
  );
};

const BatchSheet = ({ onCreated, onClose }) => {
  const [form, setForm] = useState({ label: '', quantity: '', model: '', serials: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const serials = form.serials.split(/[\s,;]+/).filter(Boolean);
  return (
    <FormSheet
      title="Nouveau lot de tablettes"
      description={`Un QR différent pour chaque tablette. Chacun active « ${api.TABLET_PREMIUM} », une seule fois.`}
      label="Créer le lot"
      ready={form.label.trim().length >= 2 && Number(form.quantity) >= 1}
      onSubmit={async () => onCreated(await api.newTablets(form.label, Number(form.quantity), form.model, serials))}
      onClose={onClose}
    >
      <Field label="Nom du lot"><input className="field" value={form.label} onChange={set('label')} maxLength={80} placeholder="Lycée Blaise Diagne, janvier" autoFocus /></Field>
      <Field label="Nombre de tablettes (500 au plus)"><input className="field" type="number" inputMode="numeric" min={1} max={500} value={form.quantity} onChange={set('quantity')} /></Field>
      <Field label="Modèle exact (facultatif)"><input className="field" value={form.model} onChange={set('model')} maxLength={60} placeholder="Comme dans Réglages, À propos" autoComplete="off" /></Field>
      <Field label="Numéros de série (facultatif)"><textarea className="field min-h-24 py-2" value={form.serials} onChange={set('serials')} placeholder="Un par ligne, donnés par le fournisseur" /></Field>
      <p className="mb-3 type-footnote text-label-2">Avec le modèle ou les numéros, une autre tablette est refusée même avec un QR neuf. {serials.length ? `${many(serials.length, 'numéro')} lu${serials.length > 1 ? 's' : ''}.` : ''} Essaie d’abord un lot d’une tablette sans rien remplir : certains modèles ne savent pas prouver leur numéro.</p>
    </FormSheet>
  );
};

const STEPS = [
  'Allume la tablette neuve. À l’écran « Bienvenue », touche six fois au même endroit : le lecteur de QR s’ouvre.',
  'Connecte le Wi-Fi si la tablette le demande, puis vise un QR qui n’a pas encore servi.',
  'Accepte les écrans d’Android. SeNote s’installe seule et s’ouvre. Garde le Wi-Fi une minute, puis barre ce QR.',
];

const qrImage = (token, wifi) => {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const qr = qrcode(0, 'M');
  qr.addData(api.provisioning(token, wifi));
  qr.make();
  return qr.createDataURL(5, 20);
};

/** Feuilles à imprimer : quatre QR par page, numérotés. Rien n'est envoyé : tout est dessiné ici. */
const printCodes = (title, rights, wifi) => {
  const page = window.open('', '_blank');
  if (!page) return toast.error('Le navigateur a bloqué la page à imprimer.');
  const doc = page.document;
  doc.title = `SeNote · ${title}`;
  const add = (parent, tag, text, style) => {
    const el = doc.createElement(tag);
    if (text) el.textContent = text;
    el.style.cssText = style;
    parent.appendChild(el);
    return el;
  };
  doc.body.style.cssText = 'font: 15px system-ui, sans-serif; margin: 1cm;';
  add(doc.body, 'h1', `Tablettes SeNote : ${title}`, 'font-size: 22px;');
  STEPS.forEach((s, i) => add(doc.body, 'p', `${i + 1}. ${s}`, 'margin: 4px 0;'));
  add(doc.body, 'p', 'Un QR = une seule tablette. Ne photographie pas cette feuille.', 'font-weight: 700;');
  const grid = add(doc.body, 'div', '', 'display: grid; grid-template-columns: 1fr 1fr; gap: 6mm;');
  const images = rights.map((r) => {
    const cell = add(grid, 'figure', '', 'margin: 0; text-align: center; break-inside: avoid;');
    const img = add(cell, 'img', '', 'width: 8.5cm; image-rendering: pixelated;');
    img.src = qrImage(r.token, wifi);
    add(cell, 'figcaption', `Tablette ${r.number}   ☐ faite`, 'font-weight: 600;');
    return img.decode().catch(() => {});
  });
  Promise.all(images).then(() => page.print());
  return undefined;
};

const WifiFields = ({ wifi, setWifi }) => (
  <>
    <p className="mb-2 type-headline">Wi-Fi dans les QR (facultatif)</p>
    <div className="flex gap-3">
      <Field label="Nom du réseau" className="min-w-0 flex-1"><input className="field" value={wifi.ssid} onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} autoComplete="off" /></Field>
      <Field label="Mot de passe" className="min-w-0 flex-1"><input className="field" value={wifi.password} onChange={(e) => setWifi({ ...wifi, password: e.target.value })} autoComplete="off" /></Field>
    </div>
    <p className="mb-3 type-footnote text-label-2">Il reste dans les QR et n’est envoyé nulle part. Toute personne qui a un QR peut le lire.</p>
  </>
);

const STATE = { new: 'QR à scanner', active: 'Activée', revoked: 'Arrêtée', stopped: 'QR arrêté' };
const LOG = { activated: 'Activée', reset: 'Remise à zéro, reconnue', revoked: 'Premium arrêté', replaced: 'Remplacée', restored: 'Rétablie', freed: 'Libérée en urgence', unfreed: 'Fin de la libération' };
const seen = (iso) => {
  const days = Math.floor((Date.now() - new Date(iso)) / 86_400_000);
  return days < 1 ? 'vue aujourd’hui' : `vue il y a ${many(days, 'jour')}`;
};

const FreeSheet = ({ right, onDone, onClose }) => {
  const [hours, setHours] = useState('24');
  const [reason, setReason] = useState('');
  return (
    <FormSheet title={`Libérer la tablette ${right.number}`} description="Elle ne se bloque plus pendant les cours, seulement elle. La tablette le sait dès qu’elle a Internet." label="Libérer" ready={reason.trim().length >= 3} onSubmit={async () => { await api.freeTablet(right.id, Number(hours), reason); await onDone('Tablette libérée'); }} onClose={onClose}>
      <Field label="Durée">
        <select className="field" value={hours} onChange={(e) => setHours(e.target.value)}>
          <option value="24">24 heures</option><option value="72">3 jours</option><option value="168">7 jours</option><option value="720">30 jours</option>
        </select>
      </Field>
      <Field label="Motif, gardé dans l’historique"><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} placeholder="Hospitalisation, erreur d’horaire…" autoFocus /></Field>
    </FormSheet>
  );
};

/** Une tablette : son état, son histoire, et ce que l'on peut faire pour elle. */
const RightSheet = ({ right, onAct, onClose }) => {
  const facts = [
    right.model, right.serial_end && `série …${right.serial_end}`, right.registered_at && `activée le ${formatDate(right.registered_at)}`, right.last_seen && seen(right.last_seen),
    right.replaces && `remplace la ${right.replaces}`, right.replaced_by && `remplacée par la ${right.replaced_by}`,
  ].filter(Boolean).join(' · ');
  const alive = right.state === 'active' || right.state === 'new';
  return (
    <Sheet title={`Tablette ${right.number}`} description={[STATE[right.state], facts].filter(Boolean).join(' · ')} onClose={onClose}>
      {right.refused ? <Note>Son QR a été essayé {right.refused} fois sur un autre appareil : refusé.</Note> : null}
      {right.free_until ? <Note action={<Button onClick={() => onAct('unfree')}>Arrêter</Button>}>Libérée jusqu’au {new Date(right.free_until).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.</Note> : null}
      <Group>
        {right.token ? <Row title="Voir son QR" detail={right.state === 'active' ? 'Seulement pour cette même tablette, après une remise à zéro.' : 'À scanner sur une seule tablette.'} onClick={() => onAct('qr')}><QrCode size={18} aria-hidden="true" className="shrink-0 text-label-2" /></Row> : null}
        {right.state === 'active' ? <Row title="Libérer en urgence" detail="Blocage à tort, maladie, erreur d’horaire." onClick={() => onAct('free')}><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" /></Row> : null}
        {!right.replaced_by ? <Row title="Remplacer (casse, garantie, erreur)" detail="Un QR neuf pour une autre tablette. Celle-ci perd son Premium." onClick={() => onAct('replace')}><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" /></Row> : null}
        {alive ? <Row title="Arrêter son Premium" detail="Vol ou fraude. Tient même après une remise à zéro." onClick={() => onAct('revoke')}><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" /></Row> : null}
        {right.state === 'revoked' ? <Row title="Rétablir" detail="Retrouvée, ou arrêtée par erreur." onClick={() => onAct('restore')}><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" /></Row> : null}
      </Group>
      <Group title="Historique" empty="Rien pour l’instant.">
        {right.log.map((l) => <Row key={`${l.at}${l.action}`} title={LOG[l.action] || l.action} detail={[formatDate(l.at), l.detail].filter(Boolean).join(' · ')} />)}
      </Group>
    </Sheet>
  );
};

const QrSheet = ({ title, right, onClose }) => {
  const [wifi, setWifi] = useState({ ssid: '', password: '' });
  return (
    <Sheet title={`${title}, tablette ${right.number}`} description="Un QR = une seule tablette." onClose={onClose} footer={<Button variant="primary" onClick={() => printCodes(title, [right], wifi)}><Printer size={18} aria-hidden="true" /> Imprimer</Button>}>
      <img src={qrImage(right.token, wifi)} alt={`QR de mise en service de la tablette ${right.number}`} className="mx-auto mb-4 w-full max-w-[20rem] rounded-xl bg-white" style={{ imageRendering: 'pixelated' }} />
      <ol className="mb-4 list-decimal space-y-1 pl-5 type-callout">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="mb-3 type-footnote text-label-2">Android peut refuser ce QR tant que Google n’a pas approuvé SeNote pour gérer des tablettes. Essaie d’abord sur une seule tablette.</p>
      <WifiFields wifi={wifi} setWifi={setWifi} />
    </Sheet>
  );
};

const CONFIRM = {
  replace: { title: (n) => `Remplacer la tablette ${n} ?`, text: 'Elle perd son Premium dès sa prochaine connexion. Un QR neuf l’active sur une autre tablette. Les cahiers restent intacts.', label: 'Remplacer', done: 'Un QR neuf est prêt' },
  revoke: { title: (n) => `Arrêter le Premium de la tablette ${n} ?`, text: 'Les cahiers restent lisibles et exportables. Tu peux le rétablir ensuite.', label: 'Arrêter', done: 'Premium arrêté' },
  restore: { title: (n) => `Rétablir la tablette ${n} ?`, text: 'Elle retrouve son Premium. Le QR neuf éventuel, s’il n’a pas servi, est annulé.', label: 'Rétablir', done: 'Tablette rétablie' },
};

const BatchView = ({ batch, reload, onClose }) => {
  const [rights, setRights] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null); // { on: id, view: 'info'|'qr'|'free'|'replace'|'revoke'|'restore' } | 'stop' | 'print'
  const [wifi, setWifi] = useState({ ssid: '', password: '' });
  const load = useCallback(async () => {
    try {
      setRights(await api.tabletBatch(batch.id));
      setError('');
    } catch (e) {
      setError(human(e));
    }
  }, [batch.id]);
  useEffect(() => {
    load();
  }, [load]);
  const refresh = () => Promise.all([load(), reload()]);
  const right = rights?.find((r) => r.id === sheet?.on);
  const act = async (action, done) => {
    try {
      const result = await action();
      toast.success(done);
      await refresh();
      return result;
    } catch (e) {
      toast.error(human(e));
      return null;
    }
  };
  const back = () => setSheet(right ? { on: right.id, view: 'info' } : null);
  const fresh = (rights || []).filter((r) => r.state === 'new');
  if (right && sheet.view === 'info') {
    return <RightSheet right={right} onClose={() => setSheet(null)} onAct={(view) => (view === 'unfree' ? act(() => api.freeTablet(right.id, 0, ''), 'Libération arrêtée') : setSheet({ on: right.id, view }))} />;
  }
  if (right && sheet.view === 'qr') return <QrSheet title={batch.label} right={right} onClose={back} />;
  if (right && sheet.view === 'free') return <FreeSheet right={right} onDone={async (m) => { toast.success(m); await refresh(); }} onClose={back} />;
  if (right && CONFIRM[sheet.view]) {
    const c = CONFIRM[sheet.view];
    const run = { replace: api.replaceTablet, revoke: api.revokeTablet, restore: api.restoreTablet }[sheet.view];
    return (
      <Confirm
        title={c.title(right.number)}
        description={c.text}
        label={c.label}
        destructive={sheet.view !== 'restore'}
        onConfirm={async () => {
          const made = await act(() => run(right.id), c.done);
          if (sheet.view === 'replace' && made) setSheet({ on: made, view: 'qr' });
        }}
        onClose={() => setSheet((s) => (s?.on === right.id ? { on: right.id, view: 'info' } : s))}
      />
    );
  }
  if (sheet === 'stop') return <Confirm title="Arrêter les QR jamais utilisés ?" description="Feuille perdue ou copiée : ils n’activeront plus aucune tablette. Celles déjà activées, et les remplacements, ne changent pas." label="Arrêter" destructive onConfirm={() => act(() => api.revokeBatch(batch.id), 'QR arrêtés')} onClose={() => setSheet(null)} />;
  if (sheet === 'print') {
    return (
      <Sheet title="Imprimer les QR" description={`${many(fresh.length, 'QR')} jamais utilisé${fresh.length > 1 ? 's' : ''}. C’est la seule chose à donner au fournisseur.`} onClose={() => setSheet(null)} footer={<Button variant="primary" onClick={() => printCodes(batch.label, fresh, wifi)}><Printer size={18} aria-hidden="true" /> Imprimer</Button>}>
        <WifiFields wifi={wifi} setWifi={setWifi} />
      </Sheet>
    );
  }
  return (
    <Sheet title={batch.label} description={[`Créé le ${formatDate(batch.created_at)}`, batch.model, batch.serials ? `${many(batch.serials, 'numéro')} de série attendu${batch.serials > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')} onClose={onClose}>
      {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}
      {fresh.length ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setSheet('print')}><Printer size={18} aria-hidden="true" /> Imprimer les QR</Button>
          <Button variant="destructive" onClick={() => setSheet('stop')}>Arrêter les QR</Button>
        </div>
      ) : null}
      {!rights && !error ? <p className="py-8 text-center text-label-2" role="status">Chargement…</p> : null}
      {rights ? (
        <Group title="Tablettes">
          {rights.map((r) => (
            <Row key={r.id} title={`Tablette ${r.number}`} detail={[STATE[r.state], r.serial_end && `…${r.serial_end}`, r.free_until && 'libérée', r.state === 'active' && r.last_seen && seen(r.last_seen), r.refused && 'QR essayé ailleurs'].filter(Boolean).join(' · ')} onClick={() => setSheet({ on: r.id, view: 'info' })}>
              <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
            </Row>
          ))}
        </Group>
      ) : null}
    </Sheet>
  );
};

const GiftSheet = ({ onClose }) => {
  const [email, setEmail] = useState('');
  return (
    <FormSheet title="Offrir le Premium à un compte" description="Un geste de ta part, sans rapport avec une tablette : il vaut sur tous les appareils de ce compte." label="Offrir" onSubmit={async () => toast.success(`Premium à vie pour ${await api.grantLifetime(email)}`)} onClose={onClose}>
      <Field label="Adresse Google du compte SeNote"><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
    </FormSheet>
  );
};

/** Lots de tablettes : un QR par tablette, et tout le secours possible. Administrateur de SeNote seulement. */
const Tablets = ({ batches, reload }) => {
  const [sheet, setSheet] = useState(null); // 'new' | 'gift' | id d'un lot
  const open = batches.find((b) => b.id === sheet);
  return (
    <>
      <Group title="Lots" action={<Button variant="primary" onClick={() => setSheet('new')}>Nouveau lot</Button>} empty="Aucun lot. Crée-en un pour obtenir les QR à donner au fournisseur.">
        {batches.map((b) => (
          <Row key={b.id} title={b.label} detail={[`${b.active} sur ${b.total} activée${b.active > 1 ? 's' : ''}`, b.revoked && 'QR arrêtés', b.refused && 'QR essayé ailleurs'].filter(Boolean).join(' · ')} onClick={() => setSheet(b.id)}>
            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
          </Row>
        ))}
      </Group>
      <Group>
        <Row title="Offrir le Premium à un compte" detail="Il vaut partout où ce compte se connecte." onClick={() => setSheet('gift')}>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
        </Row>
      </Group>
      {sheet === 'new' ? <BatchSheet onClose={() => setSheet((s) => (s === 'new' ? null : s))} onCreated={async (id) => { await reload(); setSheet(id); }} /> : null}
      {sheet === 'gift' ? <GiftSheet onClose={() => setSheet(null)} /> : null}
      {open ? <BatchView key={open.id} batch={open} reload={reload} onClose={() => setSheet(null)} /> : null}
    </>
  );
};

export default Tablets;
