import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Paperclip, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Confirm, Field, Group, IconButton, Note, Row } from './kit';
import Students, { nameList } from './Students';
import { useTeacher } from '../../context/TeacherContext';
import * as sync from '../../lib/classSync';
import { messagingRoom } from '../../lib/classes';
import { formatDate } from '../../lib/devoirs';
import { human } from '../../lib/errors';

/** Messages et fichiers aux élèves connectés à leur compte et aux tablettes inscrites (fonctions `jokko_*`). */
const MessagesPanel = ({ klass }) => {
  const { teacher, refreshClasses, pulse } = useTeacher();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]);
  const [chosen, setChosen] = useState(null); // comptes choisis ; null : toute la classe
  const [target, setTarget] = useState(''); // une seule tablette
  const [deadline, setDeadline] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setRoom(await messagingRoom(klass));
      setError('');
    } catch (e) {
      setError(human(e));
    }
  }, [klass.id, klass.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load();
  }, [load, pulse]);

  const run = async (label, action) => {
    setBusy(label);
    try {
      await action();
      await load();
    } catch (e) {
      toast.error(human(e));
    }
    setBusy('');
  };

  const addFiles = async (e) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    try {
      const added = await Promise.all(list.map(sync.fileToAttachment));
      setFiles((f) => [...f, ...added]);
    } catch (err) {
      toast.error(human(err));
    }
  };

  const send = (e) => {
    e.preventDefault();
    if (!title.trim() && !body.trim() && !files.length) return toast.error('Ajoute un titre, un message ou un fichier.');
    if (chosen && !chosen.length) return toast.error('Coche au moins un élève.');
    return run('send', async () => {
      const payload = sync.buildCommPayload({
        title, body, attachments: files, teacherId: teacher.id, teacherName: teacher.displayName,
        deadlineAt: deadline ? new Date(deadline).getTime() : null,
        targetDeviceIds: target ? [target] : null,
      });
      if (chosen) await sync.messageStudents(klass.id, payload, chosen);
      else await sync.pushClassCommunication(klass.id, payload);
      setTitle('');
      setBody('');
      setFiles([]);
      setDeadline('');
      toast.success('Message envoyé');
    });
  };

  if (!room) {
    return error
      ? <Note action={<Button variant="primary" onClick={load}>Réessayer</Button>}>{error}</Note>
      : <p className="py-8 text-center text-label-2" role="status">Connexion à la messagerie…</p>;
  }

  const students = room.students || [];
  const members = klass.members || [];
  const nameOf = (id) => members.find((m) => m.user_id === id)?.name || 'élève parti';
  const sent = room.communications || [];

  return (
    <>
      {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}
      <form onSubmit={send} className="card mb-6 p-4">
        {target ? null : <Students members={members} value={chosen} onChange={setChosen} />}
        {students.length && !chosen ? (
          <Field label="Ou une seule tablette">
            <select className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Non</option>
              {students.map((s) => <option key={s.deviceId} value={s.deviceId}>{s.displayName}</option>)}
            </select>
          </Field>
        ) : null}
        <Field label="Titre"><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></Field>
        <Field label="Message"><textarea className="field py-2.5" rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} /></Field>
        <Field label="Échéance (facultatif)"><input type="datetime-local" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
        {files.map((f, i) => (
          <p key={`${f.fileName}-${i}`} className="mb-2 flex items-center gap-2 text-[14px]">
            <span className="min-w-0 flex-1 truncate">{f.fileName}</span>
            <Button variant="plain" onClick={() => setFiles((list) => list.filter((_, j) => j !== i))}>Retirer</Button>
          </p>
        ))}
        <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple hidden onChange={addFiles} />
        <div className="flex flex-wrap justify-between gap-2">
          <Button onClick={() => fileRef.current?.click()}><Paperclip size={18} aria-hidden="true" /> Joindre</Button>
          <Button type="submit" variant="primary" disabled={busy === 'send'}><Send size={18} aria-hidden="true" /> {busy === 'send' ? 'Envoi…' : 'Envoyer'}</Button>
        </div>
      </form>

      <Group title="Envoyés" empty="Aucun message envoyé.">
        {sent.map((c) => (
          <Row
            key={c.id}
            title={c.title || 'Sans titre'}
            detail={`${formatDate(c.createdAt)} · ${(c.readBy || []).length} lu${(c.readBy || []).length > 1 ? 's' : ''}${c.targetUserIds ? ` · pour ${nameList(c.targetUserIds.map(nameOf))}` : c.targetDeviceIds?.length ? ' · une tablette' : ''}${c.deadlineAt ? ` · pour le ${formatDate(c.deadlineAt)}` : ''}`}
          >
            <IconButton icon={Trash2} label="Supprimer le message" onClick={() => setConfirm({ message: c })} />
          </Row>
        ))}
      </Group>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!code.trim()) return;
          run('enroll', async () => {
            await sync.enrollStudent(klass.id, code, name || 'Élève');
            setCode('');
            setName('');
            toast.success('Tablette inscrite');
            refreshClasses();
          });
        }}
        className="card mb-4 p-4"
      >
        <p className="mb-3 text-[14px] text-label-2">Les élèves connectés à leur compte reçoivent déjà les messages. Tablette sans compte : inscris-la avec les 8 caractères affichés dans SeNote, Réception.</p>
        <div className="flex flex-wrap gap-3">
          <Field label="Code de la tablette" className="min-w-0 flex-1 basis-40"><input className="field font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
          <Field label="Prénom" className="min-w-0 flex-1 basis-40"><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <Button type="submit" className="w-full" disabled={busy === 'enroll'}>Inscrire la tablette</Button>
      </form>
      <Group title={`Tablettes · ${students.length}`} empty="Aucune tablette inscrite.">
        {students.map((s) => (
          <Row key={s.deviceId} title={s.displayName} detail={s.deviceId.replace(/^dev-/, '').slice(0, 8).toUpperCase()}>
            <Button variant="destructive" onClick={() => setConfirm({ student: s })}>Retirer</Button>
          </Row>
        ))}
      </Group>

      {confirm ? (
        <Confirm
          title={confirm.message ? 'Supprimer ce message ?' : `Retirer la tablette de ${confirm.student.displayName} ?`}
          description={confirm.message ? 'Il ne sera plus visible par les élèves.' : 'Elle ne recevra plus les messages de la classe.'}
          label={confirm.message ? 'Supprimer' : 'Retirer'}
          destructive
          onClose={() => setConfirm(null)}
          onConfirm={() => run('remove', () => (confirm.message
            ? sync.deleteCommunication(klass.id, confirm.message.id)
            : sync.removeStudent(klass.id, confirm.student.deviceId)))}
        />
      ) : null}
    </>
  );
};

export default MessagesPanel;
