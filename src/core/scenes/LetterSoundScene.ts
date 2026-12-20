import * as THREE from 'three';
import type { LetterSoundChallenge } from '../../types/curriculum';
import { frameCameraForBounds } from '../three/cameraFraming';
import { getPixelTexture } from '../three/pixelTextures';
import type { VoxelEngine, VoxelSceneController } from '../three/VoxelEngine';
import {
  animateBrix,
  createBrixDino,
  createLetterBlockMesh,
  createVoxelCloud,
  createVoxelTree,
  type BrixRig
} from '../voxel/prefabs';

export interface LetterSoundCallbacks {
  onPickOption: (letter: string, isCorrect: boolean, audioSound: string) => void;
}

export class LetterSoundScene implements VoxelSceneController {
  public readonly group = new THREE.Group();
  private brixRig!: BrixRig;
  private optionGroup = new THREE.Group();
  private optionEntries: {
    letter: string;
    audioSound: string;
    isCorrect: boolean;
    mesh: THREE.Group;
    hitbox: THREE.Object3D;
    baseY: number;
  }[] = [];
  private hintPulseLetter: string | null = null;
  private happyUntil = 0;
  private engineRef: VoxelEngine | null = null;
  private callbacks: LetterSoundCallbacks;

  constructor(callbacks: LetterSoundCallbacks) {
    this.callbacks = callbacks;
  }

  public onEnter(engine: VoxelEngine): void {
    this.engineRef = engine;

    // Sunny voxel grass field + oak display bench
    const grassGeo = new THREE.BoxGeometry(22, 1, 14);
    const grassMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('grassTop') });
    const ground = new THREE.Mesh(grassGeo, grassMat);
    ground.position.set(0, -1.3, -1);
    ground.receiveShadow = true;
    this.group.add(ground);

    const oakMat = new THREE.MeshLambertMaterial({ map: getPixelTexture('oakPlank') });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.9, 3.2), oakMat);
    bench.position.set(0.6, -0.35, 0.2);
    bench.receiveShadow = true;
    bench.castShadow = true;
    this.group.add(bench);

    const t1 = createVoxelTree();
    t1.position.set(-5.8, -0.8, -4.5);
    const t2 = createVoxelTree();
    t2.position.set(6.2, -0.8, -4.8);
    this.group.add(t1, t2);

    const c1 = createVoxelCloud();
    c1.position.set(-3, 4.8, -6);
    const c2 = createVoxelCloud();
    c2.position.set(4.5, 4.4, -7);
    this.group.add(c1, c2);

    this.brixRig = createBrixDino(null);
    this.brixRig.root.position.set(-4.3, -0.8, 0.6);
    this.brixRig.root.rotation.y = 0.45;
    this.group.add(this.brixRig.root);

    this.group.add(this.optionGroup);
    this.updateCamera(engine);
  }

  public loadChallenge(challenge: LetterSoundChallenge): void {
    if (this.engineRef) {
      this.engineRef.disposeGroup(this.optionGroup);
    }
    this.optionGroup.clear();
    this.optionEntries = [];
    this.hintPulseLetter = null;

    const mixed = [
      {
        letter: challenge.letter,
        audioSound: challenge.audioSound,
        isCorrect: true,
        role: challenge.colorRole
      },
      ...challenge.distractors.map((d) => ({
        letter: d.letter,
        audioSound: d.audioSound,
        isCorrect: false,
        role: challenge.colorRole
      }))
    ];

    // Deterministic shuffle per challenge id
    mixed.sort((a, b) => (a.letter + challenge.id).localeCompare(b.letter + challenge.id));

    const startX = -1.6;
    const spacing = 2.5;
    mixed.forEach((opt, idx) => {
      const block = createLetterBlockMesh({
        text: opt.letter,
        role: opt.role,
        width: 1.55,
        height: 1.55,
        depth: 1.45,
        topFaceText: true
      });
      const x = startX + idx * spacing;
      const y = 0.92;
      block.position.set(x, y, 0.25);
      this.optionGroup.add(block);
      const hitbox = block.children.find((c) => c.userData.isHitbox) ?? block;
      this.optionEntries.push({
        letter: opt.letter,
        audioSound: opt.audioSound,
        isCorrect: opt.isCorrect,
        mesh: block,
        hitbox,
        baseY: y
      });
    });
  }

  public triggerHint(letter: string): void {
    this.hintPulseLetter = letter;
  }

  public triggerCelebrate(letter: string): void {
    this.happyUntil = performance.now() / 1000 + 1.5;
    const entry = this.optionEntries.find((e) => e.letter === letter);
    if (entry && this.engineRef) {
      this.engineRef.spawnSparkles(
        entry.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)),
        ['#FFD166', '#6BCB77', '#4EA8DE'],
        16
      );
    }
  }

  private updateCamera(engine: VoxelEngine): void {
    frameCameraForBounds(engine.camera, engine.getAspect(), new THREE.Vector3(0.3, 1.0, 0.2), 13.5, 7.6, 22, 0, 1.06);
  }

  public onResize(_aspect: number, engine: VoxelEngine): void {
    this.updateCamera(engine);
  }

  public onUpdate(_dt: number, elapsed: number): void {
    const mode = performance.now() / 1000 < this.happyUntil ? 'happy' : 'idle';
    animateBrix(this.brixRig, elapsed, mode);

    for (const opt of this.optionEntries) {
      if (this.hintPulseLetter === opt.letter) {
        const s = 1 + Math.sin(elapsed * 8) * 0.08;
        opt.mesh.scale.setScalar(s);
        opt.mesh.position.y = opt.baseY + Math.abs(Math.sin(elapsed * 6)) * 0.28;
      } else {
        opt.mesh.scale.setScalar(1);
        opt.mesh.position.y = opt.baseY + Math.sin(elapsed * 2.2 + opt.mesh.position.x) * 0.05;
      }
    }
  }

  public onPointerDown(raycaster: THREE.Raycaster): void {
    const hits = raycaster.intersectObjects(
      this.optionEntries.map((e) => e.hitbox),
      false
    );
    if (hits.length === 0) return;
    const hit = hits[0].object;
    const found = this.optionEntries.find((e) => e.hitbox === hit);
    if (!found) return;
    this.callbacks.onPickOption(found.letter, found.isCorrect, found.audioSound);
  }

  public onExit(): void {
    this.engineRef = null;
  }
}
