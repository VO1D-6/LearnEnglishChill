import { describe, expect, it } from 'vitest';
import { computeSafeCameraDistance } from '../src/core/three/cameraFraming';

const TABLET_ASPECTS = [
  { label: '16:10', aspect: 1.6 },
  { label: '16:9', aspect: 16 / 9 },
  { label: '4:3', aspect: 4 / 3 },
  { label: '3:2', aspect: 1.5 }
] as const;

describe('cameraFraming', () => {
  it('computes positive finite distances across 16:10, 16:9, 4:3, and 3:2 tablet aspect ratios', () => {
    for (const { aspect } of TABLET_ASPECTS) {
      const distance = computeSafeCameraDistance(aspect, 14, 8);
      expect(Number.isFinite(distance)).toBe(true);
      expect(distance).toBeGreaterThan(0);
    }
  });

  it('yields a strictly larger distance for narrow 4:3 tablets than 16:9 when safeWidth dominates', () => {
    const safeWidth = 14;
    const safeHeight = 8;

    const dist4By3 = computeSafeCameraDistance(4 / 3, safeWidth, safeHeight);
    const dist3By2 = computeSafeCameraDistance(1.5, safeWidth, safeHeight);
    const dist16By10 = computeSafeCameraDistance(1.6, safeWidth, safeHeight);
    const dist16By9 = computeSafeCameraDistance(16 / 9, safeWidth, safeHeight);

    expect(dist4By3).toBeGreaterThan(dist16By9);
    expect(dist4By3).toBeGreaterThan(dist3By2);
    expect(dist3By2).toBeGreaterThan(dist16By10);
    expect(dist16By10).toBeGreaterThan(dist16By9);
  });

  it('guarantees back-projected visible width and height cover safeWidth and safeHeight on all 4 aspect ratios', () => {
    const fovDeg = 42;
    const fovRad = (fovDeg * Math.PI) / 180;
    const tanHalfV = Math.tan(fovRad / 2);

    const boundsList = [
      { safeWidth: 14, safeHeight: 8 },
      { safeWidth: 8, safeHeight: 10 }
    ];

    for (const { safeWidth, safeHeight } of boundsList) {
      for (const { aspect } of TABLET_ASPECTS) {
        const d = computeSafeCameraDistance(aspect, safeWidth, safeHeight, fovDeg);
        const visibleHeight = 2 * d * tanHalfV;
        const visibleWidth = 2 * d * tanHalfV * aspect;

        expect(visibleWidth).toBeGreaterThanOrEqual(safeWidth);
        expect(visibleHeight).toBeGreaterThanOrEqual(safeHeight);
      }
    }
  });
});
