import React from 'react';
import Logo from '../Logo';
import './entry.css';

const asset = (name) => `${process.env.PUBLIC_URL || ''}/entree/${name}`;

/** Vagues des coins, dessinées comme celles de SeNote, en orange. Une série par thème. */
const WAVES = {
  light: [
    { at: 'tl', box: '0 0 320 215', shapes: [
      { d: 'M0 0H320C215 20 125 75 0 180Z', from: '#ffe3c6', to: '#fff1e1' },
      { d: 'M0 0H212C130 22 85 62 0 105Z', from: '#ffb066', to: '#ff7a10' },
    ] },
    { at: 'tr', box: '0 0 340 160', shapes: [{ d: 'M340 14C240 60 200 160 0 158V0H340Z', from: '#fff2e3', to: '#ffdfbd', soft: true }] },
    { at: 'bl', box: '0 0 440 120', shapes: [{ d: 'M0 14C130 -8 200 26 270 66S390 116 440 120H0Z', from: '#ffeedb', to: '#ffd9b0', soft: true }] },
    { at: 'br', box: '0 0 420 200', shapes: [
      { d: 'M0 200C190 172 260 62 420 0V200Z', from: '#ffbd80', to: '#ff9d47' },
      { d: 'M132 200C240 160 290 98 420 74V200Z', from: '#ff8420', to: '#dd5200' },
    ] },
  ],
  dark: [
    { at: 'tl', box: '0 0 320 215', shapes: [
      { d: 'M0 0H320C190 28 90 105 0 215Z', from: '#c85208', to: '#4a1c02', crest: 'M320 0C190 28 90 105 0 215' },
      { d: 'M0 0H292C190 22 90 62 0 122Z', from: '#a8430a', to: '#2f1202', crest: 'M292 0C190 22 90 62 0 122' },
    ] },
    { at: 'br', box: '0 0 462 180', shapes: [
      { d: 'M0 180C120 150 230 70 350 55L300 180Z', from: '#b1480a', to: '#521f02', crest: 'M0 180C120 150 230 70 350 55' },
      { d: 'M185 180C260 120 330 40 462 0V180Z', from: '#f57c1c', to: '#a03c04', crest: 'M185 180C260 120 330 40 462 0' },
      { d: 'M295 180C345 120 390 70 462 36V180Z', from: '#9a3a05', to: '#3d1702' },
    ] },
  ],
};

const Waves = () =>
  Object.entries(WAVES).map(([theme, corners]) => (
    <div key={theme} className={`entry-waves entry-waves-${theme}`} aria-hidden="true">
      {corners.map(({ at, box, shapes }) => (
        <svg key={at} className={`entry-wave-${at}`} viewBox={box} preserveAspectRatio="none">
          {shapes.map(({ d, from, to, crest, soft }, i) => {
            const id = `entry-${theme}-${at}-${i}`;
            // Du creux vers la crête ; une vague douce se fond dans le fond du côté du cahier.
            const axis = soft ? [at[1] === 'r' ? 0.1 : 0.95, 0.5, at[1] === 'r' ? 1 : 0, 0.5] : at[0] === 'b' ? [0.35, 0, 0.75, 1] : [0.75, 1, 0.1, 0];
            return (
              <g key={d}>
                <linearGradient id={id} x1={axis[0]} y1={axis[1]} x2={axis[2]} y2={axis[3]}>
                  <stop stopColor={from} stopOpacity={soft ? 0 : 1} />
                  <stop offset="1" stopColor={to} />
                </linearGradient>
                <path className="entry-wave" d={d} fill={`url(#${id})`} />
                {crest ? <path d={crest} fill="none" stroke="#ffa050" strokeOpacity=".75" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /> : null}
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  ));

/** Le stylo rouge, tenu comme pour écrire : pointe en (0, 0), corps levé, donc un peu plus large en haut. */
const PEN = 'M0 0C1 -1.3 3 -2 5.5 -2.4L11 -3.6L46 -9.2Q50 -9.9 56 -10L292 -14.6C305 -14.6 310 -8 310 0S305 14.6 292 14.6L56 10Q50 9.9 46 9.2L11 3.6L5.5 2.4C3 2 1 1.3 0 0Z';
/** Où finit la dernière ligne corrigée (affiché par scripts/copies-connexion.py). */
const LAST_WORD = '325.6 660.1';

const RedPen = () => (
  <svg className="entry-pen" viewBox="0 0 595 842">
    <defs>
      <linearGradient id="entry-pen-body" x1="0" y1="-14" x2="0" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#c81e28" />
        <stop offset=".22" stopColor="#ff6b66" />
        <stop offset=".5" stopColor="#dc2430" />
        <stop offset=".82" stopColor="#a3101c" />
        <stop offset="1" stopColor="#7c0a14" />
      </linearGradient>
      <linearGradient id="entry-pen-grip" x1="0" y1="-10" x2="0" y2="10" gradientUnits="userSpaceOnUse">
        <stop stopColor="#e9ebf0" />
        <stop offset=".35" stopColor="#ffffff" />
        <stop offset="1" stopColor="#a7adba" />
      </linearGradient>
      <linearGradient id="entry-pen-shade" x1="0" y1="0" x2="300" y2="0" gradientUnits="userSpaceOnUse">
        <stop stopColor="#2c1a10" stopOpacity=".55" />
        <stop offset=".35" stopColor="#2c1a10" stopOpacity=".28" />
        <stop offset="1" stopColor="#2c1a10" stopOpacity="0" />
      </linearGradient>
      <filter id="entry-pen-far" x="-20%" y="-150%" width="140%" height="400%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>
    <g transform={`translate(${LAST_WORD})`}>
      <path d="M0 0L40 -7L290 -17V17L40 8Z" transform="rotate(3)" fill="url(#entry-pen-shade)" filter="url(#entry-pen-far)" />
      <g transform="rotate(-42)">
        <path d={PEN} fill="url(#entry-pen-body)" stroke="#6d0a12" strokeWidth=".7" />
        <path d="M0 0C1 -1.3 3 -2 5.5 -2.4L11 -3.6L46 -9.2Q50.5 0 46 9.2L11 3.6L5.5 2.4C3 2 1 1.3 0 0Z" fill="url(#entry-pen-grip)" stroke="#8b8f9a" strokeWidth=".6" />
        <path d="M0 0C1 -1.3 3 -2 5.5 -2.4L11 -3.6Q12.5 0 11 3.6L5.5 2.4C3 2 1 1.3 0 0Z" fill="#b3141f" />
        <path d="M236 -13.4Q242 0 236 13.4M246 -13.6Q252 0 246 13.6" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" />
      </g>
    </g>
  </svg>
);

/**
 * Écran d'entrée : entre des vagues orange, trois copies d'élèves dont celle du dessus vient d'être corrigée, le stylo
 * rouge au bout de la dernière remarque ; puis le logo, le slogan et l'action. L'écriture vient de scripts/copies-connexion.py.
 */
const EntryScreen = ({ children, footer }) => (
  <div className="entry text-label" style={{ '--paper': `url("${asset('seyes.png')}")` }}>
    <Waves />
    <div className="entry-layout">
      <div className="entry-copies" aria-hidden="true">
        {[3, 2, 1].map((n) => (
          <div key={n} className={`entry-copy entry-copy-${n}`}>
            <img src={asset(`copie-${n}.svg`)} alt="" draggable={false} />
            {n === 1 ? <RedPen /> : null}
          </div>
        ))}
      </div>
      <main className="entry-side">
        <div className="entry-panel">
          <h1 className="entry-brand">
            <Logo className="entry-logo" />
            <span className="entry-slogan">Ton bureau de professeur.</span>
          </h1>
          {children}
        </div>
        {footer ? <footer className="entry-footer">{footer}</footer> : null}
      </main>
    </div>
  </div>
);

export default EntryScreen;
