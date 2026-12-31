import * as THREE from 'three';
import { soundEngine } from '../../audio/soundEngine';
import { CHEF_HOME, STORE_HEIGHT, STORE_WIDTH } from '../../data/mapLayout';
import type {
  ActionHint,
  DailySpecialId,
  DriveThruCarState,
  GameSnapshot,
  StationState,
} from '../../types/game';
import { CatBillboard } from './catBillboard';
import { type BuiltDiorama, buildBurgerDiorama } from './dioramaBuilder';
import {
  createBurgerMesh,
  createDirtyTrayMesh,
  createDrinkMesh,
  createFriesMesh,
  createPattyMesh,
  createRawFriesMesh,
  createTrayAssemblyMesh,
} from './foodMiniatures';
import { ParticleSystem } from './particleSystem';

const CAMERA_FOV = 41;
const CAMERA_ELEVATION_RAD = (54 * Math.PI) / 180;
const CAM_FOLLOW_SPEED = 5.8;
const ENTITY_LERP_SPEED = 15.0;

interface LerpEntity {
  billboard: CatBillboard;
  x: number;
  z: number;
  dustTimer: number;
}

export class ThreeGameRenderer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly diorama: BuiltDiorama;
  private readonly particles = new ParticleSystem();

  private readonly playerEntities = new Map<string, LerpEntity>();
  private readonly customerEntities = new Map<string, LerpEntity>();
  private readonly chefBillboard: CatBillboard;
  private chefX = CHEF_HOME.x;
  private chefZ = CHEF_HOME.z;

  // Dynamic 3+ Player Drive-Thru Car & Driver Cat visual
  private dtCarRoot: THREE.Group | null = null;
  private dtDriverCat: CatBillboard | null = null;
  private dtCarId: string | null = null;
  private dtCarX = -2.15;
  private dtCarZ = 18.8;
  private lastDriveThruOpen = false;

  private readonly stationVisuals = new Map<string, { sig: string; obj: THREE.Object3D }>();
  private readonly seatVisuals = new Map<string, { sig: string; obj: THREE.Object3D }>();

  private readonly highlightRing: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private camTargetX = 12.2;
  private camTargetZ = 7.4;
  private elapsed = 0;
  private lastFxSeq = 0;
  private lastSpecialId: DailySpecialId = 'vanilla_shake';
  private stationFxTimer = 0;
  private perfFrames = 0;
  private perfAccumSec = 0;
  private lastMeasuredFps = 60;
  private perfBadgeEl: HTMLDivElement | null = null;
  private perfBadgeVisible = false;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

    this.renderer.domElement.className = 'three-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d2eefc');
    this.scene.fog = new THREE.Fog('#e6f3fa', 28, 66);

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.5, 90);

    // Warm lunchtime café daylight rig (warm golden sun + cool sky contrast, zero extra shadow cost!)
    const hemi = new THREE.HemisphereLight(0xfff5e2, 0xd4b28a, 0.96);
    hemi.position.set(10, 18, 6);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6c0, 1.44);
    sun.position.set(19, 25, 20);
    sun.target.position.set(12.5, 0, 8.2);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 64;
    sun.shadow.camera.left = -21;
    sun.shadow.camera.right = 21;
    sun.shadow.camera.top = 17;
    sun.shadow.camera.bottom = -17;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);
    this.scene.add(sun.target);

    // Cool sky contrast fill light from north-west so shadows feel crisp and dimensional
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.36);
    fill.position.set(-10, 14, -7);
    this.scene.add(fill);

    // Cozy lunchtime warm café interior lights
    const hallLight = new THREE.PointLight(0xffdaa3, 0.85, 28, 1.3);
    hallLight.position.set(14.5, 5.4, 4.2);
    this.scene.add(hallLight);

    const kitchenLight = new THREE.PointLight(0xfff6e8, 0.58, 25, 1.3);
    kitchenLight.position.set(6.8, 5.2, 10.6);
    this.scene.add(kitchenLight);

    // Diorama
    this.diorama = buildBurgerDiorama(this.lastSpecialId);
    this.scene.add(this.diorama.root);

    // Particles
    this.scene.add(this.particles.group);

    // Chef Cat paper-stand
    this.chefBillboard = new CatBillboard({
      catId: 'chef',
      height: 1.54,
      ringColor: null,
    });
    this.chefBillboard.root.position.set(this.chefX, 0, this.chefZ);
    this.scene.add(this.chefBillboard.root);

    // Target Action Ground Highlight Ring
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.position.y = 0.04;
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    this.initPerfOverlay();
    this.resize();
  }

  private initPerfOverlay(): void {
    const badge = document.createElement('div');
    badge.className = 'perf-badge hidden';
    badge.id = 'perf-badge';
    this.container.appendChild(badge);
    this.perfBadgeEl = badge;

    const showInitially = new URLSearchParams(window.location.search).get('perf') === '1';
    this.perfBadgeVisible = showInitially;
    badge.classList.toggle('hidden', !showInitially);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'F3') {
        e.preventDefault();
        this.perfBadgeVisible = !this.perfBadgeVisible;
        badge.classList.toggle('hidden', !this.perfBadgeVisible);
      }
    });
  }

  public resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public resetFxCursor(): void {
    this.lastFxSeq = 0;
  }

  public renderFrame(
    dtRaw: number,
    snapshot: GameSnapshot | null,
    localPlayerId: string,
    actionHint: ActionHint | null,
  ): void {
    const dt = Math.min(0.08, Math.max(0.001, dtRaw));
    this.elapsed += dt;

    if (snapshot) {
      if (snapshot.dailySpecialId !== this.lastSpecialId) {
        this.lastSpecialId = snapshot.dailySpecialId;
        this.diorama.updateDailySpecialBoard(snapshot.dailySpecialId);
      }

      if (snapshot.driveThruActive !== this.lastDriveThruOpen) {
        this.lastDriveThruOpen = snapshot.driveThruActive;
        this.diorama.setDriveThruOpen(snapshot.driveThruActive);
      }

      this.syncPlayers(dt, snapshot, localPlayerId);
      this.syncCustomers(dt, snapshot);
      this.syncChef(dt, snapshot);
      this.syncDriveThruCar(dt, snapshot.driveThruCar);
      this.syncStations(dt, snapshot);
      this.syncSeats(snapshot);
      this.processFxEvents(snapshot);
      this.updateCamera(dt, snapshot, localPlayerId);
    } else {
      if (this.lastDriveThruOpen) {
        this.lastDriveThruOpen = false;
        this.diorama.setDriveThruOpen(false);
      }
      this.clearDriveThruCarMesh();
      // Gentle scenic showcase camera on title screen
      this.chefBillboard.updateAnimation({
        dt,
        time: this.elapsed,
        isMoving: false,
        walkPhase: 0,
        facingX: 1,
      });
      // Gentle scenic showcase camera centered on Expanded Kitchen + 2 Passages + L-Counter + Dining Hall
      const swayX = 12.6 + Math.sin(this.elapsed * 0.25) * 1.8;
      const swayZ = 7.0 + Math.cos(this.elapsed * 0.2) * 0.7;
      this.positionCamera(swayX, swayZ);
    }

    // Action highlight ring
    if (
      actionHint &&
      actionHint.active &&
      typeof actionHint.highlightX === 'number' &&
      typeof actionHint.highlightZ === 'number'
    ) {
      this.highlightRing.visible = true;
      this.highlightRing.position.set(actionHint.highlightX, 0.04, actionHint.highlightZ);
      const pulse = 1 + Math.sin(this.elapsed * 7.5) * 0.09;
      this.highlightRing.scale.set(pulse, pulse, 1);
    } else {
      this.highlightRing.visible = false;
    }

    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);

    // Lightweight rolling FPS & draw-call telemetry (F3 or ?perf=1 shows live badge; always updates data-perf)
    this.perfFrames += 1;
    this.perfAccumSec += dt;
    if (this.perfAccumSec >= 0.5) {
      this.lastMeasuredFps = Math.round(this.perfFrames / this.perfAccumSec);
      this.perfFrames = 0;
      this.perfAccumSec = 0;
      const info = {
        fps: this.lastMeasuredFps,
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      };
      (window as unknown as Record<string, unknown>).__MAMENA_PERF__ = info;
      const summary = `${info.fps} FPS | Calls:${info.calls} | Tris:${info.triangles} | Geos:${info.geometries} | Tex:${info.textures}`;
      this.container.dataset.perf = summary;
      if (this.perfBadgeEl && this.perfBadgeVisible) {
        this.perfBadgeEl.textContent = summary;
      }
    }
  }

  private positionCamera(tx: number, tz: number): void {
    const aspect = this.camera.aspect || 1.77;
    // Gently adjusted camera distance for the expanded 26x18 spacious layout
    const camDist = aspect > 1.85 ? 14.8 : 16.2;
    const dy = Math.sin(CAMERA_ELEVATION_RAD) * camDist;
    const dz = Math.cos(CAMERA_ELEVATION_RAD) * camDist;

    this.camera.position.set(tx, dy, tz + dz);
    this.camera.lookAt(tx, 0.35, tz);
  }

  private updateCamera(dt: number, snapshot: GameSnapshot, localPlayerId: string): void {
    const localPlayer =
      snapshot.players.find((p) => p.id === localPlayerId) ?? snapshot.players[0];

    let goalX = STORE_WIDTH / 2;
    let goalZ = STORE_HEIGHT / 2;
    if (localPlayer) {
      const lerpEnt = this.playerEntities.get(localPlayer.id);
      const px = lerpEnt ? lerpEnt.x : localPlayer.x;
      const pz = lerpEnt ? lerpEnt.z : localPlayer.z;

      // Balanced follow range across expanded Kitchen <-> 2 Passages <-> Dining Hall
      // Relax West clamp slightly when Drive-Thru is open so the car & driver cat stay cleanly framed!
      const aspect = this.camera.aspect || 1.77;
      const minX = snapshot.driveThruActive
        ? aspect > 1.85
          ? 4.4
          : 3.6
        : aspect > 1.85
          ? 6.2
          : 5.2;
      const maxX = aspect > 1.85 ? STORE_WIDTH - 6.2 : STORE_WIDTH - 5.2;
      goalX = Math.max(minX, Math.min(maxX, px));
      goalZ = Math.max(4.4, Math.min(12.2, pz - 0.1));
    }

    const smooth = 1 - Math.exp(-dt * CAM_FOLLOW_SPEED); // Section 1-2 exact smoothing
    this.camTargetX += (goalX - this.camTargetX) * smooth;
    this.camTargetZ += (goalZ - this.camTargetZ) * smooth;

    this.positionCamera(this.camTargetX, this.camTargetZ);
  }

  private syncPlayers(dt: number, snapshot: GameSnapshot, localPlayerId: string): void {
    const seen = new Set<string>();
    const alpha = 1 - Math.exp(-dt * ENTITY_LERP_SPEED);

    for (const p of snapshot.players) {
      if (!p.connected) continue;
      seen.add(p.id);

      let ent = this.playerEntities.get(p.id);
      if (!ent) {
        const billboard = new CatBillboard({
          catId: p.catId,
          height: 1.44,
          ringColor: p.color,
        });
        billboard.root.position.set(p.x, 0, p.z);
        this.scene.add(billboard.root);
        ent = { billboard, x: p.x, z: p.z, dustTimer: 0 };
        this.playerEntities.set(p.id, ent);
      }

      ent.billboard.setCatId(p.catId);
      ent.billboard.setHolding(p.holding);

      ent.x += (p.x - ent.x) * alpha;
      ent.z += (p.z - ent.z) * alpha;
      ent.billboard.root.position.set(ent.x, 0, ent.z);

      const speed = Math.hypot(p.vx, p.vz);
      const isMoving = speed > 0.25;
      ent.billboard.updateAnimation({
        dt,
        time: this.elapsed,
        isMoving,
        walkPhase: p.walkPhase,
        facingX: p.facingX,
        emote: p.emote,
        emoteTimer: p.emoteTimer,
      });

      if (isMoving) {
        ent.dustTimer += dt;
        if (ent.dustTimer >= 0.2) {
          ent.dustTimer = 0;
          this.particles.emit('dust', ent.x, 0.1, ent.z, 2);
          if (p.id === localPlayerId) {
            soundEngine.playStep();
          }
        }
      }
    }

    for (const [id, ent] of [...this.playerEntities.entries()]) {
      if (!seen.has(id)) {
        this.scene.remove(ent.billboard.root);
        ent.billboard.dispose();
        this.playerEntities.delete(id);
      }
    }
  }

  private syncCustomers(dt: number, snapshot: GameSnapshot): void {
    const seen = new Set<string>();
    const alpha = 1 - Math.exp(-dt * ENTITY_LERP_SPEED);

    for (const c of snapshot.customers) {
      seen.add(c.id);
      let ent = this.customerEntities.get(c.id);
      if (!ent) {
        const billboard = new CatBillboard({
          catId: c.catId,
          height: 1.38,
          ringColor: null,
        });
        billboard.root.position.set(c.x, 0, c.z);
        this.scene.add(billboard.root);
        ent = { billboard, x: c.x, z: c.z, dustTimer: 0 };
        this.customerEntities.set(c.id, ent);
      }

      ent.x += (c.x - ent.x) * alpha;
      ent.z += (c.z - ent.z) * alpha;
      ent.billboard.root.position.set(ent.x, 0, ent.z);

      const isMoving =
        c.phase === 'entering' || c.phase === 'walking_to_seat' || c.phase === 'leaving';

      ent.billboard.updateAnimation({
        dt,
        time: this.elapsed,
        isMoving,
        walkPhase: c.walkPhase,
        facingX: c.facingX,
        mood: c.mood,
      });

      if (c.phase === 'eating') {
        ent.dustTimer += dt;
        if (ent.dustTimer > 1.8) {
          ent.dustTimer = 0;
          this.particles.emit('heart', ent.x, 1.35, ent.z, 1);
        }
      }
    }

    for (const [id, ent] of [...this.customerEntities.entries()]) {
      if (!seen.has(id)) {
        this.scene.remove(ent.billboard.root);
        ent.billboard.dispose();
        this.customerEntities.delete(id);
      }
    }
  }

  private buildDriveThruCarMesh(color: string, isKeiVan: boolean): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.34,
      metalness: 0.22,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.16,
      metalness: 0.4,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1f2329', roughness: 0.85 });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 0.8,
    });

    const len = isKeiVan ? 2.55 : 2.9;
    const w = isKeiVan ? 1.28 : 1.4;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.56, len), bodyMat);
    lower.position.y = 0.46;
    lower.castShadow = true;
    g.add(lower);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.1, isKeiVan ? 0.62 : 0.48, isKeiVan ? len * 0.78 : len * 0.54),
      bodyMat,
    );
    cabin.position.set(0, isKeiVan ? 1.02 : 0.94, 0.08);
    cabin.castShadow = true;
    g.add(cabin);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.04, isKeiVan ? 0.42 : 0.32, isKeiVan ? len * 0.72 : len * 0.48),
      glassMat,
    );
    glass.position.set(0, isKeiVan ? 1.02 : 0.94, 0.08);
    g.add(glass);

    // Front headlights facing North (-Z)
    const hlGeo = new THREE.BoxGeometry(0.24, 0.14, 0.06);
    for (const hx of [-w * 0.34, w * 0.34]) {
      const hl = new THREE.Mesh(hlGeo, lightMat);
      hl.position.set(hx, 0.52, -len / 2 - 0.02);
      g.add(hl);
    }

    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-w / 2, len * 0.3],
      [w / 2, len * 0.3],
      [-w / 2, -len * 0.3],
      [w / 2, -len * 0.3],
    ]) {
      const wh = new THREE.Mesh(wheelGeo, wheelMat);
      wh.position.set(wx, 0.24, wz);
      g.add(wh);
    }
    return g;
  }

  private clearDriveThruCarMesh(): void {
    if (this.dtCarRoot) {
      this.scene.remove(this.dtCarRoot);
      this.dtCarRoot = null;
    }
    if (this.dtDriverCat) {
      this.dtDriverCat.dispose();
      this.dtDriverCat = null;
    }
    this.dtCarId = null;
  }

  private syncDriveThruCar(dt: number, car: DriveThruCarState | null): void {
    if (!car) {
      if (this.dtCarRoot) this.clearDriveThruCarMesh();
      return;
    }

    if (this.dtCarId !== car.id || !this.dtCarRoot || !this.dtDriverCat) {
      this.clearDriveThruCarMesh();
      this.dtCarId = car.id;
      this.dtCarX = car.x;
      this.dtCarZ = car.z;

      const root = new THREE.Group();
      const carBody = this.buildDriveThruCarMesh(car.carColor, car.isKeiVan);
      root.add(carBody);

      const driver = new CatBillboard({
        catId: car.catId,
        height: 1.08,
        ringColor: null,
      });
      // Cat driver peeks cheerfully out of the roof/window side so it's unmistakable from overhead!
      driver.root.position.set(0.32, 0.94, -0.05);
      root.add(driver.root);

      root.position.set(this.dtCarX, 0, this.dtCarZ);
      this.scene.add(root);
      this.dtCarRoot = root;
      this.dtDriverCat = driver;
    }

    const alpha = 1 - Math.exp(-dt * ENTITY_LERP_SPEED);
    this.dtCarX += (car.x - this.dtCarX) * alpha;
    this.dtCarZ += (car.z - this.dtCarZ) * alpha;

    const moving = car.phase === 'approaching' || car.phase === 'leaving';
    const idleBounce = moving
      ? Math.abs(Math.sin(this.elapsed * 14)) * 0.035
      : Math.sin(this.elapsed * 7.5) * 0.012;
    this.dtCarRoot.position.set(this.dtCarX, idleBounce, this.dtCarZ);

    this.dtDriverCat.updateAnimation({
      dt,
      time: this.elapsed,
      isMoving: false,
      walkPhase: 0,
      facingX: 1,
      mood: car.mood,
    });
  }

  public getDriveThruRenderPosition(): { x: number; z: number } | null {
    if (!this.dtCarRoot) return null;
    return { x: this.dtCarX, z: this.dtCarZ };
  }

  private syncChef(dt: number, snapshot: GameSnapshot): void {
    const alpha = 1 - Math.exp(-dt * ENTITY_LERP_SPEED);
    this.chefX += (snapshot.chef.x - this.chefX) * alpha;
    this.chefZ += (snapshot.chef.z - this.chefZ) * alpha;
    this.chefBillboard.root.position.set(this.chefX, 0, this.chefZ);
    this.chefBillboard.updateAnimation({
      dt,
      time: this.elapsed,
      isMoving: snapshot.chef.action === 'walking',
      walkPhase: snapshot.chef.walkPhase,
      facingX: snapshot.chef.facingX,
    });
  }

  private syncStations(dt: number, snapshot: GameSnapshot): void {
    this.stationFxTimer += dt;
    const emitAmbient = this.stationFxTimer >= 0.24;
    if (emitAmbient) this.stationFxTimer = 0;

    for (const s of snapshot.stations) {
      const anchor = this.diorama.stationAnchors.get(s.id);
      if (!anchor) continue;

      // Ambient steam & fry bubbles while cooking, plus gentle appetizing steam on ready cooked patties & hot fries!
      if (emitAmbient) {
        if (s.status === 'cooking') {
          if (s.kind === 'fryer') {
            this.particles.emit('bubble', s.x, 0.96, s.z, 2);
            this.particles.emit('steam', s.x, 1.12, s.z, 1);
          } else if (s.kind === 'grill') {
            this.particles.emit('steam', s.x, 1.05, s.z, 2);
          } else if (s.kind === 'assembly') {
            this.particles.emit('sparkle', s.x, 1.1, s.z, 1);
          }
        } else if (s.status === 'ready') {
          if (s.kind === 'grill' && Math.random() < 0.72) {
            this.particles.emit('steam', s.x, 1.06, s.z, 1);
          } else if (s.kind === 'fryer' && Math.random() < 0.45) {
            this.particles.emit('steam', s.x, 1.1, s.z, 1);
          }
        }
      }

      const desired = this.computeStationVisualSignature(s, snapshot);
      const current = this.stationVisuals.get(s.id);
      if (current?.sig === desired) continue;

      if (current) {
        anchor.remove(current.obj);
        this.stationVisuals.delete(s.id);
      }

      const obj = this.buildStationVisualObject(s, snapshot);
      if (obj) {
        anchor.add(obj);
        this.stationVisuals.set(s.id, { sig: desired, obj });
      }
    }
  }

  private computeStationVisualSignature(s: StationState, snapshot: GameSnapshot): string {
    if (s.kind === 'pass_slot') {
      if (!s.orderId) return 'empty';
      const o = snapshot.orders.find((ord) => ord.id === s.orderId);
      if (!o) return 'empty';
      return `pass_${o.serviceMode}_${o.burgerType ?? ''}_${o.burgerDone ? 1 : 0}_${o.needsFries ? 1 : 0}_${o.friesDone ? 1 : 0}_${o.crispyFries ? 1 : 0}_${o.drinkType ?? ''}_${o.drinkDone ? 1 : 0}_${o.specialId}`;
    }
    if (s.status === 'idle') return 'idle';
    return `${s.kind}_${s.status}_${s.burgerType ?? ''}_${snapshot.dailySpecialId}`;
  }

  private buildStationVisualObject(
    s: StationState,
    snapshot: GameSnapshot,
  ): THREE.Object3D | null {
    if (s.kind === 'pass_slot') {
      if (!s.orderId) return null;
      const o = snapshot.orders.find((ord) => ord.id === s.orderId);
      if (!o) return null;
      return createTrayAssemblyMesh({
        serviceMode: o.serviceMode,
        burgerType: o.burgerType,
        burgerDone: o.burgerDone,
        hasFries: o.needsFries,
        friesDone: o.friesDone,
        crispyFries: o.crispyFries,
        drinkType: o.drinkType,
        drinkDone: o.drinkDone,
        specialId: o.specialId,
        completed: o.burgerDone && o.friesDone && o.drinkDone,
      });
    }

    if (s.status === 'idle') return null;

    if (s.kind === 'fryer') {
      if (s.status === 'cooking') {
        const raw = createRawFriesMesh();
        raw.position.y = -0.05;
        return raw;
      }
      return createFriesMesh(s.status === 'overcooked_crispy');
    }

    if (s.kind === 'grill') {
      const p = createPattyMesh();
      if (s.status === 'cooking') p.scale.setScalar(0.92);
      return p;
    }

    if (s.kind === 'assembly') {
      const b = createBurgerMesh(s.burgerType ?? 'cheese');
      if (s.status === 'cooking') b.scale.setScalar(0.75);
      return b;
    }

    if (s.kind === 'drink_cola' || s.kind === 'drink_mikan' || s.kind === 'drink_special') {
      const dt = s.kind === 'drink_cola' ? 'cola' : s.kind === 'drink_mikan' ? 'mikan' : 'special';
      const d = createDrinkMesh(dt, snapshot.dailySpecialId);
      if (s.status === 'cooking') d.scale.setScalar(0.84);
      return d;
    }

    return null;
  }

  private syncSeats(snapshot: GameSnapshot): void {
    for (const seat of snapshot.seats) {
      const anchor = this.diorama.seatTableAnchors.get(seat.id);
      if (!anchor) continue;

      let sig = 'empty';
      if (seat.dirty) {
        sig = 'dirty';
      } else if (seat.servedOrderPreview) {
        const p = seat.servedOrderPreview;
        sig = `eat_${p.burgerType ?? ''}_${p.hasFries ? 1 : 0}_${p.drinkType ?? ''}_${p.specialId ?? ''}`;
      }

      const cur = this.seatVisuals.get(seat.id);
      if (cur?.sig === sig) continue;

      if (cur) {
        anchor.remove(cur.obj);
        this.seatVisuals.delete(seat.id);
      }

      let obj: THREE.Object3D | null = null;
      if (seat.dirty) {
        obj = createDirtyTrayMesh();
      } else if (seat.servedOrderPreview) {
        const p = seat.servedOrderPreview;
        obj = createTrayAssemblyMesh({
          serviceMode: 'dine_in',
          burgerType: p.burgerType,
          burgerDone: Boolean(p.burgerType),
          hasFries: p.hasFries,
          friesDone: p.hasFries,
          drinkType: p.drinkType,
          drinkDone: Boolean(p.drinkType),
          specialId: p.specialId,
        });
      }

      if (obj) {
        anchor.add(obj);
        this.seatVisuals.set(seat.id, { sig, obj });
      }
    }
  }

  private processFxEvents(snapshot: GameSnapshot): void {
    for (const ev of snapshot.fxEvents) {
      if (ev.seq <= this.lastFxSeq) continue;
      this.lastFxSeq = ev.seq;

      switch (ev.kind) {
        case 'get':
          soundEngine.playGet();
          this.particles.emit('sparkle', ev.x, 1.0, ev.z, 9, 0xfacc15);
          break;
        case 'cat':
          soundEngine.playCatMeow();
          this.particles.emit('sparkle', ev.x, 1.4, ev.z, 5, 0xfef08a);
          break;
        case 'purr':
          soundEngine.playPurr();
          this.particles.emit('heart', ev.x, 1.45, ev.z, 6);
          break;
        case 'bow':
          soundEngine.playBow();
          this.particles.emit('sparkle', ev.x, 1.35, ev.z, 4, 0x93c5fd);
          break;
        case 'fry_done':
          soundEngine.playFryDone();
          this.particles.emit('sparkle', ev.x, 1.15, ev.z, 6, 0xfde047);
          break;
        case 'grill_done':
          soundEngine.playGrillDone();
          this.particles.emit('steam', ev.x, 1.1, ev.z, 5);
          break;
        case 'assemble_done':
          soundEngine.playAssemble();
          this.particles.emit('sparkle', ev.x, 1.1, ev.z, 5, 0x4ade80);
          break;
        case 'pour_done':
          soundEngine.playPour();
          this.particles.emit('sparkle', ev.x, 1.15, ev.z, 5, 0x60a5fa);
          break;
        case 'order_taken':
          soundEngine.playOrderTaken();
          this.particles.emit('sparkle', ev.x, 1.4, ev.z, 5, 0xfbbf24);
          break;
        case 'register_ok':
          soundEngine.playRegisterOk();
          soundEngine.playGet();
          this.particles.emit('sparkle', ev.x, 1.45, ev.z, 9, 0x4ade80);
          break;
        case 'register_retry':
          soundEngine.playRegisterRetry();
          break;
        case 'clean':
          soundEngine.playClean();
          this.particles.emit('sparkle', ev.x, 0.9, ev.z, 8, 0x38bdf8);
          break;
        case 'wake':
          soundEngine.playWake();
          this.particles.emit('sparkle', ev.x, 1.45, ev.z, 6, 0xfb7185);
          break;
        case 'crispy_note':
          this.particles.emit('bubble', ev.x, 1.1, ev.z, 5, 0xf97316);
          break;
        case 'last_order':
          soundEngine.playLastOrder();
          break;
        case 'finish':
          soundEngine.playFinish();
          break;
      }
    }
  }

  public getEntityRenderPosition(id: string, fallbackX: number, fallbackZ: number): { x: number; z: number } {
    const p = this.playerEntities.get(id);
    if (p) return { x: p.x, z: p.z };
    const c = this.customerEntities.get(id);
    if (c) return { x: c.x, z: c.z };
    return { x: fallbackX, z: fallbackZ };
  }

  public getChefRenderPosition(): { x: number; z: number } {
    return { x: this.chefX, z: this.chefZ };
  }

  /**
   * Projects 3D world point to logical 2D container pixel coordinates.
   */
  public projectToScreen(
    wx: number,
    wy: number,
    wz: number,
  ): { x: number; y: number; inView: boolean; behind: boolean } {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const behind = v.z > 1;
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    const margin = 24;
    const inView = !behind && x >= margin && x <= w - margin && y >= margin && y <= h - margin;
    return { x, y, inView, behind };
  }

  /**
   * Converts screen pointer coordinates to ground-plane world coordinates (y = 0).
   * Applies exact 90-degree inverse coordinate transform in virtual-landscape mode (Section 1-4).
   */
  public screenToWorld(
    clientX: number,
    clientY: number,
    isVirtualLandscape: boolean,
  ): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    let ndcX: number;
    let ndcY: number;

    if (isVirtualLandscape) {
      // #app is rotated +90deg CW: visual +X runs downward (clientY), visual +Y runs leftward (-clientX)
      const u = clientY - rect.top;
      const v = rect.right - clientX;
      ndcX = (u / rect.height) * 2 - 1;
      ndcY = -(v / rect.width) * 2 + 1;
    } else {
      ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return null;
    }
    return { x: hit.x, z: hit.z };
  }

  public dispose(): void {
    this.clearDriveThruCarMesh();
    this.particles.dispose();
    this.chefBillboard.dispose();
    for (const ent of this.playerEntities.values()) ent.billboard.dispose();
    for (const ent of this.customerEntities.values()) ent.billboard.dispose();
    this.renderer.dispose();
  }
}
