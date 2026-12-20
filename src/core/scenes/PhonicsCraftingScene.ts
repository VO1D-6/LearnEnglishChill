import * as THREE from 'three';
import type { PhonemeBlockDef, PhonicsWordItem } from '../../types/curriculum';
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
  createVoxelTree,
  type BrixRig
} from '../voxel/prefabs';

export interface PhonicsCraftingCallbacks {
  onPhonemePick: (phoneme: PhonemeBlockDef) => void;
  onSlotFilled: (slotIndex: number, phoneme: PhonemeBlockDef, allFilled: boolean) => void;
  onGentleMiss: () => void;
  onBlendComplete: () => void;
}

export class PhonicsCraftingScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private workGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private previewProp: THREE.Group | null = null;
  private dragController!: VoxelDragController;
  private draggables: DraggableItem[] = [];
  private slots: SnapSlot[] = [];
  private hintSlotIndex: number | null = null;
  private happyUntil = 0;
  private wordCompleted = false;
  private engineRef: VoxelEngine | null = null;
  private callbacks: PhonicsCraftingCallbacks;

  constructor(callbacks: PhonicsCraftingCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;

    // Sunny voxel farm/meadow hills behind the workbench
    const grassMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') });
    const ground = new THREE.Mesh(new THREE.BoxGeometry(28, 1, 18), grassMat);
    ground.position.set(0, -1.8, -5);
    ground.receiveShadow = true;
    this.group.add(ground);

    const t1 = createVoxelTree();
    t1.position.set(-6.5, -1.3, -6.5);
    const t2 = createVoxelTree();
    t2.position.set(6.5, -1.3, -7);
    this.group.add(t1, t2);

    const c1 = createVoxelCloud();
    c1.position.set(-3.8, 5.2, -8);
    const c2 = createVoxelCloud();
    c2.position.set(4.5, 4.9, -9);
    this.group.add(c1, c2);

    // Honey-oak pixel workbench in foreground
    const oakMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.55, 6.4), oakMat);
    tableTop.position.set(0.4, -0.35, 0.55);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.group.add(tableTop);

    // Brix Dino cheering from left of workbench
    this.brixRig = createBrixDino(null);
    this.brixRig.root.position.set(-4.35, -0.08, -0.4);
    this.brixRig.root.rotation.y = 0.52;
    this.group.add(this.brixRig.root);

    this.group.add(this.previewGroup);
    this.group.add(this.workGroup);

    this.dragController = new VoxelDragController(
      this.group,
      new THREE.Vector3(0, 1, 0),
      -0.65,
      {
        onPick: (item) => {
          const p = item.payload as PhonemeBlockDef;
          this.callbacks.onPhonemePick(p);
        },
        onSnapAttempt: (item, slot) => this.trySnapItemToSlot(item, slot),
        onTapWithoutDrag: (item) => {
          const p = item.payload as PhonemeBlockDef;
          const nextSlot = this.slots.find((s) => s.occupiedById === null && s.expectedKey === p.grapheme);
          if (nextSlot) {
            this.trySnapItemToSlot(item, nextSlot);
          } else {
            // If child taps a distractor, check against first empty slot to give gentle bounce
            const firstEmpty = this.slots.find((s) => s.occupiedById === null);
            if (firstEmpty) {
              this.trySnapItemToSlot(item, firstEmpty);
            }
          }
        },
        onMiss: () => {
          this.callbacks.onGentleMiss();
        }
      },
      1.15
    );

    this.updateCamera(engine);
  }

  public loadWord(word: PhonicsWordItem): void {
    this.wordCompleted = false;
    this.hintSlotIndex = null;

    if (this.engineRef) {
      this.engineRef.disposeGroup(this.workGroup);
      this.engineRef.disposeGroup(this.previewGroup);
    }
    this.workGroup.clear();
    this.previewGroup.clear();

    // Floating target voxel creature preview above workbench
    const prop = createVoxelProp(word.voxelPrefab);
    prop.position.set(0.4, 2.25, -2.35);
    prop.scale.setScalar(1.05);
    this.previewProp = prop;
    this.previewGroup.add(prop);

    // Recessed stone slots along top row of workbench
    this.slots = [];
    const slotCount = word.phonemes.length;
    const slotSpacing = 1.85;
    const startX = 0.4 - ((slotCount - 1) * slotSpacing) / 2;
    const slotMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('stoneSlot') });

    word.phonemes.forEach((ph, idx) => {
      const x = startX + idx * slotSpacing;
      const z = -1.05;
      const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 1.32), slotMat);
      baseMesh.position.set(x, 0.04, z);
      baseMesh.receiveShadow = true;
      this.workGroup.add(baseMesh);

      this.slots.push({
        slotId: `slot_${idx}`,
        position: new THREE.Vector3(x, 0.58, z),
        expectedKey: ph.grapheme,
        occupiedById: null,
        mesh: baseMesh
      });
    });

    // Candidate blocks arranged cleanly on front tray row of workbench
    this.draggables = [];
    const allCandidates = [...word.phonemes, ...word.distractors].map((p, idx) => ({
      phoneme: p,
      sortKey: `${p.grapheme}_${(idx * 37 + word.text.length * 13) % 19}`
    }));
    allCandidates.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    const candCount = allCandidates.length;
    const candSpacing = Math.min(1.62, 9.2 / Math.max(1, candCount));
    const candStartX = 0.4 - ((candCount - 1) * candSpacing) / 2;

    allCandidates.forEach(({ phoneme }, idx) => {
      const width = phoneme.grapheme.length >= 2 ? 1.24 : 1.08;
      const block = createLetterBlockMesh({
        text: phoneme.grapheme,
        role: phoneme.colorRole,
        width,
        height: 0.96,
        depth: 0.96,
        topFaceText: true
      });
      const homePos = new THREE.Vector3(candStartX + idx * candSpacing, 0.44, 2.05);
      block.position.copy(homePos);
      this.workGroup.add(block);

      const hitbox = block.children.find((c) => c.userData.isHitbox) ?? block;
      this.draggables.push({
        id: `${phoneme.id}_${idx}`,
        group: block,
        homePosition: homePos,
        hitbox,
        matchedSlotId: null,
        payload: phoneme
      });
    });

    this.dragController.setItems(this.draggables, this.slots);
  }

  private trySnapItemToSlot(item: DraggableItem, slot: SnapSlot): boolean {
    const phoneme = item.payload as PhonemeBlockDef;
    if (phoneme.grapheme === slot.expectedKey) {
      item.matchedSlotId = slot.slotId;
      slot.occupiedById = item.id;
      item.group.position.copy(slot.position);
      this.hintSlotIndex = null;

      if (this.engineRef) {
        this.engineRef.spawnSparkles(slot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), ['#FFD166', '#FFFFFF'], 10);
      }

      const slotIndex = this.slots.indexOf(slot);
      const allFilled = this.slots.every((s) => s.occupiedById !== null);
      if (allFilled) {
        this.wordCompleted = true;
        this.happyUntil = performance.now() / 1000 + 2.2;
        if (this.engineRef && this.previewProp) {
          this.engineRef.spawnSparkles(this.previewProp.position.clone().add(new THREE.Vector3(0, 0.8, 0)), undefined, 22);
        }
      }
      this.callbacks.onSlotFilled(slotIndex, phoneme, allFilled);
      return true;
    }

    this.callbacks.onGentleMiss();
    return false;
  }

  public triggerHint(): void {
    const emptyIdx = this.slots.findIndex((s) => s.occupiedById === null);
    if (emptyIdx === -1) return;
    this.hintSlotIndex = emptyIdx;
  }

  public triggerSlideSweep(): void {
    if (!this.wordCompleted) return;
    this.happyUntil = performance.now() / 1000 + 2.0;
    if (this.engineRef && this.previewProp) {
      this.engineRef.spawnSparkles(this.previewProp.position.clone().add(new THREE.Vector3(0, 0.6, 0)), undefined, 20);
    }
    this.callbacks.onBlendComplete();
  }

  private updateCamera(engine: VoxelEngine): void {
    frameCameraForBounds(engine.camera, engine.getAspect(), new THREE.Vector3(0.2, 0.72, 0.25), 13.0, 7.6, 36, 0, 1.06);
  }

  public onResize(_aspect: number, engine: VoxelEngine): void {
    this.updateCamera(engine);
  }

  public onUpdate(_dt: number, elapsed: number): void {
    const mode = performance.now() / 1000 < this.happyUntil ? 'happy' : 'idle';
    animateBrix(this.brixRig, elapsed, mode);

    if (this.previewProp) {
      this.previewProp.rotation.y = Math.sin(elapsed * 0.9) * 0.35;
      this.previewProp.position.y = 2.25 + Math.sin(elapsed * 2.2) * 0.14 + (this.wordCompleted ? Math.abs(Math.sin(elapsed * 6)) * 0.25 : 0);
    }

    // Gentle hint glow pulse on matching block & target slot
    if (this.hintSlotIndex !== null) {
      const targetSlot = this.slots[this.hintSlotIndex];
      const pulse = 1 + Math.sin(elapsed * 8) * 0.1;
      for (const d of this.draggables) {
        if (d.matchedSlotId === null && (d.payload as PhonemeBlockDef).grapheme === targetSlot?.expectedKey) {
          d.group.scale.setScalar(pulse);
        }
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
    this.dragController.handlePointerUp();
  }

  public onExit(): void {
    this.engineRef = null;
  }
}
