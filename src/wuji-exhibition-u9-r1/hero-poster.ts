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
