/** Narrow stages cap pixel ratio to keep mobile smooth; desktop renders crisp metallic highlights up to 2x. */
export function stagePixelRatio(
  deviceRatio: number,
  viewportWidth: number,
): number {
  const ratio =
    Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const cap = viewportWidth > 0 && viewportWidth < 760 ? 1.25 : 2;
  return Math.min(ratio, cap);
}

/** Request another animation frame only while playback, a camera/parallax transition, or a dirty redraw is active. */
export function keepFrameLoop(
  playing: boolean,
  dirty: boolean,
  settling = false,
): boolean {
  return playing || dirty || settling;
}

/** Pose and camera JSON probes run on settled frames so active playback stays lean. */
export function writePoseProbe(playing: boolean): boolean {
  return !playing;
}
