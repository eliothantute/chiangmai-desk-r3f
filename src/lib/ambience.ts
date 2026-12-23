// Ambiance jour / nuit : `night` est animé (0 = jour studio, 1 = nuit Chiang Mai) vers `target`, piloté par le bouton
// de Diorama.tsx (événement TOGGLE_NIGHT). Lu à chaque image par <Ambience /> (DioramaScene).
export const ambience = { night: 0, target: 0 };
export const TOGGLE_NIGHT = "toggle-night";
export const NIGHT_CHANGED = "night-changed";
