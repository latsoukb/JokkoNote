/**
 * La classe en direct (SeNote : `supabase/direct.sql`) : un numéro change, pour ce compte seul, à chaque copie,
 * demande ou lecture. On relit alors les listes ; rien de scolaire ne passe par le canal. Sans réponse du serveur,
 * la relecture chaque minute continue seule.
 */
import { RealtimeClient } from '@supabase/realtime-js';
import { ANON_KEY, freshGoogleSession, googleSession, URL_BASE } from './senote';

const GROUP_MS = 200;
const TRIES = 4;
const REST_MS = 5 * 60_000;

export const watchClass = (action) => {
  const userId = googleSession()?.user_id;
  if (!userId) return () => {};
  const client = new RealtimeClient(`${URL_BASE.replace(/^http/, 'ws')}/realtime/v1`, {
    params: { apikey: ANON_KEY },
    accessToken: async () => (await freshGoogleSession().catch(() => null))?.access_token || null,
  });
  let channel = null;
  let failures = 0;
  let joined = false;
  let retry = null;
  let timer = null;
  let stopped = false;
  const tell = () => {
    clearTimeout(timer);
    timer = setTimeout(action, GROUP_MS);
  };
  const close = () => {
    const old = channel;
    channel = null;
    if (old) client.removeChannel(old);
  };
  const open = async () => {
    failures = 0;
    await client.setAuth();
    if (stopped) return;
    const mine = client
      .channel(`classe:${userId}`, { config: { private: true } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_signals', filter: `user_id=eq.${userId}` }, tell);
    channel = mine;
    mine.subscribe((status) => {
      if (channel !== mine) return;
      if (status === 'SUBSCRIBED') {
        failures = 0;
        if (joined) tell(); // reconnecté : ce qui est passé pendant la coupure est relu
        joined = true;
      } else if ((failures += 1) >= TRIES) {
        // Serveur sans direct.sql, ou réseau qui bloque : inutile d'insister à chaque seconde.
        close();
        retry = setTimeout(open, REST_MS);
      }
    });
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(timer);
    close();
    client.disconnect();
  };
};
