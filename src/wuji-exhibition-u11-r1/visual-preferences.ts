import {
  DEFAULT_VISUAL_PREFERENCES,
  type StageEdition,
  type ThemeMode,
  type VisualPreferences,
} from "./types";

export const VISUAL_PREFERENCE_KEY = "axis.exhibition.u11.visual.v1";

export function decodeVisualPreferences(
  raw: string | null,
): VisualPreferences {
  if (!raw) return { ...DEFAULT_VISUAL_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<VisualPreferences> | null;
    const edition: StageEdition =
      parsed?.edition === "atelier" || parsed?.edition === "mercury"
        ? parsed.edition
        : DEFAULT_VISUAL_PREFERENCES.edition;
    const theme: ThemeMode =
      parsed?.theme === "light" || parsed?.theme === "dark"
        ? parsed.theme
        : DEFAULT_VISUAL_PREFERENCES.theme;
    return { edition, theme };
  } catch {
    return { ...DEFAULT_VISUAL_PREFERENCES };
  }
}

export function readVisualPreferences(): VisualPreferences {
  try {
    return decodeVisualPreferences(localStorage.getItem(VISUAL_PREFERENCE_KEY));
  } catch {
    return { ...DEFAULT_VISUAL_PREFERENCES };
  }
}

export function saveVisualPreferences(next: VisualPreferences): void {
  try {
    localStorage.setItem(VISUAL_PREFERENCE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restrictions; runtime state still updates.
  }
}
