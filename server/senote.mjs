/**
 * Comptes Google de SeNote (Supabase). Le serveur ne croit rien de ce que dit l'app : il présente le jeton
 * à la base, qui répond le rôle et la validation (SeNote : supabase/roles.sql).
 */
// Valeurs publiques par conception (les mêmes que dans l'application SeNote).
const URL_BASE = (process.env.SENOTE_SUPABASE_URL || 'https://yftgvqbqrflqcikmotcm.supabase.co').replace(/\/$/, '');
const ANON_KEY = process.env.SENOTE_SUPABASE_ANON_KEY || 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu';
/** Un retrait de validation prend effet au plus tard après ce délai. */
const CACHE_MS = 60_000;

const cache = new Map();

/** { id, displayName, status: 'approved' | 'pending' | 'not_teacher' }, ou null si le jeton est refusé. */
export const senoteAccount = async (token) => {
  if (!token || token.split('.').length !== 3) return null;
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return hit.account;
  const headers = { apikey: ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const rpc = await fetch(`${URL_BASE}/rest/v1/rpc/my_account`, { method: 'POST', headers, body: '{}' });
  if (!rpc.ok) return null;
  const me = await rpc.json();
  const who = await fetch(`${URL_BASE}/auth/v1/user`, { headers });
  if (!who.ok) return null;
  const user = await who.json();
  if (!me?.user_id || user?.id !== me.user_id) return null;
  const account = {
    id: `sb-${me.user_id}`,
    displayName: user.user_metadata?.full_name || user.email || 'Enseignant',
    status: me.role !== 'teacher' ? 'not_teacher' : me.teacher === 'approved' ? 'approved' : 'pending',
  };
  if (cache.size > 500) cache.clear();
  // Seuls les « validés » sont gardés : une validation toute fraîche prend effet tout de suite.
  if (account.status === 'approved') cache.set(token, { account, until: Date.now() + CACHE_MS });
  return account;
};

export const REFUSALS = {
  not_teacher: 'Ce compte n’est pas un compte enseignant. Choisissez « Enseignant » dans les réglages de SeNote.',
  pending: 'Compte enseignant en attente de validation.',
};
