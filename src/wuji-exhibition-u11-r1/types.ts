export type StageEdition = "mercury" | "atelier";
export type ThemeMode = "dark" | "light";
export type CameraPreset = "solver" | "side" | "back";

export interface VisualPreferences {
  edition: StageEdition;
  theme: ThemeMode;
}

export const DEFAULT_VISUAL_PREFERENCES: VisualPreferences = {
  edition: "mercury",
  theme: "dark",
};
