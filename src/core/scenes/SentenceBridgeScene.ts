import * as THREE from 'three';
import type { BridgeDioramaType, SentenceBridgeItem } from '../../types/curriculum';
import { VoxelDragController, type DraggableItem, type SnapSlot } from '../interaction/DragController';
import { frameCameraForBounds } from '../three/cameraFraming';
import { getPixelTexture } from '../three/pixelTextures';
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

export interface SentenceBridgeCallbacks {
  onChunkPick: (text: string, audio?: string) => void;
  onSlotFilled: (chunkText: string, allFilled: boolean) => void;
  onGentleMiss: () => void;
  onBrixCrossed: () => void;
}

interface CandidatePayload {
  text: string;
  audio?: string;
}

interface SlotVisual {
  slotId: string;
  group: THREE.Group;
  innerMesh: THREE.Mesh;
  outline: THREE.LineSegments;
  width: number;
}

const LEFT_BANK_BRIX_POS = new THREE.Vector3(-4.45, 0, -0.05);
const RIGHT_BANK_CHEST_ARRIVE = new THREE.Vector3(4.15, 0, 0.2);

function getChunkWidth(text: string): number {
  return Math.max(1.2, Math.min(1.92, 0.86 + text.length * 0.125));
}

function disposeLinesInGroup(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const line = obj as THREE.LineSegments;
    if ((line as THREE.Line).isLine) {
      line.geometry?.dispose();
      const mats = Array.isArray(line.material) ? line.material : [line.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

function createOpenCrate(): THREE.Group {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
  const darkMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakBark') });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.15), oakMat);
  floor.position.set(0, 0.07, 0);
  floor.receiveShadow = true;
  floor.castShadow = true;
  g.add(floor);

  const wallFront = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.44, 0.12), oakMat);
  wallFront.position.set(0, 0.28, 0.515);
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.44, 0.12), oakMat);
  wallBack.position.set(0, 0.28, -0.515);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.91), darkMat);
  wallLeft.position.set(-0.515, 0.28, 0);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.91), darkMat);
  wallRight.position.set(0.515, 0.28, 0);
  for (const w of [wallFront, wallBack, wallLeft, wallRight]) {
    w.castShadow = true;
    w.receiveShadow = true;
    g.add(w);
  }
  return g;
}

export class SentenceBridgeScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private workGroup = new THREE.Group();
  private dioramaGroup = new THREE.Group();
  private waterTex!: THREE.CanvasTexture;
  private clouds: THREE.Group[] = [];
  private sunGroup!: THREE.Group;

  private dragController!: VoxelDragController;
  private draggables: DraggableItem[] = [];
  private slots: SnapSlot[] = [];
  private slotVisuals: SlotVisual[] = [];
  private bridgeWaypoints: THREE.Vector3[] = [];
  private chestPos = new THREE.Vector3(5.35, 0, 0.35);

  private hintSlotIndex: number | null = null;
  private activeDragId: string | null = null;
  private wobbleMap = new Map<string, number>();
  private happyUntil = 0;

  private crossingActive = false;
  private crossingProgress = 0;
  private crossingDuration = 2.35;
  private crossingPoints: THREE.Vector3[] = [];
  private lastHopSparkleIdx = -1;

  private engineRef: VoxelEngine | null = null;
  private callbacks: SentenceBridgeCallbacks;

  constructor(callbacks: SentenceBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;
    this.clouds = [];

    // Pixelated blue voxel water river down the center
    this.waterTex = getPixelTexture('water').clone();
    this.waterTex.repeat.set(10, 14);
    this.waterTex.wrapS = THREE.RepeatWrapping;
    this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.needsUpdate = true;

    const riverGeo = new THREE.PlaneGeometry(18, 26);
    riverGeo.rotateX(-Math.PI / 2);
    const riverMat = new THREE.MeshLambertMaterial({ map: this.waterTex });
    const river = new THREE.Mesh(riverGeo, riverMat);
    river.position.set(0, -0.48, -1);
    river.receiveShadow = true;
    this.group.add(river);

    const grassTopMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') });
    const grassSideMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassSide') });
    const dirtMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('dirt') });
    const bankMats = [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat];

    // Left grass-and-dirt bank
    const leftBank = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 11.5), bankMats);
    leftBank.position.set(-6.05, -0.65, -0.8);
    leftBank.receiveShadow = true;
    this.group.add(leftBank);

    const leftPath = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 1.65),
      new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') })
    );
    leftPath.position.set(-4.55, 0.01, -0.75);
    leftPath.receiveShadow = true;
    this.group.add(leftPath);

    // Right grass-and-dirt bank
    const rightBank = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.3, 11.5), bankMats);
    rightBank.position.set(6.55, -0.65, -0.8);
    rightBank.receiveShadow = true;
    this.group.add(rightBank);

    const rightPath = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 1.65),
      new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') })
    );
    rightPath.position.set(4.45, 0.01, -0.75);
    rightPath.receiveShadow = true;
    this.group.add(rightPath);

    // Back hill & oak trees
    const leftTree = createVoxelTree();
    leftTree.position.set(-6.1, 0, -3.7);
    const rightTree = createVoxelTree();
    rightTree.position.set(6.6, 0, -3.8);
    this.group.add(leftTree, rightTree);

    // Foreground wooden dock tray behind candidate sight-word blocks
    const oakMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    const trayDock = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.34, 1.85), oakMat);
    trayDock.position.set(0, -0.42, 2.45);
    trayDock.receiveShadow = true;
    trayDock.castShadow = true;
    this.group.add(trayDock);

    // Sky sun & clouds
    this.sunGroup = createVoxelSun();
    this.sunGroup.position.set(2.2, 5.2, -7.2);
    this.group.add(this.sunGroup);

    const c1 = createVoxelCloud();
    c1.position.set(-4.4, 4.9, -7.0);
    const c2 = createVoxelCloud();
    c2.position.set(4.5, 4.5, -7.8);
    c2.scale.setScalar(0.85);
    this.clouds.push(c1, c2);
    this.group.add(c1, c2);

    // Brix Dino standing ready on left bank
    this.brixRig = createBrixDino(null);
    this.brixRig.root.position.copy(LEFT_BANK_BRIX_POS);
    this.brixRig.root.rotation.y = Math.PI * 0.42;
    this.group.add(this.brixRig.root);

    this.group.add(this.dioramaGroup);
    this.group.add(this.workGroup);

    this.dragController = new VoxelDragController(
      this.group,
      new THREE.Vector3(0, 1, 0),
      0,
      {
        onPick: (item) => {
          this.activeDragId = item.id;
          const cand = item.payload as CandidatePayload;
          this.callbacks.onChunkPick(cand.text, cand.audio);
        },
        onSnapAttempt: (item, slot) => {
          this.activeDragId = null;
          return this.trySnapCandidateToSlot(item, slot);
        },
        onTapWithoutDrag: (item) => {
          this.activeDragId = null;
          const cand = item.payload as CandidatePayload;
          const matchingSlot = this.slots.find(
            (s) => s.occupiedById === null && s.expectedKey === cand.text
          );
          if (matchingSlot) {
            this.trySnapCandidateToSlot(item, matchingSlot);
          } else {
            this.wobbleMap.set(item.id, performance.now() / 1000 + 0.45);
            this.callbacks.onGentleMiss();
          }
        },
        onMiss: (item) => {
          this.activeDragId = null;
          this.wobbleMap.set(item.id, performance.now() / 1000 + 0.45);
          this.callbacks.onGentleMiss();
        }
      },
      1.42
    );

    this.updateCamera(engine);
  }

  public loadSentence(item: SentenceBridgeItem): void {
    this.hintSlotIndex = null;
    this.activeDragId = null;
    this.happyUntil = 0;
    this.crossingActive = false;
    this.crossingProgress = 0;
    this.lastHopSparkleIdx = -1;
    this.wobbleMap.clear();

    if (this.brixRig) {
      this.brixRig.root.position.copy(LEFT_BANK_BRIX_POS);
      this.brixRig.root.rotation.y = Math.PI * 0.42;
    }

    disposeLinesInGroup(this.workGroup);
    disposeLinesInGroup(this.dioramaGroup);
    if (this.engineRef) {
      this.engineRef.disposeGroup(this.workGroup);
      this.engineRef.disposeGroup(this.dioramaGroup);
    }
    this.workGroup.clear();
    this.dioramaGroup.clear();

    this.slots = [];
    this.slotVisuals = [];
    this.draggables = [];
    this.bridgeWaypoints = [];

    // 1) Build right-bank 3D scene diorama matching item.sceneDiorama
    this.buildRightBankDiorama(item.sceneDiorama);

    // 2) Build center river bridge chunks (4 slabs or dynamic count)
    const rawWidths = item.chunks.map((c) => getChunkWidth(c.text));
    const gap = 0.08;
    const rawSum = rawWidths.reduce((acc, w) => acc + w, 0);
    const maxAllowedSpan = 6.15 - Math.max(0, item.chunks.length - 1) * gap;
    const widthScale = rawSum > maxAllowedSpan ? maxAllowedSpan / rawSum : 1;
    const widths = rawWidths.map((w) => w * widthScale);

    const totalBridgeWidth =
      widths.reduce((acc, w) => acc + w, 0) + Math.max(0, item.chunks.length - 1) * gap;

    let cursorX = -totalBridgeWidth / 2;
    const bridgeY = -0.34;
    const bridgeZ = -0.75;

    item.chunks.forEach((chunk, idx) => {
      const w = widths[idx];
      const cx = cursorX + w / 2;
      cursorX += w + gap;

      this.bridgeWaypoints.push(new THREE.Vector3(cx, 0, bridgeZ));

      if (!chunk.blankSlot) {
        const role = chunk.isSightWord ? 'sight' : 'wood';
        const slab = createLetterBlockMesh({
          text: chunk.text,
          role,
          width: w,
          height: 0.68,
          depth: 1.45,
          topFaceText: false
        });
        slab.position.set(cx, bridgeY, bridgeZ);
        this.workGroup.add(slab);
      } else {
        // Glowing dashed golden slot marker
        const slotGroup = new THREE.Group();
        slotGroup.position.set(cx, bridgeY, bridgeZ);

        const innerMat = new THREE.MeshBasicMaterial({
          color: '#FFD166',
          transparent: true,
          opacity: 0.2
        });
        const innerMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.64, 1.42), innerMat);
        slotGroup.add(innerMesh);

        const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.68, 1.45));
        const dashMat = new THREE.LineDashedMaterial({
          color: '#FFE066',
          dashSize: 0.22,
          gapSize: 0.14
        });
        const outline = new THREE.LineSegments(edgesGeo, dashMat);
        outline.computeLineDistances();
        slotGroup.add(outline);

        this.workGroup.add(slotGroup);

        const slotId = `bridge_slot_${idx}`;
        this.slots.push({
          slotId,
          position: new THREE.Vector3(cx, bridgeY, bridgeZ),
          expectedKey: chunk.text,
          occupiedById: null,
          mesh: slotGroup
        });
        this.slotVisuals.push({
          slotId,
          group: slotGroup,
          innerMesh,
          outline,
          width: w
        });
      }
    });

    // 3) Build front tray candidate gold sight-word blocks
    const blankChunks: CandidatePayload[] = item.chunks
      .filter((c) => c.blankSlot)
      .map((c) => ({ text: c.text, audio: c.audio }));

    const combined = [...blankChunks, ...item.distractorChunks].map((c, idx) => ({
      cand: c,
      sortKey: `${c.text}_${(idx * 29 + item.sentenceId.length * 11) % 17}`
    }));
    combined.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    const candCount = combined.length;
    const candSpacing = Math.min(1.75, 7.6 / Math.max(1, candCount));
    const candStartX = -((candCount - 1) * candSpacing) / 2;

    combined.forEach(({ cand }, idx) => {
      const w = Math.max(1.24, Math.min(1.62, getChunkWidth(cand.text)));
      const block = createLetterBlockMesh({
        text: cand.text,
        role: 'sight',
        width: w,
        height: 0.68,
        depth: 1.32,
        topFaceText: true
      });
      const homePos = new THREE.Vector3(candStartX + idx * candSpacing, 0.08, 2.45);
      block.position.copy(homePos);
      this.workGroup.add(block);

      const hitbox = block.children.find((c) => c.userData.isHitbox) ?? block;
      this.draggables.push({
        id: `cand_${idx}_${cand.text}`,
        group: block,
        homePosition: homePos,
        hitbox,
        matchedSlotId: null,
        payload: cand
      });
    });

    this.dragController.setItems(this.draggables, this.slots);
  }

  private buildRightBankDiorama(diorama: BridgeDioramaType): void {
    const chest = createVoxelProp('chest');
    chest.rotation.y = -0.35;
    this.chestPos.set(5.65, 0, 0.55);
    chest.position.copy(this.chestPos);
    this.dioramaGroup.add(chest);

    if (diorama === 'dog_on_desk') {
      const desk = createVoxelProp('desk');
      desk.position.set(4.35, 0, -0.55);
      this.dioramaGroup.add(desk);

      const puppy = createVoxelProp('puppy');
      puppy.scale.setScalar(0.88);
      puppy.position.set(4.35, 1.0, -0.52);
      puppy.rotation.y = -0.45;
      this.dioramaGroup.add(puppy);
      return;
    }

    if (diorama === 'bag_under_chair') {
      const chair = createVoxelProp('chair');
      chair.scale.setScalar(1.45);
      chair.position.set(4.35, 0, -0.55);
      chair.rotation.y = -0.25;
      this.dioramaGroup.add(chair);

      const bag = createVoxelProp('bag');
      bag.scale.setScalar(0.65);
      bag.position.set(4.35, 0, -0.48);
      bag.rotation.y = -0.2;
      this.dioramaGroup.add(bag);
      return;
    }

    if (diorama === 'crayon_in_case') {
      const desk = createVoxelProp('desk');
      desk.position.set(4.35, 0, -0.55);
      this.dioramaGroup.add(desk);

      const caseBox = createOpenCrate();
      caseBox.scale.set(0.68, 0.55, 0.55);
      caseBox.position.set(4.35, 0.99, -0.55);
      this.dioramaGroup.add(caseBox);

      const crayon = createVoxelProp('crayon');
      crayon.scale.setScalar(0.72);
      crayon.position.set(4.42, 1.02, -0.55);
      this.dioramaGroup.add(crayon);
      return;
    }

    if (diorama === 'sheep_on_farm') {
      const sheep = createVoxelProp('sheep');
      sheep.scale.setScalar(0.95);
      sheep.position.set(4.2, 0, -0.35);
      sheep.rotation.y = -0.52;
      this.dioramaGroup.add(sheep);

      const cow = createVoxelProp('cow');
      cow.scale.setScalar(0.88);
      cow.position.set(5.45, 0, -1.25);
      cow.rotation.y = -0.65;
      this.dioramaGroup.add(cow);
      return;
    }

    if (diorama === 'duck_in_box') {
      const box = createOpenCrate();
      box.position.set(4.3, 0, -0.35);
      this.dioramaGroup.add(box);

      const duck = createVoxelProp('duck');
      duck.scale.setScalar(0.95);
      duck.position.set(4.3, 0.14, -0.35);
      duck.rotation.y = -0.35;
      this.dioramaGroup.add(duck);

      const lamp = createVoxelProp('lamp');
      lamp.scale.setScalar(0.85);
      lamp.position.set(5.55, 0, -1.05);
      this.dioramaGroup.add(lamp);
      return;
    }

    if (diorama === 'big_elephant') {
      const elephant = createVoxelProp('elephant');
      elephant.scale.setScalar(1.18);
      elephant.position.set(4.55, 0, -0.65);
      elephant.rotation.y = -0.45;
      this.dioramaGroup.add(elephant);
      return;
    }

    // 'three_monkeys' or 'like_ice_cream'
    const cake = createVoxelProp('cake');
    cake.position.set(4.35, 0, -0.45);
    this.dioramaGroup.add(cake);
  }

  private trySnapCandidateToSlot(item: DraggableItem, slot: SnapSlot): boolean {
    const cand = item.payload as CandidatePayload;
    if (cand.text === slot.expectedKey) {
      item.matchedSlotId = slot.slotId;
      slot.occupiedById = item.id;
      item.group.position.copy(slot.position);
      item.group.rotation.z = 0;

      const vis = this.slotVisuals.find((v) => v.slotId === slot.slotId);
      if (vis) {
        vis.group.visible = false;
        const itemWidth = Math.max(1.24, Math.min(1.62, getChunkWidth(cand.text)));
        item.group.scale.set(vis.width / itemWidth, 1, 1.45 / 1.32);
      }

      this.hintSlotIndex = null;

      if (this.engineRef) {
        this.engineRef.spawnSparkles(
          slot.position.clone().add(new THREE.Vector3(0, 0.55, 0)),
          ['#FFD166', '#FFF3B0', '#FFFFFF'],
          14
        );
      }

      const allFilled = this.slots.every((s) => s.occupiedById !== null);
      if (allFilled) {
        this.happyUntil = performance.now() / 1000 + 1.5;
      }
      this.callbacks.onSlotFilled(cand.text, allFilled);
      return true;
    }

    this.wobbleMap.set(item.id, performance.now() / 1000 + 0.45);
    this.callbacks.onGentleMiss();
    return false;
  }

  public triggerHint(): void {
    const emptyIdx = this.slots.findIndex((s) => s.occupiedById === null);
    if (emptyIdx === -1) return;
    this.hintSlotIndex = emptyIdx;
  }

  public startBrixCrossing(): void {
    this.crossingPoints = [
      LEFT_BANK_BRIX_POS.clone(),
      ...this.bridgeWaypoints.map((p) => p.clone()),
      RIGHT_BANK_CHEST_ARRIVE.clone()
    ];
    this.crossingProgress = 0;
    this.lastHopSparkleIdx = -1;
    this.crossingActive = true;
    this.happyUntil = performance.now() / 1000 + this.crossingDuration + 2.0;
  }

  private updateCamera(engine: VoxelEngine): void {
    frameCameraForBounds(
      engine.camera,
      engine.getAspect(),
      new THREE.Vector3(0.25, 0.62, 0.45),
      13.8,
      7.8,
      36,
      0,
      1.06
    );
  }

  public onResize(_aspect: number, engine: VoxelEngine): void {
    this.updateCamera(engine);
  }

  public onUpdate(dt: number, elapsed: number): void {
    const now = performance.now() / 1000;

    // Gentle river flow
    if (this.waterTex) {
      this.waterTex.offset.y = (elapsed * 0.08) % 1;
    }

    if (this.sunGroup) {
      this.sunGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.18;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (i === 0 ? 0.16 : -0.14);
      if (this.clouds[i].position.x > 8) this.clouds[i].position.x = -8;
      if (this.clouds[i].position.x < -8) this.clouds[i].position.x = 8;
    }

    // Brix crossing animation along the bridge blocks toward right bank chest
    if (this.crossingActive && this.crossingPoints.length >= 2) {
      this.crossingProgress += dt / this.crossingDuration;
      const segCount = this.crossingPoints.length - 1;
      const scaled = Math.min(1, this.crossingProgress) * segCount;
      const segIdx = Math.min(segCount - 1, Math.floor(scaled));
      const u = scaled - segIdx;

      const fromPt = this.crossingPoints[segIdx];
      const toPt = this.crossingPoints[segIdx + 1];

      const pos = new THREE.Vector3().lerpVectors(fromPt, toPt, u);
      pos.y += Math.sin(u * Math.PI) * 0.62;
      this.brixRig.root.position.copy(pos);

      const dx = toPt.x - fromPt.x;
      const dz = toPt.z - fromPt.z;
      if (dx * dx + dz * dz > 0.0001) {
        this.brixRig.root.rotation.y = Math.atan2(dx, dz);
      }

      if (segIdx > this.lastHopSparkleIdx && segIdx > 0) {
        this.lastHopSparkleIdx = segIdx;
        if (this.engineRef) {
          this.engineRef.spawnSparkles(
            fromPt.clone().add(new THREE.Vector3(0, 0.25, 0)),
            ['#FFD166', '#6BCB77', '#FFFFFF'],
            10
          );
        }
      }

      if (this.crossingProgress >= 1) {
        this.crossingActive = false;
        this.brixRig.root.position.copy(RIGHT_BANK_CHEST_ARRIVE);
        this.brixRig.root.rotation.y = -0.35;
        this.happyUntil = now + 2.5;
        if (this.engineRef) {
          this.engineRef.spawnSparkles(
            this.chestPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
            ['#FFD166', '#6BCB77', '#4EA8DE', '#FF758F'],
            24
          );
        }
        this.callbacks.onBrixCrossed();
      }
    }

    const brixMode = now < this.happyUntil ? 'happy' : 'idle';
    animateBrix(this.brixRig, elapsed, brixMode);

    // Pulse empty dashed golden slot markers (stronger if hinted)
    this.slotVisuals.forEach((vis) => {
      if (!vis.group.visible) return;
      const slotIdx = this.slots.findIndex((s) => s.slotId === vis.slotId);
      const isHinted = this.hintSlotIndex !== null && slotIdx === this.hintSlotIndex;
      const speed = isHinted ? 8.5 : 3.2;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * speed);
      (vis.innerMesh.material as THREE.MeshBasicMaterial).opacity = isHinted
        ? 0.22 + pulse * 0.28
        : 0.12 + pulse * 0.12;
      vis.group.scale.setScalar(isHinted ? 1 + pulse * 0.08 : 1);
    });

    // Pulse matching tray block on hint & gentle wobble on miss
    const hintedSlot = this.hintSlotIndex !== null ? this.slots[this.hintSlotIndex] : null;
    for (const d of this.draggables) {
      if (d.matchedSlotId !== null || d.id === this.activeDragId) continue;
      const cand = d.payload as CandidatePayload;

      const wobbleUntil = this.wobbleMap.get(d.id);
      if (wobbleUntil && now < wobbleUntil) {
        d.group.rotation.z = Math.sin(elapsed * 28) * 0.14;
      } else {
        d.group.rotation.z = 0;
        if (wobbleUntil) this.wobbleMap.delete(d.id);
      }

      if (hintedSlot && hintedSlot.occupiedById === null && cand.text === hintedSlot.expectedKey) {
        const s = 1 + Math.sin(elapsed * 8) * 0.1;
        d.group.scale.setScalar(s);
      } else if (d.group.scale.x !== 1) {
        d.group.scale.setScalar(1);
      }
    }
  }

  public onPointerDown(raycaster: THREE.Raycaster): void {
    this.dragController.handlePointerDown(raycaster);
  }

  public onPointerMove(raycaster: THREE.Raycaster): void {
    this.dragController.handlePointerMove(raycaster);
  }

  public onPointerUp(): void {
    this.activeDragId = null;
    this.dragController.handlePointerUp();
  }

  public onExit(): void {
    this.crossingActive = false;
    this.engineRef = null;
  }
}
