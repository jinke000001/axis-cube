/** Narrow stages render the hand at 1×. Wide stages stay at the previous 1.5× cap. */
export function stagePixelRatio(deviceRatio: number, viewportWidth: number): number {
  const ratio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const cap = viewportWidth > 0 && viewportWidth < 900 ? 1 : 1.5;
  return Math.min(ratio, cap);
}

/** Request another frame only while playback is running or a draw is still pending. */
export function keepFrameLoop(playing: boolean, dirty: boolean): boolean {
  return playing || dirty;
}

/** Pose and camera JSON are for a settled frame. Playback keeps the scalar probe. */
export function writePoseProbe(playing: boolean): boolean {
  return !playing;
}
