/** Les quelques formes du bureau : boutons, listes groupées, fenêtres, onglets. */
import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

const VARIANTS = {
  primary: 'bg-accent text-white active:brightness-90',
  secondary: 'bg-fill/15 text-label active:bg-fill/25',
  plain: 'text-accent-text active:bg-fill/15',
  destructive: 'bg-fill/15 text-red-600 dark:text-red-400 active:bg-fill/25',
};

export const Button = React.forwardRef(({ variant = 'secondary', className, type = 'button', ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn(
      'inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold outline-none transition-[transform,background-color,filter] duration-100 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-40',
      VARIANTS[variant],
      className,
    )}
    {...props}
  />
));
Button.displayName = 'Button';

export const IconButton = ({ icon: Icon, label, className, ...props }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full outline-none active:bg-fill/20 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 aria-pressed:bg-accent aria-pressed:text-white [@media(hover:hover)]:hover:bg-fill/10 [@media(hover:hover)]:aria-pressed:hover:bg-accent', className)}
    {...props}
  >
    <Icon size={20} aria-hidden="true" />
  </button>
);

export const Group = ({ title, action, empty, footer, children }) => (
  <section className="mb-6">
    {title || action ? (
      <div className="mb-2 flex min-h-8 items-center justify-between gap-2 px-1">
        <h2 className="type-headline">{title}</h2>
        {action}
      </div>
    ) : null}
    {React.Children.toArray(children).length ? (
      <ul className="card divide-y divide-line/70 overflow-hidden">{children}</ul>
    ) : (
      <p className="card px-4 py-8 text-center type-callout text-label-2">{empty}</p>
    )}
    {footer ? <p className="mt-2 px-1 type-footnote text-label-2">{footer}</p> : null}
  </section>
);

export const Row = ({ title, detail, onClick, tone, leading, children }) => {
  const text = (
    <span className="min-w-0 flex-1 basis-40">
      <span className="block break-words type-callout font-semibold">{title}</span>
      {detail ? <span className={cn('block break-words type-footnote', tone ? '' : 'text-label-2')}>{detail}</span> : null}
    </span>
  );
  return (
    <li data-tone={tone} className={cn(tone && TONES[tone])}>
      {onClick ? (
        <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors duration-100 active:bg-fill/15 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [@media(hover:hover)]:hover:bg-fill/10">
          {leading}
          {text}
          {children}
        </button>
      ) : (
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2.5">
          {leading}
          {text}
          {children}
        </div>
      )}
    </li>
  );
};

/** Carte entière colorée selon l'état (mêmes couleurs que SeNote), lisible en clair comme en sombre. */
export const TONES = {
  white: 'bg-surface text-label',
  yellow: 'bg-amber-200 text-amber-950 dark:bg-amber-300',
  red: 'bg-red-700 text-white dark:bg-red-800',
  green: 'bg-emerald-700 text-white dark:bg-emerald-800',
  grey: 'bg-slate-300 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
};
// Un état dans une ligne neutre : un mot en couleur, jamais une pastille.
const WORDS = {
  grey: 'text-label-2',
  yellow: 'text-amber-800 dark:text-amber-300',
  red: 'text-red-700 dark:text-red-400',
  green: 'text-emerald-800 dark:text-emerald-400',
  white: 'text-label',
};
export const State = ({ state }) => (
  <span className={cn('shrink-0 text-[13px] font-semibold tabular-nums', WORDS[state.tone])}>{state.label}</span>
);

// Beaucoup de rubriques sur un téléphone : la barre défile, celle qui est ouverte reste visible.
const reveal = (el) => el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

export const Segmented = ({ label, value, onChange, items }) => (
  <div role="tablist" aria-label={label} className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-fill/15 p-1 [scrollbar-width:none]">
    {items.map(([id, text, count]) => (
      <button
        key={id}
        ref={value === id ? reveal : undefined}
        type="button"
        role="tab"
        aria-selected={value === id}
        onClick={() => onChange(id)}
        className={cn('min-h-10 flex-1 shrink-0 whitespace-nowrap rounded-[0.6rem] px-3 type-callout font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent', value === id ? 'bg-surface shadow-sm dark:bg-fill/40' : 'text-label-2')}
      >
        {text}{count ? ` · ${count}` : ''}
      </button>
    ))}
  </div>
);

export const Note = ({ children, action }) => (
  <div role="status" className="card mb-4 flex flex-wrap items-center gap-3 px-4 py-3 type-callout">
    <p className="min-w-0 flex-1 basis-52">{children}</p>
    {action}
  </div>
);

/** Feuille : en bas sur téléphone, au centre ailleurs. */
export const Sheet = ({ title, description, onClose, children, footer }) => (
  <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <Dialog.Content
        {...(description ? {} : { 'aria-describedby': undefined })}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-3xl bg-surface text-label outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[32rem] sm:max-w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:shadow-2xl"
      >
        <header className="flex items-start gap-2 py-3 pl-5 pr-3">
          <div className="min-w-0 flex-1 pt-2">
            <Dialog.Title className="break-words text-[20px] font-bold leading-tight">{title}</Dialog.Title>
            {description ? <Dialog.Description className="mt-1 text-[14px] text-label-2">{description}</Dialog.Description> : null}
          </div>
          <Dialog.Close asChild>
            <IconButton icon={X} label="Fermer" />
          </Dialog.Close>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer ? <footer className="flex justify-end gap-2 border-t border-line/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer> : null}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

/** Confirmation d'un geste à conséquence ; `onConfirm` peut être asynchrone. */
export const Confirm = ({ title, description, label, destructive, onConfirm, onClose }) => {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await onConfirm();
    onClose();
  };
  return (
    <Sheet
      title={title}
      description={description}
      onClose={onClose}
      footer={(
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant={destructive ? 'destructive' : 'primary'} onClick={go} disabled={busy}>{label}</Button>
        </>
      )}
    />
  );
};

/** Vide utile : ce qu'il n'y a pas, et quoi faire. */
export const Empty = ({ icon: Icon, title, children, action }) => (
  <div className="card flex flex-col items-center px-6 py-12 text-center">
    <Icon size={36} strokeWidth={1.6} aria-hidden="true" className="mb-3 text-label-2" />
    <p className="type-headline">{title}</p>
    {children ? <p className="mt-1 max-w-sm text-balance type-callout text-label-2">{children}</p> : null}
    {action ? <div className="mt-5">{action}</div> : null}
  </div>
);

/** En-tête d'une page : grand titre, une ligne dessous, les actions à droite. */
export const PageHead = ({ title, detail, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div className="min-w-0">
      <h1 className="break-words type-large-title">{title}</h1>
      {detail ? <p className="mt-1 type-callout text-label-2">{detail}</p> : null}
    </div>
    {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
  </div>
);

export const Switch = ({ label, detail, checked, onChange, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:opacity-60">
    <span className="min-w-0 flex-1">
      <span className="block type-callout font-semibold">{label}</span>
      {detail ? <span className="block type-footnote text-label-2">{detail}</span> : null}
    </span>
    <span aria-hidden="true" className={cn('relative h-[1.9rem] w-[3.1rem] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-accent' : 'bg-fill/35')}>
      <span className={cn('absolute left-0.5 top-0.5 h-[1.65rem] w-[1.65rem] rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-[1.2rem]')} />
    </span>
  </button>
);

export const Field = ({ label, children, className }) => (
  <label className={cn('mb-3 block text-[13px] font-medium text-label-2', className)}>
    <span className="mb-1 block">{label}</span>
    {children}
  </label>
);
