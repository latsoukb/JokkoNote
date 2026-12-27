/**
 * « Connecte Gemini » pour l'enseignant, comme dans SeNote : sa propre clé (palier gratuit de Google).
 * Elle reste sur cet appareil, par compte, et ne passe jamais par notre serveur : l'app appelle Google.
 */
import { googleSession } from './senote';
import { safeFetch, UserError } from './errors';

export const KEY_URL = 'https://aistudio.google.com/apikey';
// Si Google retire un modèle (404), le suivant est essayé. Mêmes modèles que SeNote (`lib/senia/byok.js`).
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash-lite'];

const slot = (name) => `jokko-${name}:${googleSession()?.user_id || 'local'}`;
export const loadKey = () => localStorage.getItem(slot('gemini')) || '';
export const saveKey = (key) => localStorage.setItem(slot('gemini'), key.trim());
export const removeKey = () => {
  localStorage.removeItem(slot('gemini'));
  localStorage.removeItem(slot('gemini-first'));
};
/** « Passer à Gemini » : la clé répond toujours, au lieu de servir seulement en secours. */
export const geminiFirst = () => Boolean(loadKey()) && localStorage.getItem(slot('gemini-first')) === 'true';
export const setGeminiFirst = (on) => localStorage.setItem(slot('gemini-first'), on ? 'true' : 'false');

export const looksLikeKey = (text) => /^(AIza|AQ\.)[0-9A-Za-z_-]{20,}$/.test((text || '').trim());
export const maskKey = (key) => `•••• ${key.slice(-4)}`;

const explain = (status) =>
  new UserError(
    [400, 401, 403].includes(status)
      ? 'Gemini refuse cette clé. Vérifie que tu l’as copiée en entier.'
      : status === 429
        ? 'Tu as atteint la limite gratuite de Gemini. Réessaie plus tard.'
        : 'Gemini ne répond pas pour le moment. Réessaie plus tard.',
    'gemini',
  );

const ask = async (key, body) => {
  let res;
  for (const model of MODELS) {
    res = await safeFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    }, 90_000);
    if (res.status !== 404) break;
  }
  if (!res.ok) throw explain(res.status);
  return res.json().catch(() => null);
};

/** Petite demande : seul compte le fait que Google accepte la clé. */
export const testKey = (key) =>
  ask(key.trim(), { contents: [{ role: 'user', parts: [{ text: 'Réponds seulement : OK' }] }], generationConfig: { maxOutputTokens: 16 } });

/** Réponse en texte (JSON attendu) à une consigne, un message et des images (data URL JPEG). */
export const askGemini = async ({ system, text, images, subjectImages = [] }) => {
  const picture = (url) => ({ inlineData: { mimeType: 'image/jpeg', data: url.split(',')[1] } });
  const data = await ask(loadKey(), {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [
      { text },
      ...(subjectImages.length ? [{ text: 'Images du SUJET (ce n’est pas la copie) :' }, ...subjectImages.map(picture)] : []),
      { text: 'Images de la COPIE de l’élève, dans l’ordre :' },
      ...images.map(picture),
    ] }],
    generationConfig: { maxOutputTokens: 8000, temperature: 0, responseMimeType: 'application/json' },
  });
  return (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
};
