import * as THREE from 'three';
import type { BaseplateBlockRecord } from '../../storage/db';
import { frameCameraForBounds } from '../three/cameraFraming';
import { getPixelTexture } from '../three/pixelTextures';
import type { VoxelEngine, VoxelSceneController } from '../three/VoxelEngine';
import {
  animateBrix,
  createBrixDino,
  createGrassIslandBase,
  createVoxelCloud,
  createVoxelHat,
  createVoxelProp,
  createVoxelSun,
  createVoxelTree,
  type BrixRig
} from '../voxel/prefabs';

export interface HomeSceneCallbacks {
  onBrixTap: () => void;
  onWeatherTap: (type: 'sun' | 'cloud') => void;
  onPropTap: (propId: string, label: string) => void;
}

export class HomeScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private propGroup = new THREE.Group();
  private interactiveMeshes: { mesh: THREE.Object3D; action: () => void }[] = [];
  private clouds: THREE.Group[] = [];
  private sunGroup!: THREE.Group;
  private waterMesh!: THREE.Mesh;

  private buddyAnimMode: 'idle' | 'happy' | 'eat' | 'sleep' = 'idle';
  private buddyAnimUntil = 0;
  private currentHatId: string | null = null;
  private cameraYawDeg = -10;
  private draggingOrbit = false;
  private lastNdcX = 0;
  private callbacks: HomeSceneCallbacks;
  private engineRef: VoxelEngine | null = null;

  constructor(callbacks: HomeSceneCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;
    this.interactiveMeshes = [];
    this.clouds = [];

    // Calm pixelated blue water ocean floor
    const waterTex = getPixelTexture('water').clone();
    waterTex.repeat.set(28, 28);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.needsUpdate = true;

    const waterGeo = new THREE.PlaneGeometry(70, 70);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshLambertMaterial({ map: waterTex });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = -1.35;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Floating grass-and-dirt island (7x7 blocks)
    const island = createGrassIslandBase(3);
    this.group.add(island);

    // Cozy oak tree on back-left corner
    const tree = createVoxelTree();
    tree.position.set(-2.2, 0, -2.2);
    this.group.add(tree);

    // Happy pixel sun & drifting pixel clouds
    this.sunGroup = createVoxelSun();
    this.sunGroup.position.set(0.8, 3.95, -5.5);
    this.group.add(this.sunGroup);
    this.interactiveMeshes.push({
      mesh: this.sunGroup,
      action: () => this.callbacks.onWeatherTap('sun')
    });

    const c1 = createVoxelCloud();
    c1.position.set(-4.5, 4.8, -5.5);
    const c2 = createVoxelCloud();
    c2.position.set(4.5, 4.4, -6.5);
    c2.scale.setScalar(0.85);
    this.clouds.push(c1, c2);
    this.group.add(c1, c2);
    this.interactiveMeshes.push({
      mesh: c1,
      action: () => this.callbacks.onWeatherTap('cloud')
    });
    this.interactiveMeshes.push({
      mesh: c2,
      action: () => this.callbacks.onWeatherTap('cloud')
    });

    // Brix Dino in center
    this.brixRig = createBrixDino(this.currentHatId);
    this.brixRig.root.position.set(-0.2, 0, 0.2);
    this.brixRig.root.rotation.y = 0.25;
    this.group.add(this.brixRig.root);
    this.interactiveMeshes.push({
      mesh: this.brixRig.root,
      action: () => {
        this.playBuddyReaction('happy', 1.6);
        this.callbacks.onBrixTap();
      }
    });

    this.group.add(this.propGroup);
    this.updateCamera(engine);
  }

  public syncState(
    hatId: string | null,
    blocks: BaseplateBlockRecord[],
    bedtimeActive: boolean
  ): void {
    if (this.engineRef) {
      this.engineRef.setNightMode(bedtimeActive);
    }
    if (bedtimeActive) {
      this.buddyAnimMode = 'sleep';
      this.buddyAnimUntil = Number.POSITIVE_INFINITY;
    } else if (this.buddyAnimMode === 'sleep') {
      this.buddyAnimMode = 'idle';
      this.buddyAnimUntil = 0;
    }

    if (this.brixRig && this.currentHatId !== hatId) {
      this.currentHatId = hatId;
      while (this.brixRig.hatSocket.children.length > 0) {
        this.brixRig.hatSocket.remove(this.brixRig.hatSocket.children[0]);
      }
      const hat = createVoxelHat(hatId);
      if (hat) this.brixRig.hatSocket.add(hat);
    }

    if (this.brixRig) {
      // Rebuild placed props on baseplate
      this.interactiveMeshes = this.interactiveMeshes.filter(
        (m) => m.mesh === this.brixRig.root || m.mesh === this.sunGroup || this.clouds.includes(m.mesh as THREE.Group)
      );
      if (this.engineRef) {
        this.engineRef.disposeGroup(this.propGroup);
      }
      this.propGroup.clear();

      for (const blk of blocks) {
        if (!blk.placed) continue;
        const propMesh = createVoxelProp(blk.propId);
        propMesh.position.set(blk.gridX * 0.95, 0, blk.gridZ * 0.95);
        propMesh.rotation.y = blk.rotationY;
        propMesh.scale.setScalar(0.82);
        this.propGroup.add(propMesh);
        this.interactiveMeshes.push({
          mesh: propMesh,
          action: () => {
            if (this.engineRef) {
              this.engineRef.spawnSparkles(
                new THREE.Vector3(propMesh.position.x, 1.0, propMesh.position.z),
                ['#FFD166', '#6BCB77', '#FFFFFF'],
                10
              );
            }
            this.callbacks.onPropTap(blk.propId, blk.label);
          }
        });
      }
    }
  }

  public playBuddyReaction(mode: 'happy' | 'eat' | 'sleep', durationSec = 2.0): void {
    this.buddyAnimMode = mode;
    this.buddyAnimUntil = mode === 'sleep' ? Number.POSITIVE_INFINITY : performance.now() / 1000 + durationSec;
    if (this.engineRef && (mode === 'happy' || mode === 'eat')) {
      const colors = mode === 'eat' ? ['#FF9F68', '#FFFDF7', '#E63946'] : ['#FFD166', '#6BCB77', '#4EA8DE'];
      this.engineRef.spawnSparkles(new THREE.Vector3(-0.2, 1.4, 0.4), colors, 14);
    }
  }

  private updateCamera(engine: VoxelEngine): void {
    // Shift target slightly right so island sits harmoniously left-of-center beside Today's Adventure card
    const target = new THREE.Vector3(1.15, 1.15, 0);
    frameCameraForBounds(engine.camera, engine.getAspect(), target, 12.2, 7.6, 24, this.cameraYawDeg, 1.06);
  }

  public onResize(_aspect: number, engine: VoxelEngine): void {
    this.updateCamera(engine);
  }

  public onUpdate(dt: number, elapsed: number): void {
    const nowSec = performance.now() / 1000;
    if (this.buddyAnimMode !== 'idle' && this.buddyAnimMode !== 'sleep' && nowSec > this.buddyAnimUntil) {
      this.buddyAnimMode = 'idle';
    }
    animateBrix(this.brixRig, elapsed, this.buddyAnimMode);

    if (this.sunGroup) {
      this.sunGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.2;
      this.sunGroup.position.y = 3.95 + Math.sin(elapsed * 1.4) * 0.1;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (i === 0 ? 0.22 : -0.16);
      if (this.clouds[i].position.x > 8) this.clouds[i].position.x = -8;
      if (this.clouds[i].position.x < -8) this.clouds[i].position.x = 8;
    }
  }

  public onPointerDown(raycaster: THREE.Raycaster, ndc: THREE.Vector2): void {
    for (const entry of this.interactiveMeshes) {
      const hits = raycaster.intersectObject(entry.mesh, true);
      if (hits.length > 0) {
        entry.action();
        return;
      }
    }
    this.draggingOrbit = true;
    this.lastNdcX = ndc.x;
  }

  public onPointerMove(_raycaster: THREE.Raycaster, ndc: THREE.Vector2, _pid: number, engine: VoxelEngine): void {
    if (!this.draggingOrbit) return;
    const dx = ndc.x - this.lastNdcX;
    this.lastNdcX = ndc.x;
    this.cameraYawDeg = Math.max(-28, Math.min(22, this.cameraYawDeg - dx * 45));
    this.updateCamera(engine);
  }

  public onPointerUp(): void {
    this.draggingOrbit = false;
  }

  public onExit(): void {
    this.engineRef?.setNightMode(false);
    this.engineRef = null;
  }
}
