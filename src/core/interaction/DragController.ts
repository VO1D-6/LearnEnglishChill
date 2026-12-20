import * as THREE from 'three';

export interface DraggableItem {
  id: string;
  group: THREE.Group;
  homePosition: THREE.Vector3;
  hitbox: THREE.Object3D;
  matchedSlotId: string | null;
  payload: unknown;
}

export interface SnapSlot {
  slotId: string;
  position: THREE.Vector3;
  expectedKey: string;
  occupiedById: string | null;
  mesh: THREE.Object3D;
}

export interface DragCallbacks {
  onPick?: (item: DraggableItem) => void;
  onSnapAttempt: (item: DraggableItem, slot: SnapSlot) => boolean;
  onTapWithoutDrag?: (item: DraggableItem) => void;
  onMiss?: (item: DraggableItem) => void;
}

/**
 * Reusable 3D pointer drag-and-snap controller supporting:
 * - Forgiving 1.4x inflated hitboxes
 * - Smooth drag plane lifting (y + 0.75) + drop indicator
 * - Generous magnetic snap radius OR friendly tap-to-place fallback
 */
export class VoxelDragController {
  private draggables: DraggableItem[] = [];
  private slots: SnapSlot[] = [];
  private dragPlane: THREE.Plane;
  private activeItem: DraggableItem | null = null;
  private dragStartPos = new THREE.Vector3();
  private pointerMovedDist = 0;
  private lastHitPoint = new THREE.Vector3();
  private shadowRing: THREE.Mesh;
  private callbacks: DragCallbacks;
  private snapRadius: number;

  constructor(
    sceneGroup: THREE.Group,
    dragPlaneNormal: THREE.Vector3,
    dragPlaneConstant: number,
    callbacks: DragCallbacks,
    snapRadius = 1.05
  ) {
    this.dragPlane = new THREE.Plane(dragPlaneNormal.clone().normalize(), dragPlaneConstant);
    this.callbacks = callbacks;
    this.snapRadius = snapRadius;

    const ringGeo = new THREE.PlaneGeometry(1.3, 1.3);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0.45
    });
    this.shadowRing = new THREE.Mesh(ringGeo, ringMat);
    this.shadowRing.visible = false;
    sceneGroup.add(this.shadowRing);
  }

  public setItems(draggables: DraggableItem[], slots: SnapSlot[]): void {
    this.draggables = draggables;
    this.slots = slots;
  }

  public handlePointerDown(raycaster: THREE.Raycaster): boolean {
    const hitboxes = this.draggables
      .filter((d) => d.matchedSlotId === null)
      .map((d) => d.hitbox);
    const hits = raycaster.intersectObjects(hitboxes, false);
    if (hits.length === 0) return false;

    const hitObj = hits[0].object;
    const item = this.draggables.find((d) => d.hitbox === hitObj);
    if (!item) return false;

    this.activeItem = item;
    this.pointerMovedDist = 0;
    this.dragStartPos.copy(item.group.position);

    const intersect = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(this.dragPlane, intersect)) {
      this.lastHitPoint.copy(intersect);
    }

    item.group.scale.setScalar(1.12);
    item.group.position.y += 0.72;
    this.shadowRing.visible = true;
    this.shadowRing.position.set(item.group.position.x, -0.02, item.group.position.z);

    this.callbacks.onPick?.(item);
    return true;
  }

  public handlePointerMove(raycaster: THREE.Raycaster): void {
    if (!this.activeItem) return;
    const intersect = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(this.dragPlane, intersect)) return;

    const delta = intersect.distanceTo(this.lastHitPoint);
    this.pointerMovedDist += delta;
    this.lastHitPoint.copy(intersect);

    this.activeItem.group.position.set(
      intersect.x,
      this.dragStartPos.y + 0.75,
      intersect.z
    );
    this.shadowRing.position.set(intersect.x, 0.03, intersect.z);
  }

  public handlePointerUp(): void {
    if (!this.activeItem) return;
    const item = this.activeItem;
    this.activeItem = null;
    this.shadowRing.visible = false;
    item.group.scale.setScalar(1.0);

    // If child just tapped the block rather than dragging far, allow tap-to-snap!
    if (this.pointerMovedDist < 0.28) {
      item.group.position.copy(item.homePosition);
      this.callbacks.onTapWithoutDrag?.(item);
      return;
    }

    // Find closest unoccupied slot within generous snap radius
    let bestSlot: SnapSlot | null = null;
    let bestDist = Infinity;
    for (const slot of this.slots) {
      if (slot.occupiedById !== null) continue;
      const dx = item.group.position.x - slot.position.x;
      const dz = item.group.position.z - slot.position.z;
      const dy = item.group.position.y - slot.position.y;
      const d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.4);
      if (d < this.snapRadius && d < bestDist) {
        bestDist = d;
        bestSlot = slot;
      }
    }

    if (bestSlot) {
      const ok = this.callbacks.onSnapAttempt(item, bestSlot);
      if (!ok) {
        item.group.position.copy(item.homePosition);
      }
    } else {
      item.group.position.copy(item.homePosition);
      this.callbacks.onMiss?.(item);
    }
  }
}
