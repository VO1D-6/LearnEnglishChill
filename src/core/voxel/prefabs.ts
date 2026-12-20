import * as THREE from 'three';
import type { BlockColorRole } from '../../types/curriculum';
import {
  getBlockSideTexture,
  getLetterFaceTexture,
  getPixelTexture
} from '../three/pixelTextures';

function makeBox(
  w: number,
  h: number,
  d: number,
  colorOrMat: string | THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat =
    typeof colorOrMat === 'string'
      ? new THREE.MeshLambertMaterial({ color: colorOrMat })
      : colorOrMat;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface BrixRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hatSocket: THREE.Group;
  blanketMesh: THREE.Mesh;
}

export function createVoxelHat(hatId: string | null): THREE.Group | null {
  if (!hatId) return null;
  const g = new THREE.Group();
  if (hatId === 'explorer_cap') {
    g.add(makeBox(1.06, 0.28, 1.06, '#E07A5F', 0, 0.14, 0));
    g.add(makeBox(1.06, 0.1, 0.45, '#D45E41', 0, 0.05, 0.65));
  } else if (hatId === 'crown_hat') {
    g.add(makeBox(0.95, 0.16, 0.95, '#FFD166', 0, 0.08, 0));
    g.add(makeBox(0.18, 0.22, 0.18, '#FFD166', -0.35, 0.25, 0.35));
    g.add(makeBox(0.18, 0.22, 0.18, '#FFD166', 0.35, 0.25, 0.35));
    g.add(makeBox(0.18, 0.26, 0.18, '#FF5D8F', 0, 0.27, 0.35));
    g.add(makeBox(0.18, 0.22, 0.18, '#FFD166', -0.35, 0.25, -0.35));
    g.add(makeBox(0.18, 0.22, 0.18, '#FFD166', 0.35, 0.25, -0.35));
  } else if (hatId === 'glasses_hat') {
    g.add(makeBox(0.36, 0.28, 0.12, '#2B2D42', -0.25, -0.32, 0.56));
    g.add(makeBox(0.36, 0.28, 0.12, '#2B2D42', 0.25, -0.32, 0.56));
    g.add(makeBox(0.24, 0.2, 0.14, '#70D6FF', -0.25, -0.32, 0.565));
    g.add(makeBox(0.24, 0.2, 0.14, '#70D6FF', 0.25, -0.32, 0.565));
    g.add(makeBox(0.18, 0.08, 0.12, '#2B2D42', 0, -0.3, 0.56));
  }
  return g;
}

export function createBrixDino(hatId: string | null = null): BrixRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('brixSkin') });

  // Torso & belly
  bodyGroup.add(makeBox(0.95, 0.95, 0.85, skinMat, 0, 0.85, 0));
  bodyGroup.add(makeBox(0.68, 0.72, 0.12, '#CBEFBE', 0, 0.8, 0.41));

  // Tail + dorsal spikes
  bodyGroup.add(makeBox(0.55, 0.42, 0.6, skinMat, 0, 0.6, -0.65));
  bodyGroup.add(makeBox(0.32, 0.24, 0.45, skinMat, 0, 0.5, -1.1));
  bodyGroup.add(makeBox(0.16, 0.2, 0.2, '#FF9F68', 0, 1.05, -0.45));
  bodyGroup.add(makeBox(0.14, 0.18, 0.18, '#FF9F68', 0, 0.85, -0.82));

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0.06);
  head.add(makeBox(1.0, 0.88, 0.96, skinMat, 0, 0.3, 0));
  // Snout
  head.add(makeBox(0.76, 0.46, 0.42, skinMat, 0, 0.18, 0.62));
  // Rosy cheeks
  head.add(makeBox(0.12, 0.12, 0.06, '#FF9E9E', -0.46, 0.12, 0.46));
  head.add(makeBox(0.12, 0.12, 0.06, '#FF9E9E', 0.46, 0.12, 0.46));
  // Square Minecraft-style pixel eyes
  head.add(makeBox(0.18, 0.2, 0.06, '#1E2229', -0.26, 0.38, 0.48));
  head.add(makeBox(0.18, 0.2, 0.06, '#1E2229', 0.26, 0.38, 0.48));
  head.add(makeBox(0.07, 0.08, 0.07, '#FFFFFF', -0.22, 0.44, 0.49));
  head.add(makeBox(0.07, 0.08, 0.07, '#FFFFFF', 0.3, 0.44, 0.49));
  // Head spikes
  head.add(makeBox(0.16, 0.22, 0.2, '#FF9F68', 0, 0.83, -0.15));
  head.add(makeBox(0.16, 0.18, 0.18, '#FF9F68', 0, 0.78, 0.2));

  const hatSocket = new THREE.Group();
  hatSocket.position.set(0, 0.75, 0);
  const hat = createVoxelHat(hatId);
  if (hat) hatSocket.add(hat);
  head.add(hatSocket);
  bodyGroup.add(head);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.58, 1.08, 0.12);
  leftArm.add(makeBox(0.24, 0.45, 0.26, skinMat, 0, -0.16, 0));
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.58, 1.08, 0.12);
  rightArm.add(makeBox(0.24, 0.45, 0.26, skinMat, 0, -0.16, 0));
  bodyGroup.add(rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.26, 0.38, 0);
  leftLeg.add(makeBox(0.32, 0.42, 0.38, skinMat, 0, -0.18, 0));
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.26, 0.38, 0);
  rightLeg.add(makeBox(0.32, 0.42, 0.38, skinMat, 0, -0.18, 0));
  bodyGroup.add(rightLeg);

  // Bedtime blanket (hidden unless sleeping)
  const blanketMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('bedTop') });
  const blanketMesh = makeBox(1.3, 0.36, 1.4, blanketMat, 0, 0.35, -0.05);
  blanketMesh.visible = false;
  root.add(blanketMesh);

  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hatSocket,
    blanketMesh
  };
}

export function animateBrix(
  rig: BrixRig,
  elapsed: number,
  mode: 'idle' | 'happy' | 'eat' | 'sleep'
): void {
  rig.blanketMesh.visible = mode === 'sleep';
  if (mode === 'sleep') {
    rig.bodyGroup.rotation.x = -Math.PI / 2 + 0.15;
    rig.bodyGroup.position.set(0, 0.42, 0.25);
    rig.head.rotation.z = Math.sin(elapsed * 1.4) * 0.06;
    rig.leftArm.rotation.z = 0.2;
    rig.rightArm.rotation.z = -0.2;
    return;
  }

  rig.bodyGroup.rotation.x = 0;
  rig.bodyGroup.position.x = 0;
  rig.bodyGroup.position.z = 0;

  if (mode === 'happy') {
    rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 6.5)) * 0.45;
    rig.leftArm.rotation.z = -2.2 + Math.sin(elapsed * 10) * 0.35;
    rig.rightArm.rotation.z = 2.2 - Math.sin(elapsed * 10) * 0.35;
    rig.head.rotation.y = Math.sin(elapsed * 5) * 0.18;
    rig.leftLeg.rotation.x = Math.sin(elapsed * 8) * 0.3;
    rig.rightLeg.rotation.x = -Math.sin(elapsed * 8) * 0.3;
  } else if (mode === 'eat') {
    rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 9)) * 0.14;
    rig.head.rotation.x = Math.sin(elapsed * 12) * 0.22;
    rig.leftArm.rotation.x = -0.7;
    rig.rightArm.rotation.x = -0.7;
    rig.leftArm.rotation.z = 0.1;
    rig.rightArm.rotation.z = -0.1;
  } else {
    rig.bodyGroup.position.y = Math.sin(elapsed * 2.4) * 0.05;
    rig.head.rotation.x = Math.sin(elapsed * 1.6) * 0.04;
    rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.12;
    rig.leftArm.rotation.x = 0;
    rig.rightArm.rotation.x = 0;
    rig.leftArm.rotation.z = -0.18 + Math.sin(elapsed * 2.4) * 0.08;
    rig.rightArm.rotation.z = 0.18 - Math.sin(elapsed * 2.4) * 0.08;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
  }
}

export function createGrassIslandBase(halfExtent: number): THREE.Group {
  const g = new THREE.Group();
  const size = halfExtent * 2 + 1;
  const count = size * size;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  const grassMat = [
    new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') }),
    new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') }),
    new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') }),
    new THREE.MeshLambertMaterial({ map: getPixelTexture('dirt') }),
    new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') }),
    new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') })
  ];
  const dirtMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('dirt') });

  const grassInst = new THREE.InstancedMesh(boxGeo, grassMat, count);
  const dirtInst = new THREE.InstancedMesh(boxGeo, dirtMat, count);
  grassInst.receiveShadow = true;
  dirtInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let x = -halfExtent; x <= halfExtent; x++) {
    for (let z = -halfExtent; z <= halfExtent; z++) {
      dummy.position.set(x, -0.5, z);
      dummy.updateMatrix();
      grassInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, -1.5, z);
      dummy.updateMatrix();
      dirtInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  dirtInst.instanceMatrix.needsUpdate = true;
  g.add(grassInst, dirtInst);
  return g;
}

export function createVoxelTree(): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });
  const leafMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('leaves') });
  for (let y = 0; y < 3; y++) {
    g.add(makeBox(0.85, 1.0, 0.85, barkMat, 0, y + 0.5, 0));
  }
  g.add(makeBox(2.5, 1.0, 2.5, leafMat, 0, 3.2, 0));
  g.add(makeBox(1.8, 0.9, 1.8, leafMat, 0, 4.1, 0));
  return g;
}

export function createVoxelSun(): THREE.Group {
  const g = new THREE.Group();
  g.add(makeBox(1.4, 1.4, 1.4, '#FFD166', 0, 0, 0));
  g.add(makeBox(0.18, 0.18, 0.08, '#4A341C', -0.28, 0.12, 0.72));
  g.add(makeBox(0.18, 0.18, 0.08, '#4A341C', 0.28, 0.12, 0.72));
  g.add(makeBox(0.32, 0.1, 0.08, '#E07A5F', 0, -0.18, 0.72));
  return g;
}

export function createVoxelCloud(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });
  g.add(makeBox(2.2, 0.65, 1.1, mat, 0, 0, 0));
  g.add(makeBox(1.2, 0.55, 0.95, mat, -0.2, 0.5, 0));
  return g;
}

export function createVoxelProp(prefabId: string): THREE.Group {
  const g = new THREE.Group();

  if (prefabId === 'sheep') {
    const wool = new THREE.MeshLambertMaterial({ map: getPixelTexture('sheepWool') });
    g.add(makeBox(1.15, 0.85, 1.35, wool, 0, 0.75, 0));
    g.add(makeBox(0.7, 0.66, 0.66, '#F2D7B6', 0, 0.98, 0.82));
    g.add(makeBox(0.76, 0.24, 0.68, wool, 0, 1.24, 0.8));
    g.add(makeBox(0.12, 0.14, 0.06, '#2B2D42', -0.18, 1.0, 1.16));
    g.add(makeBox(0.12, 0.14, 0.06, '#2B2D42', 0.18, 1.0, 1.16));
    g.add(makeBox(0.24, 0.36, 0.24, '#6E5239', -0.35, 0.18, 0.42));
    g.add(makeBox(0.24, 0.36, 0.24, '#6E5239', 0.35, 0.18, 0.42));
    g.add(makeBox(0.24, 0.36, 0.24, '#6E5239', -0.35, 0.18, -0.42));
    g.add(makeBox(0.24, 0.36, 0.24, '#6E5239', 0.35, 0.18, -0.42));
    return g;
  }

  if (prefabId === 'elephant') {
    const skin = new THREE.MeshLambertMaterial({ map: getPixelTexture('elephantSkin') });
    g.add(makeBox(1.35, 1.05, 1.65, skin, 0, 0.95, 0));
    g.add(makeBox(1.0, 0.92, 0.92, skin, 0, 1.2, 1.05));
    // Big floppy voxel ears
    g.add(makeBox(0.2, 0.8, 0.72, skin, -0.62, 1.25, 0.9));
    g.add(makeBox(0.2, 0.8, 0.72, skin, 0.62, 1.25, 0.9));
    // Trunk lifted cheerfully
    g.add(makeBox(0.28, 0.28, 0.55, skin, 0, 1.0, 1.65));
    g.add(makeBox(0.26, 0.52, 0.26, skin, 0, 1.32, 1.82));
    // Eyes
    g.add(makeBox(0.14, 0.16, 0.06, '#1E2229', -0.25, 1.32, 1.52));
    g.add(makeBox(0.14, 0.16, 0.06, '#1E2229', 0.25, 1.32, 1.52));
    // Legs
    g.add(makeBox(0.36, 0.52, 0.36, skin, -0.42, 0.26, 0.52));
    g.add(makeBox(0.36, 0.52, 0.36, skin, 0.42, 0.26, 0.52));
    g.add(makeBox(0.36, 0.52, 0.36, skin, -0.42, 0.26, -0.52));
    g.add(makeBox(0.36, 0.52, 0.36, skin, 0.42, 0.26, -0.52));
    return g;
  }

  if (prefabId === 'puppy' || prefabId === 'dog') {
    g.add(makeBox(0.65, 0.55, 0.85, '#C68B59', 0, 0.5, 0));
    g.add(makeBox(0.6, 0.56, 0.56, '#D9A06B', 0, 0.9, 0.4));
    g.add(makeBox(0.35, 0.26, 0.22, '#FFF3DF', 0, 0.78, 0.72));
    g.add(makeBox(0.14, 0.1, 0.1, '#2B2D42', 0, 0.86, 0.84));
    g.add(makeBox(0.14, 0.34, 0.22, '#8C522B', -0.34, 0.86, 0.36));
    g.add(makeBox(0.14, 0.34, 0.22, '#8C522B', 0.34, 0.86, 0.36));
    g.add(makeBox(0.12, 0.12, 0.06, '#1E2229', -0.15, 0.96, 0.69));
    g.add(makeBox(0.12, 0.12, 0.06, '#1E2229', 0.15, 0.96, 0.69));
    g.add(makeBox(0.18, 0.3, 0.18, '#B57948', -0.2, 0.15, 0.28));
    g.add(makeBox(0.18, 0.3, 0.18, '#B57948', 0.2, 0.15, 0.28));
    g.add(makeBox(0.18, 0.3, 0.18, '#B57948', -0.2, 0.15, -0.28));
    g.add(makeBox(0.18, 0.3, 0.18, '#B57948', 0.2, 0.15, -0.28));
    return g;
  }

  if (prefabId === 'duck') {
    g.add(makeBox(0.54, 0.4, 0.62, '#FFD166', 0, 0.34, 0));
    g.add(makeBox(0.42, 0.4, 0.42, '#FFE07D', 0, 0.68, 0.18));
    g.add(makeBox(0.26, 0.12, 0.22, '#FF8C42', 0, 0.6, 0.45));
    g.add(makeBox(0.08, 0.08, 0.05, '#1E2229', -0.13, 0.74, 0.4));
    g.add(makeBox(0.08, 0.08, 0.05, '#1E2229', 0.13, 0.74, 0.4));
    g.add(makeBox(0.12, 0.16, 0.16, '#FF8C42', -0.14, 0.08, 0));
    g.add(makeBox(0.12, 0.16, 0.16, '#FF8C42', 0.14, 0.08, 0));
    return g;
  }

  if (prefabId === 'cow') {
    g.add(makeBox(1.1, 0.85, 1.45, '#FFFDF7', 0, 0.8, 0));
    g.add(makeBox(0.48, 0.45, 0.55, '#5E4638', -0.35, 0.85, 0.15));
    g.add(makeBox(0.45, 0.42, 0.5, '#5E4638', 0.35, 0.8, -0.25));
    g.add(makeBox(0.72, 0.68, 0.65, '#FFFDF7', 0, 1.05, 0.92));
    g.add(makeBox(0.56, 0.24, 0.2, '#FFB5B5', 0, 0.86, 1.28));
    g.add(makeBox(0.12, 0.14, 0.06, '#1E2229', -0.2, 1.12, 1.25));
    g.add(makeBox(0.12, 0.14, 0.06, '#1E2229', 0.2, 1.12, 1.25));
    g.add(makeBox(0.24, 0.4, 0.24, '#5E4638', -0.34, 0.2, 0.48));
    g.add(makeBox(0.24, 0.4, 0.24, '#5E4638', 0.34, 0.2, 0.48));
    g.add(makeBox(0.24, 0.4, 0.24, '#5E4638', -0.34, 0.2, -0.48));
    g.add(makeBox(0.24, 0.4, 0.24, '#5E4638', 0.34, 0.2, -0.48));
    return g;
  }

  if (prefabId === 'chicken') {
    g.add(makeBox(0.52, 0.46, 0.58, '#FFFDF7', 0, 0.42, 0));
    g.add(makeBox(0.38, 0.42, 0.38, '#FFFDF7', 0, 0.78, 0.15));
    g.add(makeBox(0.14, 0.14, 0.2, '#E63946', 0, 1.02, 0.18));
    g.add(makeBox(0.2, 0.1, 0.18, '#FF9F1C', 0, 0.74, 0.4));
    g.add(makeBox(0.08, 0.08, 0.04, '#1E2229', -0.11, 0.84, 0.35));
    g.add(makeBox(0.08, 0.08, 0.04, '#1E2229', 0.11, 0.84, 0.35));
    return g;
  }

  if (prefabId === 'crocodile') {
    g.add(makeBox(0.85, 0.42, 1.7, '#4EA858', 0, 0.35, 0));
    g.add(makeBox(0.75, 0.38, 0.9, '#5BBF66', 0, 0.38, 1.1));
    g.add(makeBox(0.16, 0.16, 0.16, '#FFD166', -0.25, 0.62, 0.72));
    g.add(makeBox(0.16, 0.16, 0.16, '#FFD166', 0.25, 0.62, 0.72));
    g.add(makeBox(0.45, 0.3, 0.8, '#4EA858', 0, 0.28, -1.15));
    return g;
  }

  if (prefabId === 'cat') {
    g.add(makeBox(0.58, 0.48, 0.75, '#FFAE5C', 0, 0.44, 0));
    g.add(makeBox(0.52, 0.48, 0.48, '#FFAE5C', 0, 0.78, 0.36));
    g.add(makeBox(0.14, 0.18, 0.12, '#FF8C42', -0.18, 1.08, 0.36));
    g.add(makeBox(0.14, 0.18, 0.12, '#FF8C42', 0.18, 1.08, 0.36));
    g.add(makeBox(0.1, 0.1, 0.05, '#1E2229', -0.14, 0.82, 0.61));
    g.add(makeBox(0.1, 0.1, 0.05, '#1E2229', 0.14, 0.82, 0.61));
    return g;
  }

  if (prefabId === 'pig') {
    g.add(makeBox(0.75, 0.62, 0.95, '#FF9EBB', 0, 0.52, 0));
    g.add(makeBox(0.62, 0.56, 0.56, '#FF9EBB', 0, 0.76, 0.55));
    g.add(makeBox(0.32, 0.22, 0.16, '#FF7096', 0, 0.66, 0.85));
    g.add(makeBox(0.1, 0.1, 0.05, '#1E2229', -0.18, 0.84, 0.84));
    g.add(makeBox(0.1, 0.1, 0.05, '#1E2229', 0.18, 0.84, 0.84));
    return g;
  }

  if (prefabId === 'bed') {
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    const bedTop = new THREE.MeshLambertMaterial({ map: getPixelTexture('bedTop') });
    g.add(makeBox(1.1, 0.24, 1.7, oak, 0, 0.18, 0));
    g.add(makeBox(1.06, 0.32, 1.64, bedTop, 0, 0.44, 0));
    return g;
  }

  if (prefabId === 'lamp') {
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    g.add(makeBox(0.75, 0.65, 0.75, oak, 0, 0.325, 0));
    g.add(makeBox(0.24, 0.36, 0.24, '#7A5230', 0, 0.83, 0));
    const shadeMat = new THREE.MeshBasicMaterial({ color: '#FFE599' });
    g.add(makeBox(0.58, 0.44, 0.58, shadeMat, 0, 1.16, 0));
    return g;
  }

  if (prefabId === 'cake') {
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    const side = new THREE.MeshLambertMaterial({ map: getPixelTexture('cakeSide') });
    const top = new THREE.MeshLambertMaterial({ map: getPixelTexture('cakeTop') });
    g.add(makeBox(1.15, 0.16, 0.95, oak, 0, 0.58, 0));
    g.add(makeBox(0.16, 0.55, 0.16, oak, -0.44, 0.27, 0.34));
    g.add(makeBox(0.16, 0.55, 0.16, oak, 0.44, 0.27, 0.34));
    g.add(makeBox(0.16, 0.55, 0.16, oak, -0.44, 0.27, -0.34));
    g.add(makeBox(0.16, 0.55, 0.16, oak, 0.44, 0.27, -0.34));
    g.add(makeBox(0.74, 0.42, 0.74, [side, side, top, side, side, side], 0, 0.87, 0));
    g.add(makeBox(0.18, 0.18, 0.18, '#E63946', 0, 1.15, 0));
    return g;
  }

  if (prefabId === 'desk') {
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    g.add(makeBox(1.8, 0.18, 1.15, oak, 0, 0.9, 0));
    g.add(makeBox(0.18, 0.88, 0.18, oak, -0.75, 0.44, 0.42));
    g.add(makeBox(0.18, 0.88, 0.18, oak, 0.75, 0.44, 0.42));
    g.add(makeBox(0.18, 0.88, 0.18, oak, -0.75, 0.44, -0.42));
    g.add(makeBox(0.18, 0.88, 0.18, oak, 0.75, 0.44, -0.42));
    return g;
  }

  if (prefabId === 'chair') {
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    g.add(makeBox(0.95, 0.16, 0.95, oak, 0, 0.72, 0));
    g.add(makeBox(0.95, 0.85, 0.16, oak, 0, 1.2, -0.4));
    g.add(makeBox(0.16, 0.72, 0.16, oak, -0.36, 0.36, 0.36));
    g.add(makeBox(0.16, 0.72, 0.16, oak, 0.36, 0.36, 0.36));
    g.add(makeBox(0.16, 0.72, 0.16, oak, -0.36, 0.36, -0.36));
    g.add(makeBox(0.16, 0.72, 0.16, oak, 0.36, 0.36, -0.36));
    return g;
  }

  if (prefabId === 'chest') {
    const chestFront = new THREE.MeshLambertMaterial({ map: getPixelTexture('chestFront') });
    const oak = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });
    g.add(makeBox(1.0, 0.85, 0.85, [oak, oak, oak, oak, chestFront, oak], 0, 0.425, 0));
    return g;
  }

  if (prefabId === 'bag') {
    g.add(makeBox(0.85, 0.95, 0.55, '#E63946', 0, 0.5, 0));
    g.add(makeBox(0.68, 0.42, 0.2, '#FFD166', 0, 0.34, 0.32));
    g.add(makeBox(0.38, 0.14, 0.16, '#8C522B', 0, 1.04, 0));
    return g;
  }

  if (prefabId === 'bus') {
    g.add(makeBox(1.05, 0.95, 1.9, '#E63946', 0, 0.65, 0));
    g.add(makeBox(1.08, 0.32, 1.5, '#D8F3FF', 0, 0.8, 0.05));
    g.add(makeBox(0.24, 0.32, 0.32, '#2B2D42', -0.5, 0.18, 0.55));
    g.add(makeBox(0.24, 0.32, 0.32, '#2B2D42', 0.5, 0.18, 0.55));
    g.add(makeBox(0.24, 0.32, 0.32, '#2B2D42', -0.5, 0.18, -0.55));
    g.add(makeBox(0.24, 0.32, 0.32, '#2B2D42', 0.5, 0.18, -0.55));
    return g;
  }

  if (prefabId === 'pencil' || prefabId === 'pen' || prefabId === 'crayon') {
    const bodyCol = prefabId === 'pencil' ? '#FFD166' : prefabId === 'pen' ? '#4EA8DE' : '#FF758F';
    g.add(makeBox(0.32, 1.15, 0.32, bodyCol, 0, 0.72, 0));
    g.add(makeBox(0.24, 0.24, 0.24, '#F4C095', 0, 1.4, 0));
    g.add(makeBox(0.14, 0.14, 0.14, '#2B2D42', 0, 1.56, 0));
    g.rotation.z = -0.35;
    return g;
  }

  if (prefabId === 'basketball') {
    g.add(makeBox(0.85, 0.85, 0.85, '#F27D24', 0, 0.45, 0));
    g.add(makeBox(0.88, 0.1, 0.88, '#2B2D42', 0, 0.45, 0));
    return g;
  }

  if (prefabId === 'sun') {
    const sun = createVoxelSun();
    sun.position.y = 0.85;
    g.add(sun);
    return g;
  }

  if (prefabId === 'fish') {
    g.add(makeBox(0.42, 0.52, 0.9, '#4EA8DE', 0, 0.5, 0));
    g.add(makeBox(0.14, 0.48, 0.35, '#FFD166', 0, 0.5, -0.55));
    g.add(makeBox(0.1, 0.1, 0.1, '#1E2229', -0.2, 0.58, 0.26));
    g.add(makeBox(0.1, 0.1, 0.1, '#1E2229', 0.2, 0.58, 0.26));
    return g;
  }

  // Fallback colorful voxel toy cube
  const fallbackColor =
    prefabId === 'red_cube' ? '#E63946' : prefabId === 'six_cube' ? '#4EA8DE' : '#FFD166';
  g.add(makeBox(0.9, 0.9, 0.9, fallbackColor, 0, 0.45, 0));
  return g;
}

export interface LetterBlockOptions {
  text: string;
  role: BlockColorRole;
  width?: number;
  height?: number;
  depth?: number;
  topFaceText?: boolean;
}

/**
 * Builds a 3D voxel block with crisp letter face + invisible 1.4x touch hitbox.
 */
export function createLetterBlockMesh(opts: LetterBlockOptions): THREE.Group {
  const width = opts.width ?? 1.25;
  const height = opts.height ?? 1.15;
  const depth = opts.depth ?? 1.15;

  const group = new THREE.Group();
  const faceTex = getLetterFaceTexture(opts.text, opts.role, Math.max(1, width / 1.25));
  const sideTex = getBlockSideTexture(opts.role);

  const sideMat = new THREE.MeshLambertMaterial({ map: sideTex });
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });

  const mats = opts.topFaceText
    ? [sideMat, sideMat, faceMat, sideMat, faceMat, sideMat]
    : [sideMat, sideMat, sideMat, sideMat, faceMat, sideMat];

  const visual = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mats);
  visual.castShadow = true;
  visual.receiveShadow = true;
  group.add(visual);
  group.userData.visualMesh = visual;

  // 1.4x inflated invisible hitbox for forgiving child finger picking
  const hitGeo = new THREE.BoxGeometry(width * 1.4, height * 1.45, depth * 1.4);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(hitGeo, hitMat);
  hitbox.userData.parentBlockGroup = group;
  hitbox.userData.isHitbox = true;
  group.add(hitbox);

  return group;
}
