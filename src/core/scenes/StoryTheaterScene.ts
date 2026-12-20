import * as THREE from 'three';
import type { StoryPage } from '../../types/curriculum';
import { frameCameraForBounds } from '../three/cameraFraming';
import { getPixelTexture } from '../three/pixelTextures';
import type { VoxelEngine, VoxelSceneController } from '../three/VoxelEngine';
import {
  animateBrix,
  createBrixDino,
  createVoxelCloud,
  createVoxelProp,
  createVoxelSun,
  createVoxelTree,
  type BrixRig
} from '../voxel/prefabs';

export interface StoryTheaterCallbacks {
  onInteractivePropTap: (propName: string) => void;
}

function createStageFence(xStart: number, xEnd: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });
  const plankMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
  const postGeo = new THREE.BoxGeometry(0.22, 0.95, 0.22);
  const railGeo = new THREE.BoxGeometry(1.15, 0.15, 0.12);

  const step = 1.15;
  for (let x = xStart; x <= xEnd + 0.01; x += step) {
    const post = new THREE.Mesh(postGeo, barkMat);
    post.position.set(x, 0.475, z);
    post.castShadow = true;
    g.add(post);

    if (x + step <= xEnd + 0.01) {
      const topRail = new THREE.Mesh(railGeo, plankMat);
      topRail.position.set(x + step / 2, 0.72, z);
      const lowRail = new THREE.Mesh(railGeo, plankMat);
      lowRail.position.set(x + step / 2, 0.38, z);
      g.add(topRail, lowRail);
    }
  }
  return g;
}

function createOpenBox(): THREE.Group {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
  const barkMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 1.25), oakMat);
  floor.position.set(0, 0.07, 0);
  floor.receiveShadow = true;
  floor.castShadow = true;
  g.add(floor);

  const front = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.48, 0.12), oakMat);
  front.position.set(0, 0.3, 0.565);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.48, 0.12), oakMat);
  back.position.set(0, 0.3, -0.565);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 1.01), barkMat);
  left.position.set(-0.565, 0.3, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 1.01), barkMat);
  right.position.set(0.565, 0.3, 0);
  for (const wall of [front, back, left, right]) {
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
  }
  return g;
}

export class StoryTheaterScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private sceneryGroup = new THREE.Group();
  private interactivePropGroup = new THREE.Group();
  private clouds: THREE.Group[] = [];
  private skySun!: THREE.Group;

  private currentPage: StoryPage | null = null;
  private propBasePos = new THREE.Vector3(1.2, 0, 0.1);
  private propBaseScale = 1;
  private propBaseRotY = -0.25;
  private propReactionUntil = 0;
  private happyUntil = 0;
  private engineRef: VoxelEngine | null = null;
  private callbacks: StoryTheaterCallbacks;

  constructor(callbacks: StoryTheaterCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;
    this.clouds = [];

    // Cozy sunny voxel stage grass floor with dirt border
    const grassTopMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') });
    const grassSideMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') });
    const dirtMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('dirt') });

    const stageFloor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 1.2, 11),
      [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat]
    );
    stageFloor.position.set(0, -0.6, -1.2);
    stageFloor.receiveShadow = true;
    this.group.add(stageFloor);

    // Subtle oak theater stage trim at front edge
    const stageRim = new THREE.Mesh(
      new THREE.BoxGeometry(12.6, 0.2, 0.45),
      new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') })
    );
    stageRim.position.set(0, -0.05, 3.3);
    stageRim.receiveShadow = true;
    this.group.add(stageRim);

    // Cozy oak trees & flowers
    const leftTree = createVoxelTree();
    leftTree.position.set(-4.8, 0, -4.1);
    const rightTree = createVoxelTree();
    rightTree.position.set(5.2, 0, -4.4);
    this.group.add(leftTree, rightTree);

    const flowerSpecs: [number, number, string][] = [
      [-4.1, 1.6, '#FFD166'],
      [-2.1, -2.5, '#FF758F'],
      [3.8, -2.3, '#FFFDF7'],
      [4.3, 1.7, '#70D6FF']
    ];
    for (const [fx, fz, col] of flowerSpecs) {
      const stem = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.22, 0.1),
        new THREE.MeshLambertMaterial({ color: '#4EA858' })
      );
      stem.position.set(fx, 0.11, fz);
      const petal = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.2, 0.24),
        new THREE.MeshLambertMaterial({ color: col })
      );
      petal.position.set(fx, 0.28, fz);
      this.group.add(stem, petal);
    }

    // Sunny sky sun & drifting clouds
    this.skySun = createVoxelSun();
    this.skySun.position.set(2.4, 4.9, -6.2);
    this.skySun.visible = this.currentPage?.interactiveProp !== 'sun';
    this.group.add(this.skySun);

    const c1 = createVoxelCloud();
    c1.position.set(-3.8, 4.6, -6.4);
    const c2 = createVoxelCloud();
    c2.position.set(4.4, 4.2, -7.0);
    c2.scale.setScalar(0.86);
    this.clouds.push(c1, c2);
    this.group.add(c1, c2);

    // Brix Dino on left side of stage
    this.brixRig = createBrixDino(null);
    this.brixRig.root.position.set(-2.95, 0, 0.35);
    this.brixRig.root.rotation.y = 0.48;
    this.group.add(this.brixRig.root);

    this.group.add(this.sceneryGroup);
    this.group.add(this.interactivePropGroup);

    this.updateCamera(engine);
  }

  public loadPage(page: StoryPage): void {
    this.currentPage = page;
    this.propReactionUntil = 0;

    if (this.engineRef) {
      this.engineRef.disposeGroup(this.sceneryGroup);
      this.engineRef.disposeGroup(this.interactivePropGroup);
    }
    this.sceneryGroup.clear();
    this.interactivePropGroup.clear();

    if (this.skySun) {
      this.skySun.visible = page.interactiveProp !== 'sun';
    }

    // Contextual scenery + interactive prop placement by sceneTag / interactiveProp
    this.propBasePos.set(1.25, 0, 0.15);
    this.propBaseScale = 1.08;
    this.propBaseRotY = -0.28;

    const tag = page.sceneTag;
    if (tag === 'dog_on_desk' || tag === 'desk') {
      const desk = createVoxelProp('desk');
      desk.position.set(1.25, 0, 0.05);
      desk.scale.setScalar(1.08);
      this.sceneryGroup.add(desk);

      if (tag === 'dog_on_desk') {
        this.propBasePos.set(1.25, 1.06, 0.08);
        this.propBaseScale = 0.96;
        this.propBaseRotY = -0.35;
      } else {
        this.propBasePos.set(1.25, 1.04, 0.12);
        this.propBaseScale = 1.0;
        this.propBaseRotY = -0.2;
      }
    } else if (tag === 'chest') {
      const chest = createVoxelProp('chest');
      chest.position.set(2.55, 0, -0.35);
      chest.rotation.y = -0.35;
      this.sceneryGroup.add(chest);

      this.propBasePos.set(0.9, 0.05, 0.25);
      this.propBaseScale = 1.15;
    } else if (tag === 'cow_sheep') {
      const cow = createVoxelProp('cow');
      cow.position.set(2.75, 0, -0.55);
      cow.rotation.y = -0.45;
      this.sceneryGroup.add(cow);

      const fence = createStageFence(-1.2, 3.6, -2.2);
      this.sceneryGroup.add(fence);

      this.propBasePos.set(0.65, 0, 0.35);
      this.propBaseScale = 1.08;
      this.propBaseRotY = 0.25;
    } else if (tag === 'duck_in_box') {
      const box = createOpenBox();
      box.position.set(1.25, 0, 0.15);
      this.sceneryGroup.add(box);

      this.propBasePos.set(1.25, 0.14, 0.15);
      this.propBaseScale = 1.12;
      this.propBaseRotY = -0.25;
    } else if (tag === 'big_elephant') {
      const fence = createStageFence(-1.5, 3.8, -2.3);
      this.sceneryGroup.add(fence);

      this.propBasePos.set(1.35, 0, -0.05);
      this.propBaseScale = 1.24;
      this.propBaseRotY = -0.38;
    } else if (tag === 'crocodile') {
      const pondMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('water') });
      const pond = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 2.2), pondMat);
      pond.position.set(1.3, 0.03, 0.1);
      pond.receiveShadow = true;
      this.sceneryGroup.add(pond);

      const fence = createStageFence(-1.5, 3.8, -2.3);
      this.sceneryGroup.add(fence);

      this.propBasePos.set(1.3, 0.06, 0.12);
      this.propBaseScale = 1.08;
      this.propBaseRotY = -0.45;
    } else if (tag === 'farm' || tag === 'chicken') {
      const fence = createStageFence(-1.5, 3.8, -2.2);
      this.sceneryGroup.add(fence);

      if (page.interactiveProp === 'sun') {
        const cow = createVoxelProp('cow');
        cow.position.set(1.4, 0, 0.25);
        cow.rotation.y = -0.38;
        this.sceneryGroup.add(cow);

        const sheep = createVoxelProp('sheep');
        sheep.position.set(2.9, 0, -0.35);
        sheep.rotation.y = -0.5;
        this.sceneryGroup.add(sheep);

        this.propBasePos.set(1.2, 2.2, -1.6);
        this.propBaseScale = 1.05;
        this.propBaseRotY = -0.15;
      } else {
        this.propBasePos.set(1.2, 0, 0.2);
        this.propBaseScale = 1.3;
        this.propBaseRotY = -0.25;
      }
    } else if (tag === 'bus') {
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 0.06, 2.1),
        new THREE.MeshLambertMaterial({ color: '#7D8597' })
      );
      road.position.set(1.35, 0.03, 0.2);
      road.receiveShadow = true;
      this.sceneryGroup.add(road);

      this.propBasePos.set(1.35, 0.06, 0.2);
      this.propBaseScale = 1.15;
      this.propBaseRotY = -0.45;
    }

    // Build interactive 3D prop + generous invisible touch hitbox
    const propMesh = createVoxelProp(page.interactiveProp);
    this.interactivePropGroup.add(propMesh);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.1, 2.1),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(0, 0.85, 0);
    this.interactivePropGroup.add(hitbox);

    this.interactivePropGroup.position.copy(this.propBasePos);
    this.interactivePropGroup.scale.setScalar(this.propBaseScale);
    this.interactivePropGroup.rotation.set(0, this.propBaseRotY, 0);
  }

  public triggerPropReaction(): void {
    const now = performance.now() / 1000;
    this.propReactionUntil = now + 1.05;
    this.happyUntil = now + 1.5;

    if (this.engineRef) {
      this.engineRef.spawnSparkles(
        this.propBasePos.clone().add(new THREE.Vector3(0, 0.95, 0.25)),
        ['#FFD166', '#6BCB77', '#4EA8DE', '#FF758F'],
        18
      );
    }
  }

  private updateCamera(engine: VoxelEngine): void {
    frameCameraForBounds(
      engine.camera,
      engine.getAspect(),
      new THREE.Vector3(0.0, 0.85, 0.0),
      11.6,
      7.4,
      22,
      0,
      1.06
    );
  }

  public onResize(_aspect: number, engine: VoxelEngine): void {
    this.updateCamera(engine);
  }

  public onUpdate(dt: number, elapsed: number): void {
    const now = performance.now() / 1000;
    const brixMode = now < this.happyUntil ? 'happy' : 'idle';
    animateBrix(this.brixRig, elapsed, brixMode);

    if (this.skySun && this.skySun.visible) {
      this.skySun.rotation.y = Math.sin(elapsed * 0.6) * 0.2;
      this.skySun.position.y = 4.9 + Math.sin(elapsed * 1.3) * 0.1;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (i === 0 ? 0.18 : -0.14);
      if (this.clouds[i].position.x > 7.5) this.clouds[i].position.x = -7.5;
      if (this.clouds[i].position.x < -7.5) this.clouds[i].position.x = 7.5;
    }

    if (this.interactivePropGroup.children.length > 0) {
      if (now < this.propReactionUntil) {
        const rem = Math.max(0, (this.propReactionUntil - now) / 1.05);
        const bounce = Math.abs(Math.sin(elapsed * 11)) * 0.52 * Math.sin(rem * Math.PI);
        const scaleBoost = 1 + Math.sin(rem * Math.PI) * 0.16;
        this.interactivePropGroup.position.set(
          this.propBasePos.x,
          this.propBasePos.y + bounce,
          this.propBasePos.z
        );
        this.interactivePropGroup.scale.setScalar(this.propBaseScale * scaleBoost);
        this.interactivePropGroup.rotation.set(
          0,
          this.propBaseRotY + Math.sin(elapsed * 10) * 0.22,
          Math.sin(elapsed * 12) * 0.08
        );
      } else {
        const idleBob = Math.sin(elapsed * 2.1) * 0.06;
        this.interactivePropGroup.position.set(
          this.propBasePos.x,
          this.propBasePos.y + idleBob,
          this.propBasePos.z
        );
        this.interactivePropGroup.scale.setScalar(this.propBaseScale);
        this.interactivePropGroup.rotation.set(
          0,
          this.propBaseRotY + Math.sin(elapsed * 0.85) * 0.1,
          0
        );
      }
    }
  }

  public onPointerDown(raycaster: THREE.Raycaster): void {
    if (!this.currentPage || this.interactivePropGroup.children.length === 0) return;
    const hits = raycaster.intersectObject(this.interactivePropGroup, true);
    if (hits.length > 0) {
      this.triggerPropReaction();
      this.callbacks.onInteractivePropTap(this.currentPage.interactiveProp);
    }
  }

  public onExit(): void {
    this.engineRef = null;
  }
}
