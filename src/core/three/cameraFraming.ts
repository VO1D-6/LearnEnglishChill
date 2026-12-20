import * as THREE from 'three';

/**
 * Compute camera distance so that a world-space teaching zone (safeWidth x safeHeight)
 * fits cleanly inside the viewport across 16:10, 16:9, 4:3, and 3:2 tablet aspect ratios.
 */
export function computeSafeCameraDistance(
  aspect: number,
  safeWidth: number,
  safeHeight: number,
  fovDeg = 42,
  margin = 1.1
): number {
  const safeAspect = Math.max(0.5, aspect);
  const vFovRad = (fovDeg * Math.PI) / 180;
  const tanHalfV = Math.tan(vFovRad / 2);
  const tanHalfH = tanHalfV * safeAspect;

  const distForHeight = ((safeHeight * margin) / 2) / tanHalfV;
  const distForWidth = ((safeWidth * margin) / 2) / tanHalfH;

  return Math.max(distForHeight, distForWidth);
}

/**
 * Position a PerspectiveCamera smoothly above and in front of targetLookAt
 * while guaranteeing safe horizontal & vertical framing.
 */
export function frameCameraForBounds(
  camera: THREE.PerspectiveCamera,
  aspect: number,
  target: THREE.Vector3,
  safeWidth: number,
  safeHeight: number,
  pitchDeg = 28,
  yawDeg = 0,
  margin = 1.12
): void {
  camera.aspect = Math.max(0.5, aspect);
  const dist = computeSafeCameraDistance(camera.aspect, safeWidth, safeHeight, camera.fov, margin);
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const yawRad = (yawDeg * Math.PI) / 180;

  const horizDist = Math.cos(pitchRad) * dist;
  const yOffset = Math.sin(pitchRad) * dist;
  const xOffset = Math.sin(yawRad) * horizDist;
  const zOffset = Math.cos(yawRad) * horizDist;

  camera.position.set(target.x + xOffset, target.y + yOffset, target.z + zOffset);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
