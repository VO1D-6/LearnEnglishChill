import * as THREE from 'three';

export type EngineQualityTier = 'HIGH' | 'MEDIUM' | 'LOW';

interface ParticleItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface VoxelSceneController {
  readonly group: THREE.Group;
  onEnter(engine: VoxelEngine): void;
  onUpdate(dt: number, elapsed: number, engine: VoxelEngine): void;
  onPointerDown?(raycaster: THREE.Raycaster, ndc: THREE.Vector2, pointerId: number, engine: VoxelEngine): void;
  onPointerMove?(raycaster: THREE.Raycaster, ndc: THREE.Vector2, pointerId: number, engine: VoxelEngine): void;
  onPointerUp?(raycaster: THREE.Raycaster, ndc: THREE.Vector2, pointerId: number, engine: VoxelEngine): void;
  onResize?(aspect: number, engine: VoxelEngine): void;
  onExit(): void;
}

export class VoxelEngine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly root: THREE.Group;
  public readonly particleGroup: THREE.Group;

  private container: HTMLElement;
  private resizeObserver: ResizeObserver;
  private quality: EngineQualityTier;
  private activeController: VoxelSceneController | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private lowPowerIdle = false;
  private lastLowPowerRenderTs = 0;
  private fpsWindowTime = 0;
  private fpsWindowFrames = 0;
  private particles: ParticleItem[] = [];
  private sharedParticleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private activePointerId: number | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private disposed = false;

  constructor(container: HTMLElement, initialQuality: EngineQualityTier = 'MEDIUM') {
    this.container = container;
    this.quality = initialQuality;

    this.renderer = new THREE.WebGLRenderer({
      antialias: initialQuality !== 'LOW',
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9ED8F5');
    this.scene.fog = new THREE.Fog('#9ED8F5', 28, 62);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
    this.camera.position.set(0, 6.5, 13);

    this.hemiLight = new THREE.HemisphereLight(0xfffdf5, 0x8cc084, 1.2);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.05);
    this.sunLight.position.set(9, 16, 10);
    this.scene.add(this.sunLight);

    const fillLight = new THREE.DirectionalLight(0xd9f0ff, 0.35);
    fillLight.position.set(-10, 6, -8);
    this.scene.add(fillLight);

    this.root = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.scene.add(this.root);
    this.scene.add(this.particleGroup);

    this.applyQualitySettings();
    this.updateSize();

    this.resizeObserver = new ResizeObserver(() => this.updateSize());
    this.resizeObserver.observe(this.container);

    this.bindEvents();
    this.startLoop();
  }

  public setQualityTier(tier: EngineQualityTier): void {
    this.quality = tier;
    this.applyQualitySettings();
    this.updateSize();
  }

  public setNightMode(night: boolean): void {
    if (night) {
      this.scene.background = new THREE.Color('#1F2D4D');
      this.scene.fog = new THREE.Fog('#1F2D4D', 24, 58);
      this.hemiLight.intensity = 0.72;
      this.sunLight.intensity = 0.45;
      this.sunLight.color.set('#B9D2FF');
    } else {
      this.scene.background = new THREE.Color('#9ED8F5');
      this.scene.fog = new THREE.Fog('#9ED8F5', 28, 62);
      this.hemiLight.intensity = 1.2;
      this.sunLight.intensity = 1.05;
      this.sunLight.color.set('#FFF5DC');
    }
  }

  public setLowPowerIdle(idle: boolean): void {
    this.lowPowerIdle = idle;
  }

  private applyQualitySettings(): void {
    const dpr = window.devicePixelRatio || 1;
    if (this.quality === 'HIGH') {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.bias = -0.0025;
      this.sunLight.shadow.normalBias = 0.035;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 42;
      const d = 14;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
    } else if (this.quality === 'MEDIUM') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(768, 768);
      this.sunLight.shadow.bias = -0.0025;
      this.sunLight.shadow.normalBias = 0.035;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    }
  }

  public getAspect(): number {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    return w / h;
  }

  public updateSize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.activeController?.onResize?.(w / h, this);
  }

  public setSceneController(controller: VoxelSceneController): void {
    if (this.activeController) {
      this.activeController.onExit();
      this.disposeGroup(this.activeController.group);
      this.root.remove(this.activeController.group);
    }
    this.clearParticles();
    this.activePointerId = null;
    this.activeController = controller;
    this.root.add(controller.group);
    controller.onEnter(this);
    controller.onResize?.(this.getAspect(), this);
  }

  public spawnSparkles(origin: THREE.Vector3, colors: string[] = ['#FFD166', '#6BCB77', '#4EA8DE', '#FF758F'], count = 16): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length]
      });
      const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.6 + Math.random() * 3.0,
        Math.sin(angle) * speed
      );
      this.particleGroup.add(mesh);
      this.particles.push({ mesh, vel, life: 0, maxLife: 0.75 + Math.random() * 0.4 });
    }
  }

  private clearParticles(): void {
    for (const p of this.particles) {
      this.particleGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particleGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 5;
      const scale = Math.max(0.01, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }
  }

  public disposeGroup(group: THREE.Object3D): void {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !mesh.userData.sharedGeometry) {
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && !m.userData?.sharedMaterial) {
            m.dispose();
          }
        }
      }
    });
  }

  private updateRaycaster(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.ndc.set(x, y);
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  private onDomPointerDown = (ev: PointerEvent) => {
    if (this.activePointerId !== null) return; // Single-finger lock prevents palm interference
    this.activePointerId = ev.pointerId;
    this.renderer.domElement.setPointerCapture?.(ev.pointerId);
    this.updateRaycaster(ev);
    this.activeController?.onPointerDown?.(this.raycaster, this.ndc, ev.pointerId, this);
  };

  private onDomPointerMove = (ev: PointerEvent) => {
    if (this.activePointerId !== ev.pointerId) return;
    this.updateRaycaster(ev);
    this.activeController?.onPointerMove?.(this.raycaster, this.ndc, ev.pointerId, this);
  };

  private onDomPointerUp = (ev: PointerEvent) => {
    if (this.activePointerId !== ev.pointerId) return;
    this.updateRaycaster(ev);
    this.activeController?.onPointerUp?.(this.raycaster, this.ndc, ev.pointerId, this);
    this.activePointerId = null;
    try {
      this.renderer.domElement.releasePointerCapture?.(ev.pointerId);
    } catch {
      // Ignore
    }
  };

  private onContextLost = (ev: Event) => {
    ev.preventDefault();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  private onContextRestored = () => {
    this.applyQualitySettings();
    this.updateSize();
    this.startLoop();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onDomPointerDown);
    dom.addEventListener('pointermove', this.onDomPointerMove);
    dom.addEventListener('pointerup', this.onDomPointerUp);
    dom.addEventListener('pointercancel', this.onDomPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private startLoop(): void {
    if (this.rafId !== null || this.disposed) return;
    this.lastTs = performance.now();

    const frame = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(frame);

      if (document.hidden) return;
      if (this.lowPowerIdle && now - this.lastLowPowerRenderTs < 66) {
        return; // ~15fps idle thermal protection
      }
      this.lastLowPowerRenderTs = now;

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.elapsed += dt;

      // Adaptive performance guard: step down from HIGH -> MEDIUM if sustained low fps
      this.fpsWindowTime += dt;
      this.fpsWindowFrames++;
      if (this.fpsWindowTime >= 3.0) {
        const avgFps = this.fpsWindowFrames / this.fpsWindowTime;
        if (avgFps < 34 && this.quality === 'HIGH') {
          this.setQualityTier('MEDIUM');
        }
        this.fpsWindowTime = 0;
        this.fpsWindowFrames = 0;
      }

      this.activeController?.onUpdate(dt, this.elapsed, this);
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(frame);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onDomPointerDown);
    dom.removeEventListener('pointermove', this.onDomPointerMove);
    dom.removeEventListener('pointerup', this.onDomPointerUp);
    dom.removeEventListener('pointercancel', this.onDomPointerUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.activeController) {
      this.activeController.onExit();
      this.disposeGroup(this.activeController.group);
    }
    this.clearParticles();
    this.sharedParticleGeo.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
