/**
 * Marks copied from the teaching-stage dataset after a rendered frame.
 * The poster stays up until this says the premiere camera has drawn solid
 * hands and a colored cube. Wireframe and ortho cuts keep it up.
 */
export interface HeroFrameMarks {
  heroMode?: string;
  xrayMode?: string;
  orthoCut?: string;
  availability?: string;
  pose?: string;
  renderCount?: string;
}

export const HERO_LIVE_SUBTITLE = "LIVE 04 // PRO SPEED SOLVE · 54 STEPS";

const PHASE_SUBTITLE: Record<string, string> = {
  black: "INIT 00 // CAD-XRAY BOOT [00:00]",
  "xray-front": "VIEW 01 // ORTHO FRONT [1:1] · X-RAY WIREFRAME",
  "xray-top-exploded": "VIEW 02 // ORTHO TOP · EXPLODED ASSEMBLY [Δ=0.88]",
  "xray-side": "VIEW 03 // ORTHO SIDE · CROSS-SECTION [Δ=0.32]",
  solve: HERO_LIVE_SUBTITLE,
};

/** While the still covers the scene, the header already shows the opening live line. */
export function heroSubtitle(phase: string, posterVisible: boolean): string {
  if (posterVisible) return HERO_LIVE_SUBTITLE;
  return PHASE_SUBTITLE[phase] ?? HERO_LIVE_SUBTITLE;
}

/** While the still covers the scene, the cut controls match the opening live frame. */
export function visibleHeroCut(phase: string, posterVisible: boolean): string {
  return posterVisible ? "solve" : phase;
}

export function isSolidHeroFrame(marks: HeroFrameMarks | null | undefined): boolean {
  if (!marks) return false;
  const renders = Number(marks.renderCount);
  return (
    marks.heroMode === "true" &&
    marks.xrayMode === "false" &&
    marks.orthoCut === "off" &&
    marks.availability === "available" &&
    Boolean(marks.pose) &&
    Number.isFinite(renders) &&
    renders >= 1
  );
}
