export const DANGER_SIGN_KEYWORDS = [
  'fever',
  'bukhar',
  'tapman',
  'bleeding',
  'khoon',
  'convulsion',
  'jhatke',
  'daura',
  'breathing',
  'saans',
  'severe weakness',
  'kamzori',
  'vomiting',
  'dast',
  'swelling'
];

/**
 * Deterministically checks if any reported symptom contains a clinical danger sign.
 * Returns true if danger sign is detected in any symptom string.
 */
export function checkDangerSigns(symptoms: string[]): boolean {
  if (!symptoms || !Array.isArray(symptoms)) return false;
  const combined = symptoms.join(' ').toLowerCase();
  return DANGER_SIGN_KEYWORDS.some(keyword => combined.includes(keyword));
}

/**
 * Normalizes name strings for fuzzy comparison
 */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/^(smt\.|shrimati|smt|mrs\.|ms\.)\s+/i, '');
}
