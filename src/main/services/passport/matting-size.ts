// MODNet works best with the shortest side near 512; both sides must be multiples of 32.
const MATTING_SHORT_SIDE = 512;
const MATTING_MAX_SIDE = 1024;
const MATTING_STEP = 32;

export function computeMattingSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(MATTING_SHORT_SIDE / Math.min(width, height), MATTING_MAX_SIDE / Math.max(width, height));
  const snap = (v: number) => Math.max(MATTING_STEP, Math.round((v * scale) / MATTING_STEP) * MATTING_STEP);
  return { width: snap(width), height: snap(height) };
}
