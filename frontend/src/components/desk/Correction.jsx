import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Eraser, Hand, PenLine, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, IconButton, Note, Sheet, State } from './kit';
import SeniaHelp from './SeniaHelp';
import { useTeacher } from '../../context/TeacherContext';
import * as db from '../../lib/senote';
import { loadPages, sendCorrection } from '../../lib/correction';
import { drawStroke, touches } from '../../lib/ink';
import { loadDraft, saveDraft } from '../../lib/drafts';
import { copyState, formatDate, parseMark } from '../../lib/devoirs';
import { human } from '../../lib/errors';

const coarse = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches);

/** Une page : l'image dessous, les traits rouges dessus. */
const InkPage = ({ page, number, strokes, tool, pen, onPen, onStroke, onErase }) => {
  const base = useRef(null);
  const ink = useRef(null);
  const live = useRef(null); // { id, points } | { id, erase: true }

  useEffect(() => {
    base.current.getContext('2d').drawImage(page.canvas, 0, 0);
  }, [page]);

  const redraw = useCallback(() => {
    const g = ink.current.getContext('2d');
    g.clearRect(0, 0, ink.current.width, ink.current.height);
    strokes.forEach((s) => drawStroke(g, s, ink.current.width));
    if (live.current?.points) drawStroke(g, live.current, ink.current.width);
  }, [strokes]);
  useEffect(redraw, [redraw]);

  // Un stylet écrit toujours ; sans ceci, Safari fait défiler la page sous l'Apple Pencil.
  const drawsWithFinger = tool !== 'hand' && !pen;
  useEffect(() => {
    const el = ink.current;
    const hold = (e) => {
      if (drawsWithFinger || e.touches[0]?.touchType === 'stylus') e.preventDefault();
    };
    el.addEventListener('touchstart', hold, { passive: false });
    el.addEventListener('touchmove', hold, { passive: false });
    return () => {
      el.removeEventListener('touchstart', hold);
      el.removeEventListener('touchmove', hold);
    };
  }, [drawsWithFinger]);

  const at = (e) => {
    const box = ink.current.getBoundingClientRect();
    const round = (v) => Math.round(v * 10000) / 10000;
    return [round((e.clientX - box.left) / box.width), round((e.clientY - box.top) / box.width), e.pointerType === 'pen' ? Math.round((e.pressure || 0.5) * 100) / 100 : 0.5];
  };

  const down = (e) => {
    const stylus = e.pointerType === 'pen';
    if (stylus) onPen();
    else if (tool === 'hand' || (e.pointerType === 'touch' && pen) || e.button > 0) return;
    if (live.current) return;
    try {
      ink.current.setPointerCapture(e.pointerId);
    } catch {
      /* pointeur déjà relâché */
    }
    if (tool === 'eraser') {
      live.current = { id: e.pointerId, erase: true };
      onErase(at(e));
    } else {
      live.current = { id: e.pointerId, points: [at(e)] };
      redraw();
    }
  };
  const move = (e) => {
    if (!live.current || live.current.id !== e.pointerId) return;
    if (live.current.erase) return onErase(at(e));
    live.current.points.push(at(e));
    redraw();
    return undefined;
  };
  const up = (e) => {
    if (!live.current || live.current.id !== e.pointerId) return;
    const { points } = live.current;
    live.current = null;
    if (points) onStroke({ points });
  };

  return (
    <div className="relative bg-white shadow-md">
      <canvas ref={base} width={page.canvas.width} height={page.canvas.height} className="block h-auto w-full" aria-label={`Page ${number} de la copie`} />
      <canvas
        ref={ink}
        data-testid={`ink-${number}`}
        width={page.canvas.width}
        height={page.canvas.height}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="absolute inset-0 h-full w-full select-none"
        style={{ touchAction: drawsWithFinger ? 'none' : 'pan-x pan-y', cursor: tool === 'hand' ? 'auto' : 'crosshair' }}
      />
    </div>
  );
};

/** Corriger une copie : stylo rouge, note, appréciation, renvoi. */
const Correction = ({ devoir, studentId, onClose }) => {
  const { refreshDevoirs } = useTeacher();
  const [copy, setCopy] = useState(null);
  const [pages, setPages] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [tool, setTool] = useState(() => (coarse() ? 'hand' : 'pen'));
  const [pen, setPen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [history, setHistory] = useState([]);
  const [mark, setMark] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState('');
  const [sujet, setSujet] = useState(null);
  const [full, setFull] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const found = (await db.copiesOf(devoir.id)).find((c) => c.student_id === studentId);
      if (!found?.file_path) throw Object.assign(new Error('Cet élève n’a pas encore remis sa copie.'), { name: 'UserError' });
      const d = loadDraft(devoir.id, found);
      setCopy(found);
      setDraft(d);
      setMark(d.mark ?? (found.mark === null ? '' : String(found.mark).replace('.', ',')));
      setComment(d.comment ?? found.comment);
      setPages(await loadPages(d.base));
    } catch (e) {
      setError(human(e));
    }
  }, [devoir.id, studentId]);
  useEffect(() => {
    load();
  }, [load]);

  const warned = useRef(false);
  const update = (patch) => {
    setDraft((d) => {
      const updated = { ...d, ...patch(d) };
      if (!saveDraft(devoir.id, studentId, updated) && !warned.current) {
        warned.current = true;
        setFull(true);
      }
      return updated;
    });
  };
  const change = (pageNumber, next) => update((d) => ({ pages: { ...d.pages, [pageNumber]: next }, dirty: true }));
  // La note et l'appréciation tapées restent sur l'appareil jusqu'à « Enregistrer », comme les traits.
  const typeMark = (value) => {
    setMark(value);
    update(() => ({ mark: value }));
  };
  const typeComment = (value) => {
    setComment(value);
    update(() => ({ comment: value }));
  };
  // `pages` du brouillon est indexé comme les pages du PDF : 0, 1, 2…
  const stroke = (i) => (s) => {
    setHistory((h) => [...h.slice(-49), { i, before: draft.pages[i] || [] }]);
    change(i, [...(draft.pages[i] || []), s]);
  };
  const erase = (i) => ([x, y]) => {
    const now = draft.pages[i] || [];
    const kept = now.filter((s) => !touches(s, x, y));
    if (kept.length === now.length) return;
    setHistory((h) => [...h.slice(-49), { i, before: now }]);
    change(i, kept);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    change(last.i, last.before);
  };

  const save = async (thenReturn) => {
    const value = parseMark(mark, devoir.max_mark);
    if (Number.isNaN(value)) return toast.error(`La note va de 0 à ${devoir.max_mark}.`);
    setBusy(thenReturn ? 'return' : 'save');
    try {
      const next = await sendCorrection(devoir.id, copy, draft, { mark: value, comment }, pages);
      setDraft(next);
      if (thenReturn) await db.returnCopies(devoir.id, studentId);
      toast.success(thenReturn ? `Copie renvoyée à ${copy.name}` : 'Correction enregistrée');
      await refreshDevoirs();
      if (thenReturn) onClose();
      else setCopy((await db.copiesOf(devoir.id)).find((c) => c.student_id === studentId) || copy);
    } catch (e) {
      toast.error(human(e));
    }
    return setBusy('');
  };

  const openSujet = async () => {
    setSujet('loading');
    try {
      setSujet(await loadPages(devoir.file_path));
    } catch (e) {
      setSujet(null);
      toast.error(human(e));
    }
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-1 border-b border-line/70 bg-canvas px-2 py-1 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <IconButton icon={ChevronLeft} label="Retour au devoir" onClick={onClose} />
        <div className="min-w-0 flex-1 basis-40">
          <h1 className="truncate font-semibold">{copy?.name || 'Copie'}</h1>
          <p className="truncate text-[12px] text-label-2">{devoir.title}{copy ? ` · remise ${formatDate(copy.submitted_at)}${copy.late ? ', en retard' : ''}` : ''}</p>
        </div>
        {copy ? <State state={copyState(copy)} /> : null}
        <div role="toolbar" aria-label="Outils" className="ml-auto flex items-center">
          <IconButton icon={Hand} label="Faire défiler" aria-pressed={tool === 'hand'} onClick={() => setTool('hand')} />
          <IconButton icon={PenLine} label="Stylo rouge" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')} />
          <IconButton icon={Eraser} label="Gomme" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')} />
          <IconButton icon={Undo2} label="Annuler le trait" onClick={undo} disabled={!history.length} />
          <IconButton icon={ZoomOut} label="Réduire" onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))} disabled={zoom <= 0.75} />
          <IconButton icon={ZoomIn} label="Agrandir" onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))} disabled={zoom >= 2.5} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-3">
          {error ? <Note action={<Button onClick={load}>Réessayer</Button>}>{error}</Note> : null}
          {full ? <Note>Plus de place sur cet appareil : enregistre maintenant pour ne pas perdre tes traits.</Note> : null}
          {!pages && !error ? <p className="py-10 text-center text-label-2" role="status">Ouverture de la copie…</p> : null}
          <div className="mx-auto space-y-4" style={{ width: `${zoom * 100}%`, maxWidth: `${zoom * 52}rem` }}>
            {pages?.map((page, i) => (
              <InkPage key={i} page={page} number={i + 1} strokes={draft.pages[i] || []} tool={tool} pen={pen} onPen={() => setPen(true)} onStroke={stroke(i)} onErase={erase(i)} />
            ))}
          </div>
        </div>

        {copy ? (
          <aside className="max-h-[45dvh] shrink-0 overflow-y-auto border-t border-line/70 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-h-none lg:w-[22rem] lg:border-l lg:border-t-0">
            <div className="flex gap-3">
              <Field label={`Note sur ${devoir.max_mark}`} className="w-28">
                <input className="field text-center text-[20px] font-bold tabular-nums" inputMode="decimal" value={mark} onChange={(e) => typeMark(e.target.value)} />
              </Field>
              {devoir.file_path ? <Button className="mt-6 flex-1" onClick={openSujet}>Voir le sujet</Button> : null}
            </div>
            <Field label="Appréciation">
              <textarea className="field py-2.5" rows={3} maxLength={2000} value={comment} onChange={(e) => typeComment(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => save(false)} disabled={Boolean(busy) || !pages}>{busy === 'save' ? 'Enregistrement…' : 'Enregistrer'}</Button>
              <Button variant="primary" className="flex-1" onClick={() => save(true)} disabled={Boolean(busy) || !pages}>
                {busy === 'return' ? 'Envoi…' : copy.returned_at ? 'Mettre à jour' : 'Renvoyer'}
              </Button>
            </div>
            <SeniaHelp devoir={devoir} copy={copy} onMark={typeMark} onComment={typeComment} />
          </aside>
        ) : null}
      </div>

      {sujet ? (
        <Sheet title="Sujet" onClose={() => setSujet(null)}>
          {sujet === 'loading' ? <p className="py-8 text-center text-label-2">Ouverture…</p> : sujet.map(({ canvas }, i) => (
            <img key={i} src={canvas.toDataURL('image/jpeg', 0.85)} alt={`Sujet, page ${i + 1}`} className="mb-3 w-full rounded-lg bg-white" />
          ))}
        </Sheet>
      ) : null}
    </div>
  );
};

export default Correction;
