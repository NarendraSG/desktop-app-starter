import { describe, expect, it } from 'vitest';
import { evaluateCompliance, type ComplianceInput } from '../compliance';

const good: ComplianceInput = {
  faceCount: 1,
  headRatio: 0.75,
  headMin: 0.7,
  headMax: 0.8,
  centerOffset: 0,
  headInsideFrame: true,
  resolutionRatio: 1.5,
  faceLuma: 130,
  backgroundKept: false,
};

const statusOf = (input: ComplianceInput, id: string) => evaluateCompliance(input).find((c) => c.id === id)?.status;

describe('evaluateCompliance', () => {
  it('passes a good photo with no warnings', () => {
    expect(evaluateCompliance(good).every((c) => c.status === 'ok')).toBe(true);
  });

  it('errors when no face is found and skips the face-dependent checks', () => {
    const checks = evaluateCompliance({
      ...good,
      faceCount: 0,
      headRatio: null,
      centerOffset: null,
      faceLuma: null,
    });
    expect(checks.find((c) => c.id === 'face')?.status).toBe('error');
    expect(checks.some((c) => c.id === 'head-size')).toBe(false);
  });

  it('warns about several faces', () => {
    expect(statusOf({ ...good, faceCount: 2 }, 'face')).toBe('warn');
  });

  it('warns when the head is too small or too large', () => {
    expect(statusOf({ ...good, headRatio: 0.5 }, 'head-size')).toBe('warn');
    expect(statusOf({ ...good, headRatio: 0.95 }, 'head-size')).toBe('warn');
  });

  it('errors when the head is cut off', () => {
    expect(statusOf({ ...good, headInsideFrame: false }, 'framing')).toBe('error');
  });

  it('warns when the face is off-centre', () => {
    expect(statusOf({ ...good, centerOffset: -0.2 }, 'centered')).toBe('warn');
  });

  it('warns when the source is slightly small and errors when it is far too small', () => {
    expect(statusOf({ ...good, resolutionRatio: 0.8 }, 'resolution')).toBe('warn');
    expect(statusOf({ ...good, resolutionRatio: 0.4 }, 'resolution')).toBe('error');
  });

  it('flags dark and bright faces', () => {
    expect(statusOf({ ...good, faceLuma: 40 }, 'exposure')).toBe('warn');
    expect(statusOf({ ...good, faceLuma: 230 }, 'exposure')).toBe('warn');
  });

  it('warns when the original background is kept', () => {
    expect(statusOf({ ...good, backgroundKept: true }, 'background')).toBe('warn');
  });
});
