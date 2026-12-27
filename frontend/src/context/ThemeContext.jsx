import React, { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext({ theme: 'light', choice: 'auto', setChoice: () => {} });
const system = () => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

/** « auto » suit l'appareil, y compris quand il change de thème pendant que la page est ouverte. */
export const ThemeProvider = ({ children }) => {
  const [choice, choose] = useState(() => localStorage.getItem('jokko-theme') || 'auto');
  const [device, setDevice] = useState(system);
  const theme = choice === 'auto' ? device : choice;

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    const read = () => setDevice(system());
    query?.addEventListener?.('change', read);
    return () => query?.removeEventListener?.('change', read);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const setChoice = (next) => {
    if (next === 'auto') localStorage.removeItem('jokko-theme');
    else localStorage.setItem('jokko-theme', next);
    choose(next);
  };

  return <ThemeContext.Provider value={{ theme, choice, setChoice }}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
