/**
 * Corrections en cours, gardées sur cet appareil. `base` : le PDF sur lequel les traits sont posés ;
 * `sent` : la copie corrigée que ces traits ont produite. Tant qu'elle est la dernière, les traits restent
 * modifiables ; corrigée depuis un autre appareil, on repart de sa version.
 */
const key = (devoirId, studentId) => `jokko-correction:${devoirId}:${studentId}`;

export const loadDraft = (devoirId, copy) => {
  try {
    const draft = JSON.parse(localStorage.getItem(key(devoirId, copy.student_id)) || 'null');
    const current = draft && draft.version === copy.file_path && draft.sent === (copy.corrected_path || null);
    if (current) return draft;
  } catch {
    /* brouillon illisible : repartir de la copie */
  }
  return { version: copy.file_path, base: copy.corrected_path || copy.file_path, sent: copy.corrected_path || null, pages: {}, dirty: false };
};

/** false : plus de place sur l'appareil (l'écran le dit). */
export const saveDraft = (devoirId, studentId, draft) => {
  try {
    localStorage.setItem(key(devoirId, studentId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
};
