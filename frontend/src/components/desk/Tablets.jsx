import React, { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { ChevronRight, Printer, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Confirm, Field, Group, Row, Sheet } from './kit';
import * as api from '../../lib/ecole';
import { formatDate } from '../../lib/devoirs';
import { human } from '../../lib/errors';

const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const BatchSheet = ({ onCreated, onClose }) => {
  const [label, setLabel] = useState('');
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreated(await api.newBatch(label, Number(quantity)));
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Nouveau lot de tablettes" description="Un QR pour tout le lot. Chaque tablette donne un seul Premium à vie, au premier compte Google connecté." onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Nom du lot"><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Lycée Blaise Diagne, janvier" autoFocus /></Field>
        <Field label="Nombre de tablettes"><input className="field" type="number" inputMode="numeric" min={1} max={5000} value={quantity} onChange={(e) => setQuantity(e.target.value)} /></Field>
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || label.trim().length < 2 || !(Number(quantity) >= 1)}>{busy ? 'Création…' : 'Créer le lot'}</Button>
      </form>
    </Sheet>
  );
};

const STEPS = [
  'Allume la tablette neuve. À l’écran « Bienvenue », touche six fois au même endroit : le lecteur de QR s’ouvre.',
  'Connecte le Wi-Fi si la tablette le demande, puis vise ce QR.',
  'Accepte les écrans d’Android. SeNote s’installe seule et s’ouvre.',
];

const QrSheet = ({ batch, onClose }) => {
  const [wifi, setWifi] = useState({ ssid: '', password: '' });
  const image = useMemo(() => {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const qr = qrcode(0, 'M');
    qr.addData(api.provisioning(batch.token, wifi));
    qr.make();
    return qr.createDataURL(6, 24);
  }, [batch.token, wifi]);
  const print = () => {
    const page = window.open('', '_blank');
    if (!page) return toast.error('Le navigateur a bloqué la page à imprimer.');
    const doc = page.document;
    doc.title = `SeNote · ${batch.label}`;
    const add = (tag, text, style) => {
      const el = doc.createElement(tag);
      if (text) el.textContent = text;
      el.style.cssText = style;
      doc.body.appendChild(el);
      return el;
    };
    doc.body.style.cssText = 'font: 16px system-ui, sans-serif; margin: 2cm;';
    add('h1', `Tablettes SeNote : ${batch.label}`, 'font-size: 24px;');
    STEPS.forEach((s, i) => add('p', `${i + 1}. ${s}`, ''));
    const img = add('img', '', 'width: 11cm; image-rendering: pixelated;');
    img.onload = () => page.print();
    img.src = image;
    return undefined;
  };
  return (
    <Sheet title={batch.label} description="À scanner sur chaque tablette neuve. Rien d’autre à donner au fournisseur." onClose={onClose} footer={<Button variant="primary" onClick={print}><Printer size={18} aria-hidden="true" /> Imprimer</Button>}>
      <img src={image} alt={`QR de mise en service du lot ${batch.label}`} className="mx-auto mb-4 w-full max-w-[20rem] rounded-xl bg-white" style={{ imageRendering: 'pixelated' }} />
      <ol className="mb-4 list-decimal space-y-1 pl-5 type-callout">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="mb-3 type-footnote text-label-2">Android peut refuser ce QR tant que Google n’a pas approuvé SeNote pour gérer des tablettes. Essaie d’abord sur une seule tablette.</p>
      <p className="mb-2 type-headline">Wi-Fi dans le QR (facultatif)</p>
      <div className="flex gap-3">
        <Field label="Nom du réseau" className="min-w-0 flex-1"><input className="field" value={wifi.ssid} onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} autoComplete="off" /></Field>
        <Field label="Mot de passe" className="min-w-0 flex-1"><input className="field" value={wifi.password} onChange={(e) => setWifi({ ...wifi, password: e.target.value })} autoComplete="off" /></Field>
      </div>
      <p className="type-footnote text-label-2">Il reste dans ce QR et n’est envoyé nulle part. Toute personne qui a le QR peut le lire.</p>
    </Sheet>
  );
};

const GiftSheet = ({ onClose }) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const name = await api.grantLifetime(email);
      toast.success(`Premium à vie pour ${name}`);
      onClose();
    } catch (err) {
      setError(human(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Offrir le Premium à vie" description="Pour une tablette déjà en service avant les QR." onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Adresse Google du compte SeNote"><input className="field" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} required autoFocus /></Field>
        {error ? <p role="alert" className="mb-3 type-callout font-medium text-accent-text">{error}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Activation…' : 'Offrir'}</Button>
      </form>
    </Sheet>
  );
};

/** Lots de tablettes : le QR du fournisseur et les Premium à vie déjà liés. Administrateur de SeNote seulement. */
const Tablets = ({ batches, act, reload }) => {
  const [sheet, setSheet] = useState(null); // 'new' | 'gift' | { qr } | { open } | { revoke } | { release }
  const shown = (id) => batches.find((b) => b.id === id);
  const open = shown(sheet?.open);
  const qr = shown(sheet?.qr);
  return (
    <>
      <Group title="Lots" action={<Button variant="primary" onClick={() => setSheet('new')}>Nouveau lot</Button>} empty="Aucun lot. Crée-en un pour obtenir le QR à donner au fournisseur.">
        {batches.map((b) => (
          <Row key={b.id} title={b.label} detail={`${b.tablets.length} sur ${b.quantity} activée${b.tablets.length > 1 ? 's' : ''}${b.revoked ? ' · QR arrêté' : ''}`}>
            <span className="flex gap-2">
            {b.revoked ? null : <Button onClick={() => setSheet({ qr: b.id })}><QrCode size={18} aria-hidden="true" /> QR</Button>}
            <Button variant="plain" onClick={() => setSheet({ open: b.id })}>Détails</Button>
            </span>
          </Row>
        ))}
      </Group>
      <Group>
        <Row title="Offrir le Premium à vie à un compte" detail="Tablette déjà en service, ou geste de ta part." onClick={() => setSheet('gift')}>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-label-2" />
        </Row>
      </Group>
      {sheet === 'new' ? <BatchSheet onClose={() => setSheet(null)} onCreated={async (id) => { await reload(); setSheet({ qr: id }); }} /> : null}
      {sheet === 'gift' ? <GiftSheet onClose={() => setSheet(null)} /> : null}
      {qr ? <QrSheet batch={qr} onClose={() => setSheet(null)} /> : null}
      {open ? (
        <Sheet title={open.label} description={`Créé le ${formatDate(open.created_at)} · ${many(open.quantity, 'tablette')}`} onClose={() => setSheet(null)} footer={open.revoked ? null : <Button variant="destructive" onClick={() => setSheet({ revoke: open })}>Arrêter ce QR</Button>}>
          <Group title="Tablettes activées" empty="Aucune tablette activée.">
            {open.tablets.map((t) => (
              <Row key={t.device} title={t.account || 'Libre'} detail={`Tablette ${t.device.slice(0, 8)} · ${formatDate(t.claimed_at)}`}>
                {t.account ? <Button variant="destructive" onClick={() => setSheet({ release: t })}>Libérer</Button> : null}
              </Row>
            ))}
          </Group>
        </Sheet>
      ) : null}
      {sheet?.revoke ? <Confirm title="Arrêter ce QR ?" description="Il n’activera plus de Premium sur de nouvelles tablettes. Celles déjà activées gardent le leur." label="Arrêter" destructive onConfirm={() => act(() => api.revokeBatch(sheet.revoke.id), 'QR arrêté')} onClose={() => setSheet(null)} /> : null}
      {sheet?.release ? <Confirm title={`Retirer le Premium de tablette à ${sheet.release.account} ?`} description="Ce compte retrouve son offre d’avant, et le prochain compte Google connecté sur la tablette reçoit le Premium à vie. Ses cahiers restent intacts." label="Libérer" destructive onConfirm={() => act(() => api.releaseTablet(sheet.release.device), 'Tablette libérée')} onClose={() => setSheet(null)} /> : null}
    </>
  );
};

export default Tablets;
