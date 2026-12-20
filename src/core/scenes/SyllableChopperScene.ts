import * as THREE from 'three';
import type { SyllableBlockDef, SyllableWordItem } from '../../types/curriculum';
import { frameCameraForBounds } from '../three/cameraFraming';
import { getPixelTexture, ROLE_PALETTES } from '../three/pixelTextures';
import type { VoxelEngine, VoxelSceneController } from '../three/VoxelEngine';
import {
  animateBrix,
  createBrixDino,
  createLetterBlockMesh,
  createVoxelCloud,
  createVoxelProp,
  createVoxelSun,
  createVoxelTree,
  type BrixRig
} from '../voxel/prefabs';

export interface SyllableChopperCallbacks {
  onChopSlash: (chopCount: number, totalChops: number) => void;
  onAllChopped: () => void;
  onSyllableTap: (index: number, text: string, audio: string) => void;
}

interface SyllableEntry {
  index: number;
  syllable: SyllableBlockDef;
  width: number;
  group: THREE.Group;
  hitbox: THREE.Object3D;
  gemGroup: THREE.Group;
  targetX: number;
  currentX: number;
  baseY: number;
  recoilRotZ: number;
  pulseUntil: number;
  gemScale: number;
}

interface ChopLineEntry {
  index: number;
  group: THREE.Group;
  hitbox: THREE.Object3D;
  coreMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  worldX: number;
  chopped: boolean;
}

const CENTER_X = -0.45;
const BLOCK_Y = 0.4;
const BLOCK_Z = 0.25;
const TIGHT_GAP = 0.05;
const PARTIAL_GAP = 0.46;
const SEPARATED_GAP = 0.68;

function getSyllableBlockWidth(text: string): number {
  if (text.length <= 1) return 1.15;
  if (text.length === 2) return 1.35;
  if (text.length === 3) return 1.55;
  if (text.length === 4) return 1.8;
  return 2.05;
}

function createVoxelFenceRun(xStart: number, xEnd: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });
  const plankMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
  const postGeo = new THREE.BoxGeometry(0.24, 1.05, 0.24);
  const railGeo = new THREE.BoxGeometry(1.15, 0.16, 0.14);

  const step = 1.15;
  for (let x = xStart; x <= xEnd + 0.01; x += step) {
    const post = new THREE.Mesh(postGeo, barkMat);
    post.position.set(x, 0.52, z);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);

    if (x + step <= xEnd + 0.01) {
      const upperRail = new THREE.Mesh(railGeo, plankMat);
      upperRail.position.set(x + step / 2, 0.78, z);
      upperRail.castShadow = true;
      g.add(upperRail);

      const lowerRail = new THREE.Mesh(railGeo, plankMat);
      lowerRail.position.set(x + step / 2, 0.42, z);
      lowerRail.castShadow = true;
      g.add(lowerRail);
    }
  }
  return g;
}

function createBeatGem(role: SyllableBlockDef['colorRole']): THREE.Group {
  const gemGroup = new THREE.Group();
  const pal = ROLE_PALETTES[role];

  const outerMat = new THREE.MeshLambertMaterial({
    color: pal.bg,
    emissive: pal.borderDark,
    emissiveIntensity: 0.45
  });
  const outer = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), outerMat);
  outer.rotation.y = Math.PI / 4;
  outer.castShadow = true;
  gemGroup.add(outer);

  const coreMat = new THREE.MeshBasicMaterial({
    color: pal.borderLight,
    transparent: true,
    opacity: 0.85
  });
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), coreMat);
  core.rotation.set(Math.PI / 4, Math.PI / 4, 0);
  gemGroup.add(core);

  return gemGroup;
}

export class SyllableChopperScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private workGroup = new THREE.Group();
  private propGroup = new THREE.Group();
  private floatingProp: THREE.Group | null = null;
  private clouds: THREE.Group[] = [];
  private sunGroup!: THREE.Group;

  private syllableEntries: SyllableEntry[] = [];
  private chopLines: ChopLineEntry[] = [];
  private currentWord: SyllableWordItem | null = null;
  private allChopped = false;
  private happyUntil = 0;
  private celebrateUntil = 0;

  private isSwiping = false;
  private lastSwipePoint: THREE.Vector3 | null = null;
  private chopPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -BLOCK_Z);

  private engineRef: VoxelEngine | null = null;
  private callbacks: SyllableChopperCallbacks;

  constructor(callbacks: SyllableChopperCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;
    this.clouds = [];

    // Sunny Minecraft-style Zoo / Island grass & dirt floor
    const grassTopMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') });
    const grassSideMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') });
    const dirtMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('dirt') });

    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(24, 1.2, 16),
      [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat]
    );
    ground.position.set(0.6, -1.35, -1.8);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Raised grassy back terrace + Brix corner grass step
    const backTerrace = new THREE.Mesh(
      new THREE.BoxGeometry(20, 1.0, 4.5),
      [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat]
    );
    backTerrace.position.set(0.6, -0.65, -6.4);
    backTerrace.receiveShadow = true;
    this.group.add(backTerrace);

    const brixStep = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.5, 2.4),
      [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat]
    );
    brixStep.position.set(-4.35, -0.5, 0.75);
    brixStep.receiveShadow = true;
    brixStep.castShadow = true;
    this.group.add(brixStep);

    // Oak voxel fences along the sunny zoo meadow
    const leftFence = createVoxelFenceRun(-6.6, -2.0, -3.5);
    leftFence.position.y = -0.75;
    const rightFence = createVoxelFenceRun(1.2, 6.9, -3.5);
    rightFence.position.y = -0.75;
    this.group.add(leftFence, rightFence);

    // Voxel trees & flowers
    const t1 = createVoxelTree();
    t1.position.set(-5.8, -0.15, -5.8);
    const t2 = createVoxelTree();
    t2.position.set(5.6, -0.15, -6.0);
    this.group.add(t1, t2);

    const flowerColors = ['#FFD166', '#FF758F', '#FFFDF7', '#70D6FF'];
    const flowerCoords: [number, number][] = [
      [-5.6, -1.6],
      [-2.9, -2.5],
      [2.6, -2.4],
      [4.5, -1.4]
    ];
    flowerCoords.forEach(([fx, fz], idx) => {
      const stem = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.25, 0.12),
        new THREE.MeshLambertMaterial({ color: '#4EA858' })
      );
      stem.position.set(fx, -0.62, fz);
      const blossom = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.22, 0.26),
        new THREE.MeshLambertMaterial({ color: flowerColors[idx % flowerColors.length] })
      );
      blossom.position.set(fx, -0.44, fz);
      this.group.add(stem, blossom);
    });

    // Voxel sun & drifting clouds
    this.sunGroup = createVoxelSun();
    this.sunGroup.position.set(-2.5, 5.4, -7.2);
    this.group.add(this.sunGroup);

    const c1 = createVoxelCloud();
    c1.position.set(-4.8, 5.0, -7.5);
    const c2 = createVoxelCloud();
    c2.position.set(3.2, 4.7, -8.2);
    c2.scale.setScalar(0.88);
    this.clouds.push(c1, c2);
    this.group.add(c1, c2);

    // Brix Dino cheering on bottom-left
    this.brixRig = createBrixDino(null);
    this.brixRig.root.position.set(-4.35, -0.25, 0.75);
    this.brixRig.root.rotation.y = 0.56;
    this.group.add(this.brixRig.root);

    this.group.add(this.propGroup);
    this.group.add(this.workGroup);

    this.updateCamera(engine);
  }

  public loadWord(word: SyllableWordItem): void {
    this.currentWord = word;
    this.allChopped = false;
    this.isSwiping = false;
    this.lastSwipePoint = null;
    this.happyUntil = 0;
    this.celebrateUntil = 0;

    if (this.engineRef) {
      this.engineRef.disposeGroup(this.workGroup);
      this.engineRef.disposeGroup(this.propGroup);
    }
    this.workGroup.clear();
    this.propGroup.clear();

    this.syllableEntries = [];
    this.chopLines = [];
    this.floatingProp = null;

    // Floating 3D target creature/object above center-left
    const prop = createVoxelProp(word.voxelPrefab);
    const largePrefabs = new Set(['elephant', 'crocodile', 'bus']);
    prop.scale.setScalar(largePrefabs.has(word.voxelPrefab) ? 0.92 : 1.02);
    prop.position.set(CENTER_X, 2.15, -1.35);
    this.floatingProp = prop;
    this.propGroup.add(prop);

    // Build syllable blocks joined tight together initially
    const widths = word.syllables.map((s) => getSyllableBlockWidth(s.text));
    const initialXs = this.computeBlockPositions(
      widths,
      word.syllables.slice(0, -1).map(() => false)
    );

    word.syllables.forEach((syl, idx) => {
      const w = widths[idx];
      const block = createLetterBlockMesh({
        text: syl.text,
        role: syl.colorRole,
        width: w,
        height: 1.18,
        depth: 1.12,
        topFaceText: false
      });
      const x = initialXs[idx];
      block.position.set(x, BLOCK_Y, BLOCK_Z);
      this.workGroup.add(block);

      const hitbox = block.children.find((c) => c.userData.isHitbox) ?? block;

      const gemGroup = createBeatGem(syl.colorRole);
      gemGroup.position.set(x, BLOCK_Y - 0.88, BLOCK_Z + 0.12);
      gemGroup.visible = false;
      gemGroup.scale.setScalar(0.01);
      this.workGroup.add(gemGroup);

      this.syllableEntries.push({
        index: idx,
        syllable: syl,
        width: w,
        group: block,
        hitbox,
        gemGroup,
        targetX: x,
        currentX: x,
        baseY: BLOCK_Y,
        recoilRotZ: 0,
        pulseUntil: 0,
        gemScale: 0.01
      });
    });

    // Build bright glowing golden/white vertical chop-line hitboxes between each pair
    for (let i = 0; i < word.syllables.length - 1; i++) {
      const leftEntry = this.syllableEntries[i];
      const rightEntry = this.syllableEntries[i + 1];
      const seamX = (leftEntry.targetX + leftEntry.width / 2 + (rightEntry.targetX - rightEntry.width / 2)) / 2;

      const lineGroup = new THREE.Group();
      lineGroup.position.set(seamX, BLOCK_Y, BLOCK_Z);

      const coreMat = new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.95
      });
      const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.82, 1.24), coreMat);
      lineGroup.add(coreMesh);

      const glowMat = new THREE.MeshBasicMaterial({
        color: '#FFD166',
        transparent: true,
        opacity: 0.55
      });
      const glowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.96, 1.32), glowMat);
      lineGroup.add(glowMesh);

      // Top & bottom pixel sparkle diamond tips on the chop blade line
      const tipGeo = new THREE.OctahedronGeometry(0.16, 0);
      const tipMat = new THREE.MeshBasicMaterial({ color: '#FFE885' });
      const topTip = new THREE.Mesh(tipGeo, tipMat);
      topTip.position.y = 1.06;
      const botTip = new THREE.Mesh(tipGeo, tipMat);
      botTip.position.y = -1.06;
      lineGroup.add(topTip, botTip);

      // Generous invisible hitbox for tapping or swiping
      const hitGeo = new THREE.BoxGeometry(0.92, 2.4, 2.2);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitbox = new THREE.Mesh(hitGeo, hitMat);
      lineGroup.add(hitbox);

      this.workGroup.add(lineGroup);
      this.chopLines.push({
        index: i,
        group: lineGroup,
        hitbox,
        coreMesh,
        glowMesh,
        worldX: seamX,
        chopped: false
      });
    }

    if (word.syllables.length <= 1) {
      this.allChopped = true;
      for (const entry of this.syllableEntries) {
        entry.gemGroup.visible = true;
        entry.gemScale = 1;
        entry.gemGroup.scale.setScalar(1);
      }
    }
  }

  private computeBlockPositions(widths: number[], choppedSeamFlags: boolean[]): number[] {
    const n = widths.length;
    if (n === 0) return [];
    const allDone = choppedSeamFlags.length > 0 && choppedSeamFlags.every(Boolean);

    let totalSpan = widths.reduce((sum, w) => sum + w, 0);
    for (let i = 0; i < n - 1; i++) {
      const gap = choppedSeamFlags[i] ? (allDone ? SEPARATED_GAP : PARTIAL_GAP) : TIGHT_GAP;
      totalSpan += gap;
    }

    const xs: number[] = [];
    let cursor = CENTER_X - totalSpan / 2;
    for (let i = 0; i < n; i++) {
      xs.push(cursor + widths[i] / 2);
      cursor += widths[i];
      if (i < n - 1) {
        const gap = choppedSeamFlags[i] ? (allDone ? SEPARATED_GAP : PARTIAL_GAP) : TIGHT_GAP;
        cursor += gap;
      }
    }
    return xs;
  }

  private performChop(lineIndex: number): void {
    const line = this.chopLines[lineIndex];
    if (!line || line.chopped) return;

    line.chopped = true;
    line.group.visible = false;

    const chopCount = this.chopLines.filter((c) => c.chopped).length;
    const totalChops = this.chopLines.length;
    const nowDone = chopCount === totalChops;

    // Recoil tilt on adjacent blocks
    if (this.syllableEntries[lineIndex]) {
      this.syllableEntries[lineIndex].recoilRotZ = 0.16;
    }
    if (this.syllableEntries[lineIndex + 1]) {
      this.syllableEntries[lineIndex + 1].recoilRotZ = -0.16;
    }

    // Recompute separated target X positions
    const widths = this.syllableEntries.map((e) => e.width);
    const flags = this.chopLines.map((c) => c.chopped);
    const newXs = this.computeBlockPositions(widths, flags);

    this.syllableEntries.forEach((entry, idx) => {
      entry.targetX = newXs[idx];
    });

    // Update remaining unchopped chop-line coordinates so seams stay aligned
    this.chopLines.forEach((c) => {
      if (!c.chopped) {
        const leftE = this.syllableEntries[c.index];
        const rightE = this.syllableEntries[c.index + 1];
        const seamX = (leftE.targetX + leftE.width / 2 + (rightE.targetX - rightE.width / 2)) / 2;
        c.worldX = seamX;
      }
    });

    if (this.engineRef) {
      this.engineRef.spawnSparkles(
        new THREE.Vector3(line.worldX, BLOCK_Y + 0.15, BLOCK_Z + 0.35),
        ['#FFD166', '#FFFFFF', '#6BCB77', '#4D96FF'],
        18
      );
    }

    this.happyUntil = performance.now() / 1000 + 1.2;
    this.callbacks.onChopSlash(chopCount, totalChops);

    if (nowDone) {
      this.allChopped = true;
      for (const entry of this.syllableEntries) {
        entry.gemGroup.visible = true;
        entry.gemScale = 0.05;
      }
      if (this.engineRef && this.floatingProp) {
        this.engineRef.spawnSparkles(
          this.floatingProp.position.clone().add(new THREE.Vector3(0, 0.7, 0)),
          ['#FFD166', '#6BCB77', '#4D96FF', '#FF758F'],
          20
        );
      }
      this.callbacks.onAllChopped();
    }
  }

  public triggerChopNext(): void {
    const nextLine = this.chopLines.find((c) => !c.chopped);
    if (!nextLine) return;
    this.performChop(nextLine.index);
  }

  public pulseSyllable(index: number): void {
    const entry = this.syllableEntries[index];
    if (!entry) return;
    entry.pulseUntil = performance.now() / 1000 + 0.45;
    if (this.engineRef) {
      const pal = ROLE_PALETTES[entry.syllable.colorRole];
      this.engineRef.spawnSparkles(
        new THREE.Vector3(entry.currentX, BLOCK_Y + 0.65, BLOCK_Z + 0.3),
        [pal.bg, '#FFFFFF', '#FFD166'],
        8
      );
    }
  }

  public triggerCelebrate(): void {
    const now = performance.now() / 1000;
    this.happyUntil = now + 2.5;
    this.celebrateUntil = now + 2.4;

    this.syllableEntries.forEach((entry, idx) => {
      entry.pulseUntil = now + 0.55 + idx * 0.12;
    });

    if (this.engineRef) {
      const centerPos = this.floatingProp
        ? this.floatingProp.position.clone().add(new THREE.Vector3(0, 0.7, 0))
        : new THREE.Vector3(CENTER_X, 2.6, -1.0);
      this.engineRef.spawnSparkles(centerPos, undefined, 26);
      this.engineRef.spawnSparkles(new THREE.Vector3(CENTER_X, BLOCK_Y + 0.6, BLOCK_Z + 0.4), undefined, 18);
    }
  }

  private updateCamera(engine: VoxelEngine): void {
    // Shift target.x right (+1.35) so syllable blocks & Brix stay cleanly left of the VoiceChargeCard panel
    frameCameraForBounds(
      engine.camera,
      engine.getAspect(),
      new THREE.Vector3(1.35, 0.95, 0.15),
      13.8,
      7.8,
      24,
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

    if (this.sunGroup) {
      this.sunGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.18;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (i === 0 ? 0.18 : -0.14);
      if (this.clouds[i].position.x > 8) this.clouds[i].position.x = -8;
      if (this.clouds[i].position.x < -8) this.clouds[i].position.x = 8;
    }

    if (this.floatingProp) {
      const celebrating = now < this.celebrateUntil;
      const jump = celebrating ? Math.abs(Math.sin(elapsed * 7.5)) * 0.42 : 0;
      this.floatingProp.position.y = 2.15 + Math.sin(elapsed * 2.1) * 0.12 + jump;
      this.floatingProp.rotation.y = Math.sin(elapsed * 0.9) * 0.32;
    }

    // Pulse unchopped chop lines
    for (const line of this.chopLines) {
      if (line.chopped) continue;
      line.group.position.x += (line.worldX - line.group.position.x) * Math.min(1, dt * 14);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7 + line.index * 1.1);
      (line.glowMesh.material as THREE.MeshBasicMaterial).opacity = 0.38 + pulse * 0.42;
      line.glowMesh.scale.x = 0.85 + pulse * 0.35;
      line.coreMesh.scale.y = 0.95 + pulse * 0.08;
    }

    // Smoothly separate blocks & animate beat gems / syllable pulses
    const wordReady = this.currentWord !== null;
    if (!wordReady) return;

    for (const entry of this.syllableEntries) {
      entry.currentX += (entry.targetX - entry.currentX) * Math.min(1, dt * 12);
      entry.recoilRotZ += (0 - entry.recoilRotZ) * Math.min(1, dt * 10);

      let liftY = 0;
      let scale = 1;
      if (now < entry.pulseUntil) {
        const rem = Math.max(0, (entry.pulseUntil - now) / 0.45);
        const wave = Math.sin(Math.min(1, rem) * Math.PI);
        liftY = wave * 0.28;
        scale = 1 + wave * 0.16;
      } else if (this.allChopped) {
        liftY = Math.sin(elapsed * 2.6 + entry.index * 0.8) * 0.04;
      }

      entry.group.position.set(entry.currentX, entry.baseY + liftY, BLOCK_Z);
      entry.group.rotation.z = entry.recoilRotZ;
      entry.group.scale.setScalar(scale);

      if (entry.gemGroup.visible) {
        entry.gemScale += (1 - entry.gemScale) * Math.min(1, dt * 10);
        const gemScale = entry.gemScale * (now < entry.pulseUntil ? 1.32 : 1.0);
        entry.gemGroup.position.set(
          entry.currentX,
          BLOCK_Y - 0.88 + Math.sin(elapsed * 3.2 + entry.index) * 0.05,
          BLOCK_Z + 0.15
        );
        entry.gemGroup.rotation.y = elapsed * 1.8 + entry.index * 0.6;
        entry.gemGroup.scale.setScalar(gemScale);
      }
    }
  }

  public onPointerDown(raycaster: THREE.Raycaster): void {
    this.isSwiping = true;
    const hitPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(this.chopPlane, hitPt)) {
      this.lastSwipePoint = hitPt;
    } else {
      this.lastSwipePoint = null;
    }

    if (!this.allChopped) {
      const activeHitboxes = this.chopLines.filter((c) => !c.chopped).map((c) => c.hitbox);
      const hits = raycaster.intersectObjects(activeHitboxes, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = this.chopLines.find((c) => c.hitbox === hitObj);
        if (found) {
          this.performChop(found.index);
        }
      }
      return;
    }

    const blockHits = raycaster.intersectObjects(
      this.syllableEntries.map((e) => e.hitbox),
      false
    );
    if (blockHits.length > 0) {
      const hitObj = blockHits[0].object;
      const found = this.syllableEntries.find((e) => e.hitbox === hitObj);
      if (found) {
        this.pulseSyllable(found.index);
        this.callbacks.onSyllableTap(found.index, found.syllable.text, found.syllable.audio);
      }
    }
  }

  public onPointerMove(raycaster: THREE.Raycaster): void {
    if (!this.isSwiping || this.allChopped) return;

    const activeHitboxes = this.chopLines.filter((c) => !c.chopped).map((c) => c.hitbox);
    const hits = raycaster.intersectObjects(activeHitboxes, false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const found = this.chopLines.find((c) => c.hitbox === hitObj);
      if (found) {
        this.performChop(found.index);
      }
    }

    // Also catch fast horizontal/diagonal swipes across chop-line seams
    const currPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(this.chopPlane, currPt)) {
      if (this.lastSwipePoint) {
        const minX = Math.min(this.lastSwipePoint.x, currPt.x) - 0.1;
        const maxX = Math.max(this.lastSwipePoint.x, currPt.x) + 0.1;
        const minY = Math.min(this.lastSwipePoint.y, currPt.y);
        const maxY = Math.max(this.lastSwipePoint.y, currPt.y);
        const verticalOverlap = maxY >= BLOCK_Y - 1.35 && minY <= BLOCK_Y + 1.35;

        if (verticalOverlap) {
          for (const line of this.chopLines) {
            if (!line.chopped && line.worldX >= minX && line.worldX <= maxX) {
              this.performChop(line.index);
            }
          }
        }
      }
      this.lastSwipePoint = currPt;
    }
  }

  public onPointerUp(): void {
    this.isSwiping = false;
    this.lastSwipePoint = null;
  }

  public onExit(): void {
    this.engineRef = null;
  }
}
