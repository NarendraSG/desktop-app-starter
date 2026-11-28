import type { PassportCheck } from '@shared/ipc/passport-types';

export interface ComplianceInput {
  faceCount: number;
  /** Head height / photo height after cropping. Null when no face was found. */
  headRatio: number | null;
  headMin: number;
  headMax: number;
  /** Horizontal distance of the face from the photo centre, as a fraction of the photo width. */
  centerOffset: number | null;
  /** True when the whole head (crown to chin) lies inside the crop. */
  headInsideFrame: boolean;
  /** Cropped source width / output width. Below 1 means the photo was enlarged. */
  resolutionRatio: number;
  /** Mean brightness of the face region, 0..255. Null when unknown. */
  faceLuma: number | null;
  backgroundKept: boolean;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function evaluateCompliance(input: ComplianceInput): PassportCheck[] {
  const checks: PassportCheck[] = [];

  if (input.faceCount === 0) {
    checks.push({
      id: 'face',
      status: 'error',
      message: 'No face found. The photo was centre-cropped; use a clear, front-facing photo.',
    });
  } else if (input.faceCount > 1) {
    checks.push({
      id: 'face',
      status: 'warn',
      message: `${input.faceCount} faces found. The largest one was used; a passport photo must show one person.`,
    });
  } else {
    checks.push({ id: 'face', status: 'ok', message: 'One face found.' });
  }

  if (input.headRatio !== null) {
    if (!input.headInsideFrame) {
      checks.push({
        id: 'framing',
        status: 'error',
        message: 'The head is cut off by the frame. Reduce the zoom or move the photo.',
      });
    } else {
      checks.push({ id: 'framing', status: 'ok', message: 'The whole head is inside the frame.' });
    }

    const range = `${pct(input.headMin)} to ${pct(input.headMax)}`;
    if (input.headRatio < input.headMin) {
      checks.push({
        id: 'head-size',
        status: 'warn',
        message: `Head is ${pct(input.headRatio)} of the photo height, below the ${range} guideline. Zoom in.`,
      });
    } else if (input.headRatio > input.headMax) {
      checks.push({
        id: 'head-size',
        status: 'warn',
        message: `Head is ${pct(input.headRatio)} of the photo height, above the ${range} guideline. Zoom out.`,
      });
    } else {
      checks.push({
        id: 'head-size',
        status: 'ok',
        message: `Head is ${pct(input.headRatio)} of the photo height (guideline ${range}).`,
      });
    }
  }

  if (input.centerOffset !== null) {
    if (Math.abs(input.centerOffset) > 0.08) {
      checks.push({ id: 'centered', status: 'warn', message: 'The face is off-centre horizontally.' });
    } else {
      checks.push({ id: 'centered', status: 'ok', message: 'The face is centred.' });
    }
  }

  if (input.resolutionRatio < 1) {
    checks.push({
      id: 'resolution',
      status: input.resolutionRatio < 0.6 ? 'error' : 'warn',
      message: `The source is ${pct(input.resolutionRatio)} of the pixels needed, so it was enlarged and may look soft. Use a larger photo or a lower DPI.`,
    });
  } else {
    checks.push({ id: 'resolution', status: 'ok', message: 'Resolution is sufficient.' });
  }

  if (input.faceLuma !== null) {
    if (input.faceLuma < 70) {
      checks.push({ id: 'exposure', status: 'warn', message: 'The face looks too dark. Raise the brightness.' });
    } else if (input.faceLuma > 205) {
      checks.push({ id: 'exposure', status: 'warn', message: 'The face looks too bright. Lower the brightness.' });
    } else {
      checks.push({ id: 'exposure', status: 'ok', message: 'Exposure looks fine.' });
    }
  }

  if (input.backgroundKept) {
    checks.push({
      id: 'background',
      status: 'warn',
      message: 'The original background is kept. Most authorities require a plain, light background.',
    });
  } else {
    checks.push({ id: 'background', status: 'ok', message: 'Plain background applied.' });
  }

  return checks;
}
