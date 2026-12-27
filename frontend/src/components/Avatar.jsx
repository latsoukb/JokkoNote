import React, { useState } from 'react';
import { cn } from '../lib/utils';

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

/** La photo du compte Google, ou les initiales si elle manque ou ne s'ouvre pas. */
const Avatar = ({ name, photo, size = 36, className }) => {
  const [broken, setBroken] = useState(false);
  const box = { width: size, height: size };
  if (photo && !broken) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} style={box} className={cn('shrink-0 rounded-full object-cover', className)} />;
  }
  return (
    <span aria-hidden="true" style={{ ...box, fontSize: size * 0.38 }} className={cn('flex shrink-0 items-center justify-center rounded-full bg-fill/20 font-semibold text-label', className)}>
      {initials(name)}
    </span>
  );
};

export default Avatar;
