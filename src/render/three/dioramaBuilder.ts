import * as THREE from 'three';
import {
  STORE_HEIGHT,
  STORE_WIDTH,
  createInitialSeats,
  createInitialStations,
} from '../../data/mapLayout';
import type { DailySpecialId } from '../../types/game';
import {
  createCabinetFrontTexture,
  createCharcoalTileTexture,
  createCuttingBoardTexture,
  createDigitalMenuBoardTexture,
  createDrinkHeaderTexture,
  createDripTrayTexture,
  createDriveThruLaneTexture,
  createFakeAoTexture,
  createFryerPanelTexture,
  createGrillPlateTexture,
  createHallFloorTexture,
  createKitchenFloorTexture,
  createLightWoodTexture,
  createNekoCafeLogoTexture,
  createOrangePopWallArtTexture,
  createParkingLotTexture,
  createPosScreenTexture,
  createRestroomFloorTexture,
  createSignTexture,
  createSpeckledStoneTopTexture,
  createStainlessHairlineTexture,
  createTerrazzoTexture,
  createTerracottaTileTexture,
  createTomatoSliceTexture,
  createYellowPopGraphicTexture,
} from './textures';

export interface BuiltDiorama {
  root: THREE.Group;
  menuBoardMaterial: THREE.MeshStandardMaterial;
  stationAnchors: Map<string, THREE.Group>;
  seatTableAnchors: Map<string, THREE.Group>;
  updateDailySpecialBoard: (specialId: DailySpecialId) => void;
}

// === SHARED UNIT GEOMETRIES (Low VRAM + InstancedMesh Ready) ===
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL_14 = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const UNIT_CYL_10 = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const UNIT_CYL_8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const UNIT_SPHERE_10 = new THREE.SphereGeometry(0.5, 10, 8);
const UNIT_DOME_10 = new THREE.SphereGeometry(0.5, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

interface Bucket {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
  matrices: THREE.Matrix4[];
}

/**
 * Automatically groups ALL static primitives sharing the same (geometry, material, shadow flags)
 * into a single InstancedMesh, slashing draw calls from 600+ down to ~70!
 */
class StaticMeshBatcher {
  private buckets = new Map<string, Bucket>();
  private matIds = new WeakMap<object, number>();
  private geoIds = new WeakMap<THREE.BufferGeometry, number>();
  private nextId = 1;
  private dummy = new THREE.Object3D();

  private idOf(map: WeakMap<object, number>, obj: object): number {
    let id = map.get(obj);
    if (!id) {
      id = this.nextId++;
      map.set(obj, id);
    }
    return id;
  }

  public addMatrix(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    matrix: THREE.Matrix4,
    castShadow = false,
    receiveShadow = false,
  ): void {
    const gId = this.idOf(this.geoIds, geometry);
    const mId = this.idOf(this.matIds, material);
    const key = `${gId}_${mId}_${castShadow ? 1 : 0}_${receiveShadow ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { geometry, material, castShadow, receiveShadow, matrices: [] };
      this.buckets.set(key, b);
    }
    b.matrices.push(matrix.clone());
  }

  public add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    castShadow = false,
    receiveShadow = false,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.addMatrix(geometry, material, this.dummy.matrix, castShadow, receiveShadow);
  }

  public flush(parent: THREE.Object3D): void {
    for (const b of this.buckets.values()) {
      if (b.matrices.length === 0) continue;
      if (b.matrices.length === 1) {
        const mesh = new THREE.Mesh(b.geometry, b.material);
        mesh.applyMatrix4(b.matrices[0]);
        mesh.castShadow = b.castShadow;
        mesh.receiveShadow = b.receiveShadow;
        parent.add(mesh);
      } else {
        const inst = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length);
        inst.castShadow = b.castShadow;
        inst.receiveShadow = b.receiveShadow;
        for (let i = 0; i < b.matrices.length; i++) {
          inst.setMatrixAt(i, b.matrices[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        parent.add(inst);
      }
    }
  }
}

export function buildBurgerDiorama(initialSpecialId: DailySpecialId): BuiltDiorama {
  const root = new THREE.Group();
  const stationAnchors = new Map<string, THREE.Group>();
  const seatTableAnchors = new Map<string, THREE.Group>();
  const batch = new StaticMeshBatcher();

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    castShadow = true,
    receiveShadow = true,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    batch.add(UNIT_BOX, material, x, y, z, w, h, d, castShadow, receiveShadow, rx, ry, rz);
  };

  const addCyl = (
    diameter: number,
    h: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material | THREE.Material[],
    castShadow = false,
    receiveShadow = false,
    detail: 'low' | 'mid' | 'high' = 'mid',
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const geo = detail === 'high' ? UNIT_CYL_14 : detail === 'low' ? UNIT_CYL_8 : UNIT_CYL_10;
    batch.add(geo, material, x, y, z, diameter, h, diameter, castShadow, receiveShadow, rx, ry, rz);
  };

  // === SHARED MATERIALS POOL ===
  const lightWoodMat = new THREE.MeshStandardMaterial({
    map: createLightWoodTexture('#deb88c', '#c29460', 2, 1),
    roughness: 0.62,
  });
  const warmWoodPillarMat = new THREE.MeshStandardMaterial({
    map: createLightWoodTexture('#cfa980', '#b18a5f', 1, 2),
    roughness: 0.66,
  });
  const cuttingBoardMat = new THREE.MeshStandardMaterial({
    map: createCuttingBoardTexture(),
    roughness: 0.64,
  });
  const wallCreamMat = new THREE.MeshStandardMaterial({ color: '#f6efe3', roughness: 0.84 });
  const pureWhiteMat = new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 0.4 });
  const darkCharcoalMat = new THREE.MeshStandardMaterial({ color: '#2b2d32', roughness: 0.54 });
  const kickboardMat = new THREE.MeshStandardMaterial({ color: '#393d45', roughness: 0.62 });
  const charcoalTileMat = new THREE.MeshStandardMaterial({
    map: createCharcoalTileTexture(4, 2),
    roughness: 0.48,
  });
  const terracottaTileMat = new THREE.MeshStandardMaterial({
    map: createTerracottaTileTexture(4, 1),
    roughness: 0.54,
  });
  const yellowPopMat = new THREE.MeshStandardMaterial({
    map: createYellowPopGraphicTexture(),
    roughness: 0.48,
  });
  const stainlessTopMat = new THREE.MeshStandardMaterial({
    map: createStainlessHairlineTexture(1, 1),
    roughness: 0.28,
    metalness: 0.52,
  });
  const cabinetBodyMat = new THREE.MeshStandardMaterial({
    map: createCabinetFrontTexture('#cdd6e0'),
    roughness: 0.42,
    metalness: 0.32,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#d2dae3',
    roughness: 0.3,
    metalness: 0.54,
  });
  const chromeHandleMat = new THREE.MeshStandardMaterial({
    color: '#e5ebf2',
    roughness: 0.22,
    metalness: 0.72,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#3b414c',
    roughness: 0.42,
    metalness: 0.5,
  });
  const grillPlateMat = new THREE.MeshStandardMaterial({
    map: createGrillPlateTexture(),
    roughness: 0.48,
    metalness: 0.42,
  });
  const fryerOilMat = new THREE.MeshStandardMaterial({
    color: '#f7a51c',
    roughness: 0.18,
    emissive: '#a14d0c',
    emissiveIntensity: 0.28,
  });
  const fryerPanelMat = new THREE.MeshStandardMaterial({
    map: createFryerPanelTexture(),
    roughness: 0.38,
  });
  const dripTrayMat = new THREE.MeshStandardMaterial({
    map: createDripTrayTexture(),
    roughness: 0.3,
    metalness: 0.55,
  });
  const posScreenTex = createPosScreenTexture();
  const posScreenMat = new THREE.MeshStandardMaterial({
    map: posScreenTex,
    roughness: 0.24,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: posScreenTex,
    emissiveIntensity: 0.38,
  });
  const drinkColaHeaderMat = new THREE.MeshStandardMaterial({
    map: createDrinkHeaderTexture('cola'),
    roughness: 0.3,
    emissive: '#7f1d1d',
    emissiveIntensity: 0.2,
  });
  const drinkMikanHeaderMat = new THREE.MeshStandardMaterial({
    map: createDrinkHeaderTexture('mikan'),
    roughness: 0.3,
    emissive: '#9a3412',
    emissiveIntensity: 0.2,
  });
  const drinkSpecialHeaderMat = new THREE.MeshStandardMaterial({
    map: createDrinkHeaderTexture('special'),
    roughness: 0.3,
    emissive: '#075985',
    emissiveIntensity: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dff4ff',
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
    metalness: 0.1,
  });
  const pastryDomeGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.32,
    roughness: 0.08,
    metalness: 0.12,
  });
  const terrazzoMat = new THREE.MeshStandardMaterial({
    map: createTerrazzoTexture(),
    roughness: 0.7,
  });
  const speckledTopMat = new THREE.MeshStandardMaterial({
    map: createSpeckledStoneTopTexture(),
    roughness: 0.46,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: '#cf3c34', roughness: 0.4 });
  const camelLeatherMat = new THREE.MeshStandardMaterial({ color: '#cf8438', roughness: 0.46 });
  const pinkLegMat = new THREE.MeshStandardMaterial({ color: '#eba9ae', roughness: 0.44 });
  const mintPendantMat = new THREE.MeshStandardMaterial({
    color: '#88ccb9',
    roughness: 0.38,
    emissive: '#3e7869',
    emissiveIntensity: 0.2,
  });
  const blackCushionMat = new THREE.MeshStandardMaterial({ color: '#24262b', roughness: 0.52 });
  const nekoPanelMat = new THREE.MeshStandardMaterial({
    map: createNekoCafeLogoTexture('panel'),
    roughness: 0.42,
  });
  const nekoCanopyMat = new THREE.MeshStandardMaterial({
    map: createNekoCafeLogoTexture('canopy'),
    roughness: 0.54,
  });
  const orangeArtMat = new THREE.MeshStandardMaterial({
    map: createOrangePopWallArtTexture(),
    roughness: 0.58,
  });
  const menuTexInitial = createDigitalMenuBoardTexture(initialSpecialId);
  const menuBoardMaterial = new THREE.MeshStandardMaterial({
    map: menuTexInitial,
    roughness: 0.3,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: menuTexInitial,
    emissiveIntensity: 0.44,
  });

  // Ingredient & indicator miniature materials (shared!)
  const bunMat = new THREE.MeshStandardMaterial({ color: '#e8a856', roughness: 0.65 });
  const sesameMat = new THREE.MeshStandardMaterial({ color: '#fff8dc', roughness: 0.5 });
  const lettuceMat = new THREE.MeshStandardMaterial({ color: '#52c459', roughness: 0.55 });
  const lettuceLightMat = new THREE.MeshStandardMaterial({ color: '#78dd6e', roughness: 0.55 });
  const tomatoTopMat = new THREE.MeshStandardMaterial({
    map: createTomatoSliceTexture(),
    roughness: 0.38,
  });
  const tomatoSideMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42 });
  const tomatoMatArray = [tomatoSideMat, tomatoTopMat, tomatoSideMat];
  const cheeseMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.42 });
  const ledRedMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const ledGreenMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const yellowPropMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42 });
  const fakeAoMat = new THREE.MeshBasicMaterial({
    map: createFakeAoTexture(),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const addFakeAo = (x: number, z: number, w: number, d: number, y = 0.008) => {
    batch.add(UNIT_PLANE, fakeAoMat, x, y, z, w, d, 1, false, false, -Math.PI / 2, 0, 0);
  };

  // Helper: Furniture-grade Kitchen Cabinet (recessed toe-kick, doors, overhanging hairline steel top, handles!)
  const addKitchenCabinet = (
    w: number,
    d: number,
    x: number,
    z: number,
    handleSide: 'east' | 'west' | 'south' | 'north' = 'east',
    height = 0.86,
  ) => {
    const kickH = 0.11;
    const topH = 0.065;
    const bodyH = height - kickH - topH;

    addFakeAo(x, z, w + 0.36, d + 0.36);
    addBox(w - 0.1, kickH, d - 0.1, x, kickH / 2, z, kickboardMat, false, true);
    addBox(w - 0.02, bodyH, d - 0.02, x, kickH + bodyH / 2, z, cabinetBodyMat, true, true);
    addBox(w + 0.08, topH, d + 0.08, x, height - topH / 2, z, stainlessTopMat, true, true);

    if (handleSide === 'east' || handleSide === 'west') {
      const hx = handleSide === 'east' ? x + w / 2 + 0.012 : x - w / 2 - 0.012;
      addBox(0.035, 0.028, Math.min(0.42, d * 0.4), hx, height - 0.18, z, chromeHandleMat, false, false);
      addBox(0.035, 0.16, 0.028, hx, kickH + bodyH * 0.42, z - d * 0.14, chromeHandleMat, false, false);
      addBox(0.035, 0.16, 0.028, hx, kickH + bodyH * 0.42, z + d * 0.14, chromeHandleMat, false, false);
    } else {
      const hz = handleSide === 'south' ? z + d / 2 + 0.012 : z - d / 2 - 0.012;
      addBox(Math.min(0.42, w * 0.4), 0.028, 0.035, x, height - 0.18, hz, chromeHandleMat, false, false);
      addBox(0.028, 0.16, 0.035, x - w * 0.14, kickH + bodyH * 0.42, hz, chromeHandleMat, false, false);
      addBox(0.028, 0.16, 0.035, x + w * 0.14, kickH + bodyH * 0.42, hz, chromeHandleMat, false, false);
    }
  };

  // Helper: Low-poly Roadside Tree (100% batched!)
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#6b4d38', roughness: 0.9 });
  const treeLeafMat = new THREE.MeshStandardMaterial({ color: '#5ca058', roughness: 0.8 });
  const treeLeafDarkMat = new THREE.MeshStandardMaterial({ color: '#498849', roughness: 0.82 });
  const addRoadsideTree = (x: number, z: number, scale = 1) => {
    addCyl(0.34 * scale, 1.35 * scale, x, 0.675 * scale, z, treeTrunkMat, true, false, 'low');
    const blobs: Array<[number, number, number, number, boolean]> = [
      [0, 1.8, 0, 1.7, false],
      [-0.5, 1.55, 0.25, 1.15, true],
      [0.52, 1.58, -0.2, 1.2, false],
      [0.12, 2.25, 0.12, 1.04, true],
    ];
    for (const [bx, by, bz, dia, dark] of blobs) {
      batch.add(
        UNIT_SPHERE_10,
        dark ? treeLeafDarkMat : treeLeafMat,
        x + bx * scale,
        by * scale,
        z + bz * scale,
        dia * scale,
        dia * scale,
        dia * scale,
        true,
        false,
      );
    }
  };

  // Helper: Low-poly Roadside Car (shared glass & wheels batched!)
  const carGlassMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.16, metalness: 0.4 });
  const carWheelMat = new THREE.MeshStandardMaterial({ color: '#1f2329', roughness: 0.85 });
  const tmpParent = new THREE.Object3D();
  const tmpChild = new THREE.Object3D();
  const tmpWorld = new THREE.Matrix4();
  const addCarPart = (
    px: number,
    pz: number,
    rotY: number,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
    castShadow: boolean,
    lrz = 0,
  ) => {
    tmpParent.position.set(px, 0, pz);
    tmpParent.rotation.set(0, rotY, 0);
    tmpParent.scale.set(1, 1, 1);
    tmpParent.updateMatrix();
    tmpChild.position.set(lx, ly, lz);
    tmpChild.rotation.set(0, 0, lrz);
    tmpChild.scale.set(sx, sy, sz);
    tmpChild.updateMatrix();
    tmpWorld.multiplyMatrices(tmpParent.matrix, tmpChild.matrix);
    batch.addMatrix(geo, mat, tmpWorld, castShadow, false);
  };

  const addLowPolyCar = (x: number, z: number, rotY: number, color: string, isKeiVan = false) => {
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.22 });
    const len = isKeiVan ? 2.55 : 2.9;
    const w = isKeiVan ? 1.25 : 1.38;
    addCarPart(x, z, rotY, UNIT_BOX, bodyMat, 0, 0.46, 0, w, 0.56, len, true);
    addCarPart(
      x,
      z,
      rotY,
      UNIT_BOX,
      bodyMat,
      0,
      isKeiVan ? 1.02 : 0.94,
      -0.08,
      w - 0.1,
      isKeiVan ? 0.62 : 0.48,
      isKeiVan ? len * 0.78 : len * 0.52,
      true,
    );
    addCarPart(
      x,
      z,
      rotY,
      UNIT_BOX,
      carGlassMat,
      0,
      isKeiVan ? 1.02 : 0.94,
      -0.08,
      w - 0.04,
      isKeiVan ? 0.44 : 0.34,
      isKeiVan ? len * 0.72 : len * 0.48,
      false,
    );
    for (const [wx, wz] of [
      [-w / 2, len * 0.3],
      [w / 2, len * 0.3],
      [-w / 2, -len * 0.3],
      [w / 2, -len * 0.3],
    ]) {
      addCarPart(x, z, rotY, UNIT_CYL_10, carWheelMat, wx, 0.24, wz, 0.48, 0.18, 0.48, false, Math.PI / 2);
    }
  };

  // Helper: Terrazzo Stool (batched!)
  const addTerrazzoStool = (x: number, z: number, height = 0.46) => {
    addFakeAo(x, z, 0.7, 0.7);
    addCyl(0.4, 0.08, x, 0.04, z, blackCushionMat, false, false, 'mid');
    addCyl(0.46, height - 0.14, x, 0.08 + (height - 0.14) / 2, z, terrazzoMat, true, true, 'high');
    addCyl(0.46, 0.07, x, height - 0.03, z, blackCushionMat, false, true, 'high');
  };

  // Helper: Pink-Leg Camel High Stool (batched!)
  const addPinkCamelStool = (x: number, z: number) => {
    addFakeAo(x, z, 0.56, 0.56);
    addCyl(0.34, 0.04, x, 0.02, z, pinkLegMat, false, false, 'mid');
    addCyl(0.07, 0.62, x, 0.32, z, pinkLegMat, true, false, 'low');
    addCyl(0.44, 0.09, x, 0.65, z, camelLeatherMat, true, true, 'high');
  };

  // Helper: Rounded Camel Faux-Leather Armchair (100% batched!)
  const addCamelArmchair = (x: number, z: number, rotY: number) => {
    addFakeAo(x, z, 0.74, 0.74);
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const putBox = (w: number, h: number, d: number, lx: number, ly: number, lz: number, cast: boolean) => {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      addBox(w, h, d, wx, ly, wz, camelLeatherMat, cast, true, 0, rotY, 0);
    };
    for (const [lx, lz] of [
      [-0.19, -0.19],
      [0.19, -0.19],
      [-0.19, 0.19],
      [0.19, 0.19],
    ]) {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      addCyl(0.044, 0.38, wx, 0.19, wz, darkSteelMat, false, false, 'low');
    }
    putBox(0.48, 0.11, 0.46, 0, 0.41, 0, true);
    putBox(0.48, 0.32, 0.1, 0, 0.59, -0.19, true);
    putBox(0.09, 0.24, 0.42, -0.2, 0.55, 0, false);
    putBox(0.09, 0.24, 0.42, 0.2, 0.55, 0, false);
  };

  // Helper: Mint-Green Cylindrical Pendant Cluster
  const addMintPendants = (x: number, z: number, count: number, spacing: number, alongZ: boolean) => {
    const half = ((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const off = -half + i * spacing;
      const px = alongZ ? x : x + off;
      const pz = alongZ ? z + off : z;
      addCyl(0.13, 0.28, px, 2.38, pz, mintPendantMat, false, false, 'mid');
      addCyl(0.02, 0.45, px, 2.74, pz, darkCharcoalMat, false, false, 'low');
    }
  };

  // Helper: Realistic Toy-Style Ingredients inside Stainless Hotel Pans (食材バット枠) on 作り台!
  const addAssemblyIngredients = (sx: number, sy: number, sz: number) => {
    const panX = sx - 0.36;
    const panOffsets = [-0.54, -0.18, 0.18, 0.54];
    const panW = 0.34;
    const panD = 0.31;
    const rimH = 0.085;

    panOffsets.forEach((dz, idx) => {
      const pz = sz + dz;
      addBox(panW, 0.03, panD, panX, sy + 0.015, pz, darkSteelMat, false, true);
      addBox(panW + 0.03, rimH, 0.025, panX, sy + rimH / 2, pz - panD / 2, steelMat, false, false);
      addBox(panW + 0.03, rimH, 0.025, panX, sy + rimH / 2, pz + panD / 2, steelMat, false, false);
      addBox(0.025, rimH, panD, panX - panW / 2, sy + rimH / 2, pz, steelMat, false, false);
      addBox(0.025, rimH, panD, panX + panW / 2, sy + rimH / 2, pz, steelMat, false, false);

      if (idx === 0) {
        // Pan 0: Golden Sesame Burger Buns
        for (const [bx, by, bz] of [
          [panX - 0.05, sy + 0.035, pz - 0.02],
          [panX + 0.055, sy + 0.05, pz + 0.025],
        ]) {
          addCyl(0.19, 0.04, bx, by + 0.018, bz, bunMat, false, false, 'mid');
          batch.add(UNIT_DOME_10, bunMat, bx, by + 0.035, bz, 0.2, 0.15, 0.2, false, false);
          for (const [ox, oy, oz] of [
            [0.03, 0.095, 0.02],
            [-0.035, 0.092, 0.01],
            [0.005, 0.102, -0.03],
            [-0.02, 0.09, -0.025],
          ]) {
            batch.add(UNIT_SPHERE_10, sesameMat, bx + ox, by + oy, bz + oz, 0.018, 0.012, 0.014, false, false);
          }
        }
      } else if (idx === 1) {
        // Pan 1: Layered Ruffled Green Lettuce
        const leaves: Array<[number, number, number, number, number, boolean]> = [
          [-0.05, 0.05, -0.04, 0.25, 0.25, false],
          [0.04, 0.072, 0.03, -0.22, 0.85, true],
          [-0.01, 0.095, 0.01, 0.18, 1.55, false],
          [0.03, 0.105, -0.04, -0.15, 2.3, true],
        ];
        for (const [ox, oy, oz, tilt, yaw, light] of leaves) {
          batch.add(
            UNIT_CYL_8,
            light ? lettuceLightMat : lettuceMat,
            panX + ox,
            sy + oy,
            pz + oz,
            0.22,
            0.022,
            0.18,
            false,
            false,
            tilt,
            yaw,
            tilt * 0.7,
          );
        }
      } else if (idx === 2) {
        // Pan 2: Round Tomato Slices with Juicy Cross-Section Texture
        const slices: Array<[number, number, number, number]> = [
          [-0.04, 0.048, -0.03, 0.06],
          [0.04, 0.068, 0.03, -0.12],
          [-0.01, 0.092, 0.01, 0.08],
        ];
        for (const [ox, oy, oz, tilt] of slices) {
          addCyl(0.19, 0.026, panX + ox, sy + oy, pz + oz, tomatoMatArray, false, false, 'high', tilt, ox * 8, -tilt * 0.6);
        }
      } else {
        // Pan 3: Offset Stacked Golden Cheddar Cheese Slices
        const slices: Array<[number, number, number, number]> = [
          [-0.02, 0.042, -0.01, 0.15],
          [0.02, 0.06, 0.01, -0.22],
          [-0.01, 0.078, 0.02, 0.34],
          [0.015, 0.096, -0.015, -0.12],
        ];
        for (const [ox, oy, oz, rotY] of slices) {
          addBox(0.21, 0.016, 0.21, panX + ox, sy + oy, pz + oz, cheeseMat, false, false, 0, rotY, 0);
        }
      }
    });

    // Warm honey-oak cutting board + little stainless spatula prop
    addBox(0.68, 0.045, 1.24, sx + 0.16, sy + 0.02, sz, cuttingBoardMat, false, true);
    addBox(0.12, 0.012, 0.16, sx + 0.3, sy + 0.048, sz + 0.42, chromeHandleMat, false, false);
    addBox(0.035, 0.022, 0.18, sx + 0.3, sy + 0.055, sz + 0.56, darkCharcoalMat, false, false);
  };

  // === 1. ROADSIDE EXTERIOR: PARKING LOT, CARS, DRIVE-THRU LANE & TREES ===
  const meadowMat = new THREE.MeshStandardMaterial({ color: '#9ec47d', roughness: 0.94 });
  batch.add(UNIT_PLANE, meadowMat, STORE_WIDTH / 2, -0.09, STORE_HEIGHT / 2, 76, 56, 1, false, true, -Math.PI / 2);

  const parkingMat = new THREE.MeshStandardMaterial({ map: createParkingLotTexture(), roughness: 0.88 });
  batch.add(UNIT_PLANE, parkingMat, STORE_WIDTH / 2 + 1, -0.03, -4.6, 34, 8.8, 1, false, true, -Math.PI / 2);
  batch.add(UNIT_PLANE, parkingMat, STORE_WIDTH + 4.4, -0.03, STORE_HEIGHT / 2 - 1, 8.5, 22, 1, false, true, -Math.PI / 2);

  const driveThruMat = new THREE.MeshStandardMaterial({ map: createDriveThruLaneTexture(), roughness: 0.88 });
  batch.add(UNIT_PLANE, driveThruMat, -2.6, -0.025, 6.2, 4.8, 22, 1, false, true, -Math.PI / 2);

  addBox(0.16, 2.0, 0.16, -5.2, 1.0, 9.5, darkSteelMat, true, false);
  const dtSignMat = new THREE.MeshStandardMaterial({
    map: createSignTexture('DRIVE THRU 🍔', '#272a30', '#fef08a', '#f2c324', 384, 128),
    roughness: 0.45,
  });
  addBox(0.14, 0.78, 1.9, -5.2, 1.85, 9.5, dtSignMat, true, false);

  addLowPolyCar(8.4, -3.1, Math.PI, '#f4f5f7', true);
  addLowPolyCar(13.2, -3.2, Math.PI + 0.04, '#c83e3b', false);
  addLowPolyCar(18.6, -3.1, Math.PI - 0.05, '#cbd5e1', false);
  addLowPolyCar(STORE_WIDTH + 3.4, 2.1, -Math.PI / 2, '#3b5170', true);
  addLowPolyCar(-2.5, 5.9, 0, '#f3ebd8', false);

  addRoadsideTree(4.6, -2.5, 0.95);
  addRoadsideTree(16.0, -2.4, 1.0);
  addRoadsideTree(21.6, -2.5, 0.9);
  addRoadsideTree(-5.4, 2.0, 0.95);
  addRoadsideTree(-5.4, 13.5, 0.9);
  addRoadsideTree(STORE_WIDTH + 3.2, 10.6, 0.95);

  // === 2. INTERIOR FLOORS ===
  addBox(STORE_WIDTH + 0.4, 0.16, STORE_HEIGHT + 0.4, STORE_WIDTH / 2, -0.09, STORE_HEIGHT / 2, darkCharcoalMat, false, true);

  const hallFloorMat = new THREE.MeshStandardMaterial({ map: createHallFloorTexture(11, 7.5), roughness: 0.62 });
  batch.add(UNIT_PLANE, hallFloorMat, STORE_WIDTH / 2, 0.0, STORE_HEIGHT / 2, STORE_WIDTH, STORE_HEIGHT, 1, false, true, -Math.PI / 2);

  const kitchenFloorMat = new THREE.MeshStandardMaterial({ map: createKitchenFloorTexture(8, 5), roughness: 0.7 });
  batch.add(UNIT_PLANE, kitchenFloorMat, 8.55, 0.004, 9.95, 17.1, 10.1, 1, false, true, -Math.PI / 2);

  const drinkFloorMat = new THREE.MeshStandardMaterial({ map: createKitchenFloorTexture(2, 1), roughness: 0.7 });
  batch.add(UNIT_PLANE, drinkFloorMat, 1.725, 0.005, 3.85, 3.45, 2.3, 1, false, true, -Math.PI / 2);

  const restroomFloorMat = new THREE.MeshStandardMaterial({ map: createRestroomFloorTexture(), roughness: 0.65 });
  batch.add(UNIT_PLANE, restroomFloorMat, 19.55, 0.005, 12.85, 4.9, 4.3, 1, false, true, -Math.PI / 2);

  // === 3. EXTERIOR WALLS, GLASS WINDOWS, VESTIBULES & WALL BASEBOARDS (巾木) ===
  addBox(0.6, 2.55, 0.28, 0.3, 1.275, 0, darkCharcoalMat);
  addBox(0.5, 2.55, 0.28, 3.25, 1.275, 0, darkCharcoalMat);
  addBox(2.4, 0.35, 0.28, 1.8, 2.38, 0, darkCharcoalMat);
  addBox(0.55, 2.15, 0.06, 0.88, 1.08, 0, glassMat, false, false);
  addBox(0.55, 2.15, 0.06, 2.72, 1.08, 0, glassMat, false, false);
  addBox(1.8, 0.025, 1.2, 1.7, 0.014, 1.2, darkCharcoalMat, false, true);

  // NW Vestibule
  addBox(3.4, 0.85, 0.14, 1.7, 0.425, 2.65, lightWoodMat);
  addBox(3.42, 0.12, 0.18, 1.7, 0.06, 2.65, darkCharcoalMat, false, true);
  addBox(3.3, 1.2, 0.06, 1.7, 1.45, 2.65, glassMat, false, false);
  addBox(0.14, 2.35, 0.72, 3.4, 1.175, 0.36, lightWoodMat);
  addBox(0.18, 0.12, 0.76, 3.4, 0.06, 0.36, darkCharcoalMat, false, true);
  addBox(0.14, 0.85, 0.55, 3.4, 0.425, 2.4, lightWoodMat);
  addBox(0.18, 0.12, 0.58, 3.4, 0.06, 2.4, darkCharcoalMat, false, true);

  for (const px of [3.55, 6.1, 11.4, 16.05, 21.85]) {
    addBox(0.36, 2.55, 0.32, px, 1.275, 0, warmWoodPillarMat);
    addBox(0.42, 0.15, 0.38, px, 0.075, 0, darkCharcoalMat, false, true);
  }
  addBox(18.5, 0.28, 0.26, 12.75, 0.14, 0, wallCreamMat);
  addBox(18.5, 0.13, 0.32, 12.75, 0.065, 0.03, darkCharcoalMat, false, true);
  addBox(18.6, 0.32, 0.34, 12.75, 2.42, 0, darkCharcoalMat);
  addBox(18.2, 1.98, 0.06, 12.75, 1.27, 0, glassMat, false, false);

  // West Wall + Drive-Thru Sliding Window + Baseboards
  addBox(0.28, 2.35, 4.9, 0, 1.175, 2.45, wallCreamMat);
  addBox(0.34, 0.14, 4.9, 0.03, 0.07, 2.45, darkCharcoalMat, false, true);
  addBox(0.3, 0.82, 2.0, 0, 0.41, 5.9, darkCharcoalMat);
  addBox(0.3, 0.4, 2.0, 0, 2.15, 5.9, darkCharcoalMat);
  addBox(0.08, 1.15, 1.9, 0, 1.4, 5.9, glassMat, false, false);
  addBox(1.35, 0.14, 2.6, -0.7, 2.1, 5.9, darkCharcoalMat);
  const dtWindowSign = new THREE.MeshStandardMaterial({
    map: createSignTexture('受けとり窓口', '#f2c324', '#272a30', '#ffffff', 256, 72),
    roughness: 0.45,
  });
  addBox(0.08, 0.34, 1.7, -1.36, 2.1, 5.9, dtWindowSign, false, false);
  addBox(0.28, 1.95, 5.2, 0, 0.975, 9.5, wallCreamMat);
  addBox(0.34, 0.14, 5.2, 0.03, 0.07, 9.5, darkCharcoalMat, false, true);
  addBox(0.28, 0.72, 2.9, 0, 0.36, 13.55, wallCreamMat);

  // East Wall + East Vestibule + Orange Pop Wall Art + Baseboards
  addBox(0.28, 0.3, 4.0, STORE_WIDTH, 0.15, 2.0, wallCreamMat);
  addBox(0.34, 0.14, 4.0, STORE_WIDTH - 0.03, 0.07, 2.0, darkCharcoalMat, false, true);
  addBox(0.28, 0.32, 4.0, STORE_WIDTH, 2.38, 2.0, darkCharcoalMat);
  addBox(0.06, 1.92, 3.8, STORE_WIDTH, 1.26, 2.0, glassMat, false, false);

  addBox(3.2, 0.85, 0.16, 20.4, 0.425, 4.15, lightWoodMat);
  addBox(3.22, 0.12, 0.2, 20.4, 0.06, 4.15, darkCharcoalMat, false, true);
  addBox(3.1, 1.15, 0.06, 20.4, 1.42, 4.15, glassMat, false, false);
  addBox(3.2, 0.85, 0.16, 20.4, 0.425, 7.25, lightWoodMat);
  addBox(3.22, 0.12, 0.2, 20.4, 0.06, 7.25, darkCharcoalMat, false, true);
  addBox(3.1, 1.15, 0.06, 20.4, 1.42, 7.25, glassMat, false, false);
  addBox(1.4, 0.025, 1.8, 20.4, 0.014, 5.7, darkCharcoalMat, false, true);

  addBox(0.28, 2.15, 3.5, STORE_WIDTH, 1.075, 9.0, wallCreamMat);
  addBox(0.34, 0.14, 3.5, STORE_WIDTH - 0.03, 0.07, 9.0, darkCharcoalMat, false, true);
  addBox(0.08, 1.28, 3.1, STORE_WIDTH - 0.16, 1.32, 9.0, orangeArtMat, false, false);
  addBox(0.28, 0.85, 4.3, STORE_WIDTH, 0.425, 12.85, wallCreamMat);

  // South Exterior Wall (Cutaway Height 0.42)
  addBox(9.1, 0.42, 0.28, 4.55, 0.21, STORE_HEIGHT, darkCharcoalMat);
  addBox(10.7, 0.42, 0.28, 16.65, 0.21, STORE_HEIGHT, darkCharcoalMat);
  addBox(2.2, 0.06, 0.34, 10.2, 0.03, STORE_HEIGHT, steelMat, false, true);

  // === 4. STRUCTURAL LIGHT-WOOD COLUMN & MINT PENDANT LIGHTS ===
  addFakeAo(16.18, 2.18, 1.0, 1.0);
  addBox(0.54, 2.55, 0.54, 16.18, 1.275, 2.18, warmWoodPillarMat);
  addBox(0.58, 0.16, 0.58, 16.18, 0.08, 2.18, darkCharcoalMat, false, true);

  addMintPendants(7.8, 0.55, 3, 0.9, false);
  addMintPendants(18.5, 0.55, 3, 0.85, false);
  addMintPendants(16.18, 3.15, 3, 0.38, true);

  // === 5. CENTER L-SHAPED TWO-TONE MAIN COUNTER & LIVING PROPS ===
  addFakeAo(8.05, 4.85, 7.1, 1.48);
  addBox(6.42, 0.14, 0.82, 8.05, 0.07, 4.85, darkCharcoalMat, false, true);
  addBox(6.5, 0.68, 0.9, 8.05, 0.48, 4.85, pureWhiteMat, true, true);
  addBox(6.66, 0.085, 1.04, 8.05, 0.86, 4.85, pureWhiteMat, true, true);
  addBox(0.03, 0.68, 0.93, 7.15, 0.48, 4.85, kickboardMat, false, false);
  addBox(0.03, 0.68, 0.93, 9.25, 0.48, 4.85, kickboardMat, false, false);

  addBox(0.42, 1.56, 0.52, 4.72, 0.78, 4.85, yellowPopMat);
  addBox(0.46, 0.14, 0.56, 4.72, 0.07, 4.85, darkCharcoalMat, false, true);
  addBox(0.36, 1.56, 0.5, 11.32, 0.78, 4.85, yellowPopMat);
  addBox(0.4, 0.14, 0.54, 11.32, 0.07, 4.85, darkCharcoalMat, false, true);

  addBox(6.2, 0.16, 0.18, 8.05, 0.96, 4.46, charcoalTileMat, false, false);
  addBox(6.05, 0.34, 0.06, 8.05, 1.07, 4.46, menuBoardMaterial, false, false, -0.62, 0, 0);

  addBox(7.6, 0.94, 0.16, 9.6, 2.74, 0.14, charcoalTileMat, false, false);
  addBox(7.2, 0.78, 0.08, 9.6, 2.74, 0.24, menuBoardMaterial, false, false, 0.18, 0, 0);
  addBox(0.28, 0.85, 0.9, 11.2, 0.425, 4.85, charcoalTileMat);

  // Counter-edge lifestyle props (napkin dispenser, straw caddy, stacked red trays)
  addBox(0.22, 0.26, 0.14, 5.2, 1.03, 4.86, chromeHandleMat, false, false);
  addBox(0.16, 0.18, 0.155, 5.2, 1.04, 4.86, pureWhiteMat, false, false);
  addBox(0.2, 0.12, 0.18, 5.5, 0.96, 4.92, darkCharcoalMat, false, false);
  addCyl(0.04, 0.16, 5.46, 1.04, 4.92, redAccentMat, false, false, 'low');
  addCyl(0.04, 0.15, 5.53, 1.03, 4.92, yellowPropMat, false, false, 'low');
  for (let t = 0; t < 3; t++) {
    addBox(0.56, 0.025, 0.38, 10.92, 0.918 + t * 0.028, 5.02, redAccentMat, false, false);
  }

  // Right L-Shaped Neko Café Pickup Counter
  addFakeAo(13.78, 4.85, 5.2, 1.48);
  addFakeAo(15.65, 6.0, 1.45, 2.0);
  addBox(4.58, 0.14, 0.82, 13.78, 0.07, 4.85, darkCharcoalMat, false, true);
  addBox(4.65, 0.68, 0.9, 13.78, 0.48, 4.85, terracottaTileMat, true, true);
  addBox(4.78, 0.085, 1.04, 13.78, 0.86, 4.85, pureWhiteMat, true, true);

  addBox(0.82, 0.14, 1.42, 15.65, 0.07, 6.0, darkCharcoalMat, false, true);
  addBox(0.88, 0.68, 1.48, 15.65, 0.48, 6.0, terracottaTileMat, true, true);
  addBox(1.0, 0.085, 1.58, 15.65, 0.86, 6.0, pureWhiteMat, true, true);

  addBox(1.95, 0.46, 0.09, 13.85, 1.12, 4.44, nekoPanelMat);
  addBox(1.75, 0.44, 0.1, 15.15, 1.12, 6.72, nekoCanopyMat);

  // Mini Café Pastry Glass Showcase at corner
  addBox(0.56, 0.06, 0.46, 15.65, 0.93, 4.85, darkCharcoalMat, false, false);
  addBox(0.54, 0.34, 0.44, 15.65, 1.13, 4.85, pastryDomeGlassMat, false, false);
  addCyl(0.13, 0.1, 15.53, 1.01, 4.84, bunMat, false, false, 'mid');
  addCyl(0.13, 0.1, 15.74, 1.01, 4.86, camelLeatherMat, false, false, 'mid');

  // Upright Round Hanging "Neko Café" Sign
  addCyl(0.72, 0.08, 16.72, 2.25, 2.18, darkCharcoalMat, false, false, 'high', Math.PI / 2);
  addBox(0.28, 0.06, 0.06, 16.36, 2.25, 2.18, darkCharcoalMat, false, false);
  const roundGeo = new THREE.CircleGeometry(0.33, 18);
  const roundFront = new THREE.Mesh(roundGeo, nekoPanelMat);
  roundFront.position.set(16.72, 2.25, 2.225);
  root.add(roundFront);
  const roundBack = new THREE.Mesh(roundGeo, nekoPanelMat);
  roundBack.rotation.y = Math.PI;
  roundBack.position.set(16.72, 2.25, 2.135);
  root.add(roundBack);

  // === 6. FOUR PHOTO-AUTHENTIC DINING FURNITURE ZONES ===
  // Type 4A: North 10-Seat Window Counter + Terrazzo Stools
  addFakeAo(10.9, 0.68, 9.6, 0.95);
  addBox(9.4, 0.08, 0.68, 10.9, 0.76, 0.68, lightWoodMat);
  for (const legX of [6.6, 9.5, 12.4, 15.2]) {
    addBox(0.08, 0.74, 0.08, legX, 0.37, 0.68, darkCharcoalMat, false, false);
  }
  for (let i = 0; i < 9; i++) {
    addTerrazzoStool(6.65 + i * 1.02, 1.15, 0.46);
  }

  // Type 4B: North-East 4-Seat Window Counter + East Wall Seat
  addFakeAo(19.0, 0.68, 4.8, 0.95);
  addBox(4.6, 0.08, 0.68, 19.0, 0.76, 0.68, lightWoodMat);
  addBox(0.08, 0.74, 0.08, 17.2, 0.37, 0.68, darkCharcoalMat, false, false);
  addBox(0.08, 0.74, 0.08, 20.8, 0.37, 0.68, darkCharcoalMat, false, false);
  for (let i = 0; i < 4; i++) {
    addTerrazzoStool(17.25 + i * 1.12, 1.15, 0.46);
  }
  addFakeAo(21.15, 2.55, 0.9, 2.0);
  addBox(0.62, 0.08, 1.75, 21.15, 0.74, 2.55, lightWoodMat);
  addCamelArmchair(20.6, 2.15, Math.PI / 2);
  addCamelArmchair(20.6, 2.95, Math.PI / 2);

  // Type 2: Long Speckled-Stone High Counter Table + Camel & Pastel-Pink High Stools
  addFakeAo(10.6, 2.08, 4.1, 1.25);
  addBox(3.15, 0.08, 0.68, 10.6, 0.96, 2.08, speckledTopMat);
  addCyl(0.68, 0.08, 9.02, 0.96, 2.08, speckledTopMat, true, true, 'high');
  addCyl(0.68, 0.08, 12.18, 0.96, 2.08, speckledTopMat, true, true, 'high');
  for (const lx of [9.35, 10.6, 11.85]) {
    addBox(0.06, 0.94, 0.06, lx, 0.47, 1.84, darkSteelMat, false, false);
    addBox(0.06, 0.94, 0.06, lx, 0.47, 2.32, darkSteelMat, false, false);
  }
  for (const sx of [9.45, 10.22, 10.98, 11.75]) {
    addPinkCamelStool(sx, 2.68);
    addPinkCamelStool(sx, 1.54);
  }

  // Type 3: Light Wood Tables + Camel Armchairs & Ribbed Bench Sofa
  addFakeAo(13.75, 2.05, 1.9, 1.2);
  addBox(1.55, 0.08, 0.78, 13.75, 0.72, 2.05, lightWoodMat);
  addBox(0.1, 0.7, 0.1, 13.3, 0.35, 2.05, darkSteelMat, false, false);
  addBox(0.1, 0.7, 0.1, 14.2, 0.35, 2.05, darkSteelMat, false, false);
  addFakeAo(13.75, 1.44, 1.8, 0.75);
  addBox(1.58, 0.14, 0.44, 13.75, 0.4, 1.48, camelLeatherMat);
  for (let rib = 0; rib < 3; rib++) {
    addCyl(0.12, 1.56, 13.75, 0.54 + rib * 0.11, 1.3, camelLeatherMat, false, false, 'mid', 0, 0, Math.PI / 2);
  }
  addCamelArmchair(13.35, 2.68, Math.PI);
  addCamelArmchair(14.15, 2.68, Math.PI);

  // NW Cozy Table (seat_6)
  addFakeAo(5.1, 2.15, 1.3, 1.1);
  addBox(0.95, 0.08, 0.72, 5.1, 0.72, 2.15, lightWoodMat);
  addBox(0.1, 0.7, 0.1, 5.1, 0.35, 2.15, darkSteelMat, false, false);
  addCamelArmchair(5.1, 1.58, 0);
  addCamelArmchair(5.1, 2.74, Math.PI);

  // Type 1: East-South Red-Leg Rounded Wood Long Table + Terrazzo Stools
  addFakeAo(20.0, 8.95, 1.55, 3.25);
  addBox(1.05, 0.08, 1.95, 20.0, 0.72, 8.95, lightWoodMat);
  addCyl(1.05, 0.08, 20.0, 0.72, 7.98, lightWoodMat, true, true, 'high');
  addCyl(1.05, 0.08, 20.0, 0.72, 9.92, lightWoodMat, true, true, 'high');
  for (const [lx, lz] of [
    [19.62, 8.15],
    [20.38, 8.15],
    [19.62, 9.75],
    [20.38, 9.75],
  ]) {
    addCyl(0.064, 0.7, lx, 0.35, lz, redAccentMat, false, false, 'low');
  }
  addBox(0.76, 0.04, 0.04, 20.0, 0.16, 8.15, redAccentMat, false, false);
  addBox(0.76, 0.04, 0.04, 20.0, 0.16, 9.75, redAccentMat, false, false);
  for (const sz of [8.2, 8.95, 9.7]) {
    addTerrazzoStool(19.22, sz, 0.45);
    addTerrazzoStool(20.78, sz, 0.45);
  }

  // === 7. KITCHEN PARTITIONS, BACKROOM & UPGRADED TOY-STYLE STATIONS ===
  addBox(0.14, 0.85, 1.65, 3.45, 0.425, 3.65, lightWoodMat);
  addBox(0.18, 0.12, 1.68, 3.45, 0.06, 3.65, darkCharcoalMat, false, true);

  addBox(3.55, 0.56, 0.14, 9.35, 0.28, 7.32, charcoalTileMat);
  addBox(3.55, 0.56, 0.14, 9.35, 0.28, 11.05, darkCharcoalMat);
  addBox(0.14, 0.85, 3.7, 9.55, 0.425, 9.18, wallCreamMat);
  addBox(0.18, 0.12, 3.7, 9.55, 0.06, 9.18, darkCharcoalMat, false, true);
  addBox(0.14, 0.85, 3.7, 11.1, 0.425, 9.18, wallCreamMat);
  addBox(0.18, 0.12, 3.7, 11.1, 0.06, 9.18, darkCharcoalMat, false, true);

  // そうじどうぐ
  addBox(0.42, 0.42, 0.42, 10.3, 0.21, 8.4, yellowPropMat, false, true);
  addCyl(0.05, 1.05, 10.35, 0.65, 8.45, lightWoodMat, false, false, 'low', 0, 0, 0.18);
  addBox(0.36, 0.52, 0.12, 10.35, 0.26, 9.8, yellowPropMat, false, true);

  // 南西 れいぞうこ
  addFakeAo(4.25, 13.45, 8.1, 2.85);
  addBox(7.65, 0.1, 2.45, 4.25, 0.05, 13.45, kickboardMat, false, true);
  addBox(7.75, 0.5, 2.55, 4.25, 0.35, 13.45, cabinetBodyMat, true, true);
  addBox(7.84, 0.06, 2.62, 4.25, 0.63, 13.45, stainlessTopMat, true, true);
  const fridgeSign = new THREE.MeshStandardMaterial({
    map: createSignTexture('❄️ れいぞうこ', '#2563eb', '#ffffff', '#dbeafe', 256, 80),
    roughness: 0.35,
  });
  addBox(1.35, 0.44, 0.08, 2.95, 0.34, 12.14, fridgeSign, false, false);
  batch.add(UNIT_PLANE, fridgeSign, 2.95, 0.67, 12.85, 2.1, 0.68, 1, false, false, -Math.PI / 2);
  addBox(1.35, 0.44, 0.08, 5.2, 0.34, 12.14, steelMat, false, false);
  addBox(0.04, 0.24, 0.04, 3.45, 0.38, 12.08, chromeHandleMat, false, false);
  addBox(0.04, 0.24, 0.04, 4.72, 0.38, 12.08, chromeHandleMat, false, false);

  // 中央右バックヤード
  addBox(4.65, 0.56, 0.14, 14.55, 0.28, 7.36, darkCharcoalMat);
  addBox(4.65, 0.56, 0.14, 14.55, 0.28, 10.68, wallCreamMat);
  addBox(4.65, 0.12, 0.18, 14.55, 0.06, 10.68, darkCharcoalMat, false, true);
  addBox(0.14, 0.85, 7.4, 12.25, 0.425, 11.05, wallCreamMat);
  addBox(0.18, 0.12, 7.4, 12.25, 0.06, 11.05, darkCharcoalMat, false, true);
  addBox(0.14, 0.85, 7.4, 16.9, 0.425, 11.05, wallCreamMat);
  addBox(0.18, 0.12, 7.4, 16.9, 0.06, 11.05, darkCharcoalMat, false, true);

  addKitchenCabinet(1.3, 0.9, 13.4, 8.15, 'south', 0.74);
  for (const [bx, bz] of [
    [13.15, 7.95],
    [13.65, 7.95],
    [13.15, 8.35],
    [13.65, 8.35],
  ]) {
    addCyl(0.28, 0.04, bx, 0.76, bz, darkSteelMat, false, false, 'mid');
  }
  addKitchenCabinet(1.25, 0.85, 15.65, 8.15, 'south', 0.74);
  addBox(2.8, 0.68, 0.72, 14.55, 0.34, 9.8, lightWoodMat);
  addBox(1.8, 0.62, 0.5, 15.5, 0.31, 11.2, steelMat, false, true);
  addBox(1.6, 0.6, 0.75, 15.6, 0.3, 13.9, lightWoodMat, false, true);

  // 南東トイレ装飾
  addBox(4.75, 0.56, 0.14, 19.6, 0.28, 10.7, wallCreamMat);
  addBox(0.14, 0.85, 4.1, 19.05, 0.425, 12.8, wallCreamMat);
  addBox(0.14, 0.7, 2.4, 20.45, 0.35, 13.55, wallCreamMat);
  addBox(1.25, 0.62, 0.55, 18.1, 0.31, 14.3, pureWhiteMat, false, true);
  addBox(0.42, 0.44, 0.56, 19.75, 0.22, 14.1, pureWhiteMat, false, true);
  addBox(0.42, 0.44, 0.56, 21.15, 0.22, 14.1, pureWhiteMat, false, true);

  // === BUILD ALL UPGRADED INTERACTIVE STATIONS ===
  const stations = createInitialStations();
  for (const s of stations) {
    const anchor = new THREE.Group();
    anchor.position.set(s.x, 0.9, s.z);
    root.add(anchor);
    stationAnchors.set(s.id, anchor);

    if (s.kind === 'drink_cola' || s.kind === 'drink_mikan' || s.kind === 'drink_special') {
      addKitchenCabinet(1.04, 0.9, s.x, s.z, 'east', 0.84);
      addBox(0.52, 0.68, 0.7, s.x - 0.18, 1.18, s.z, darkSteelMat, true, false);
      const hdrMat =
        s.kind === 'drink_cola'
          ? drinkColaHeaderMat
          : s.kind === 'drink_mikan'
            ? drinkMikanHeaderMat
            : drinkSpecialHeaderMat;
      addBox(0.08, 0.3, 0.62, s.x + 0.1, 1.32, s.z, hdrMat, false, false);
      addBox(0.06, 0.07, 0.12, s.x + 0.11, 1.1, s.z - 0.13, redAccentMat, false, false);
      addBox(0.06, 0.07, 0.12, s.x + 0.11, 1.1, s.z + 0.13, yellowPropMat, false, false);
      addCyl(0.055, 0.12, s.x + 0.18, 1.08, s.z - 0.12, darkCharcoalMat, false, false, 'low');
      addCyl(0.055, 0.12, s.x + 0.18, 1.08, s.z + 0.12, darkCharcoalMat, false, false, 'low');
      addBox(0.32, 0.04, 0.64, s.x + 0.24, 0.86, s.z, dripTrayMat, false, true);
      anchor.position.set(s.x + 0.24, 0.885, s.z);
    } else if (s.kind === 'fryer') {
      addKitchenCabinet(1.14, 1.44, s.x, s.z, 'east', 0.86);
      const vatY = 0.88;
      addBox(0.82, 0.07, 0.06, s.x, vatY, s.z - 0.54, steelMat, false, false);
      addBox(0.82, 0.07, 0.06, s.x, vatY, s.z + 0.54, steelMat, false, false);
      addBox(0.06, 0.07, 1.12, s.x - 0.38, vatY, s.z, steelMat, false, false);
      addBox(0.06, 0.07, 1.12, s.x + 0.38, vatY, s.z, steelMat, false, false);
      addBox(0.72, 0.04, 1.02, s.x, 0.875, s.z, fryerOilMat, false, false);
      for (const bz of [s.z - 0.22, s.z + 0.22]) {
        addBox(0.28, 0.025, 0.03, s.x + 0.36, 0.96, bz, chromeHandleMat, false, false, 0, 0, 0.32);
        addBox(0.14, 0.045, 0.052, s.x + 0.5, 1.005, bz, redAccentMat, false, false, 0, 0, 0.32);
      }
      addBox(0.05, 0.2, 0.98, s.x + 0.59, 0.7, s.z, fryerPanelMat, false, false);
      if (s.index === 0) {
        addCyl(0.045, 0.55, s.x - 0.42, 1.16, s.z - 0.48, chromeHandleMat, false, false, 'low');
        addCyl(0.045, 0.55, s.x - 0.42, 1.16, s.z + 0.48, chromeHandleMat, false, false, 'low');
        addBox(0.22, 0.08, 1.06, s.x - 0.32, 1.44, s.z, steelMat, false, false);
        addBox(0.12, 0.04, 0.86, s.x - 0.32, 1.39, s.z, warmGlowMat, false, false);
      }
      anchor.position.set(s.x, 0.92, s.z);
    } else if (s.kind === 'freezer') {
      anchor.position.set(s.x, 0.68, s.z);
    } else if (s.kind === 'assembly') {
      addKitchenCabinet(1.22, 1.66, s.x, s.z, 'east', 0.84);
      addAssemblyIngredients(s.x, 0.845, s.z);
      anchor.position.set(s.x + 0.16, 0.91, s.z);
    } else if (s.kind === 'grill') {
      addKitchenCabinet(1.26, 1.06, s.x, s.z, 'west', 0.84);
      addBox(1.04, 0.06, 0.88, s.x, 0.87, s.z, grillPlateMat, false, true);
      addBox(0.06, 0.2, 0.96, s.x + 0.54, 0.95, s.z, stainlessTopMat, false, false);
      addBox(1.08, 0.16, 0.05, s.x + 0.02, 0.93, s.z - 0.46, stainlessTopMat, false, false);
      addBox(1.08, 0.16, 0.05, s.x + 0.02, 0.93, s.z + 0.46, stainlessTopMat, false, false);
      addBox(0.07, 0.16, 0.94, s.x - 0.64, 0.72, s.z, darkSteelMat, false, false);
      for (const dz of [-0.26, 0, 0.26]) {
        addCyl(0.085, 0.055, s.x - 0.69, 0.72, s.z + dz, darkCharcoalMat, false, false, 'low', 0, 0, Math.PI / 2);
      }
      addBox(0.04, 0.04, 0.04, s.x - 0.68, 0.77, s.z - 0.39, ledRedMat, false, false);
      addBox(0.04, 0.04, 0.04, s.x - 0.68, 0.77, s.z + 0.39, ledGreenMat, false, false);
      anchor.position.set(s.x, 0.92, s.z);
    } else if (s.kind === 'trash') {
      addKitchenCabinet(1.22, 0.98, s.x, s.z, 'west', 0.82);
      addBox(0.5, 0.18, 0.44, s.x + 0.18, 0.91, s.z - 0.18, bunMat, false, false);
      addBox(0.42, 0.16, 0.38, s.x + 0.2, 0.9, s.z + 0.24, pureWhiteMat, false, false);
      anchor.position.set(s.x, 0.95, s.z);
    } else if (s.kind === 'register') {
      addBox(0.52, 0.14, 0.46, s.x, 0.97, s.z, pureWhiteMat, true, true);
      addBox(0.48, 0.018, 0.02, s.x, 0.99, s.z + 0.232, darkCharcoalMat, false, false);
      addBox(0.12, 0.032, 0.025, s.x, 0.95, s.z + 0.236, chromeHandleMat, false, false);
      addBox(0.12, 0.18, 0.1, s.x, 1.11, s.z + 0.02, darkCharcoalMat, false, false);
      addBox(0.44, 0.34, 0.07, s.x, 1.24, s.z + 0.04, pureWhiteMat, true, false, -0.36, 0, 0);
      addBox(0.38, 0.28, 0.02, s.x, 1.24, s.z + 0.08, posScreenMat, false, false, -0.36, 0, 0);
      addBox(0.16, 0.12, 0.18, s.x + 0.38, 0.96, s.z + 0.04, darkCharcoalMat, false, false);
      addBox(0.09, 0.06, 0.015, s.x + 0.38, 1.04, s.z + 0.05, pureWhiteMat, false, false);
      anchor.position.set(s.x, 1.05, s.z);
    } else if (s.kind === 'pass_slot') {
      addBox(0.9, 0.03, 0.66, s.x, 0.915, s.z, stainlessTopMat, false, true);
      anchor.position.set(s.x, 0.94, s.z);
    } else if (s.kind === 'return_bin') {
      addFakeAo(s.x, s.z, 1.22, 1.22);
      addBox(0.88, 0.92, 0.92, s.x, 0.46, s.z, darkCharcoalMat, true, true);
      addBox(0.96, 0.08, 1.0, s.x, 0.94, s.z, lightWoodMat, true, true);
      const retSign = new THREE.MeshStandardMaterial({
        map: createSignTexture('♻️ 返却口', '#272a30', '#fef08a', '#f2c324', 256, 80),
        roughness: 0.4,
      });
      addBox(0.06, 0.28, 0.78, s.x - 0.45, 0.7, s.z, retSign, false, false);
      for (let t = 0; t < 3; t++) {
        addBox(0.52, 0.035, 0.68, s.x, 1.0 + t * 0.04, s.z, redAccentMat, false, false);
      }
      anchor.position.set(s.x, 1.12, s.z);
    }
  }

  // === SEAT TABLE ANCHORS ===
  const seats = createInitialSeats();
  for (const seat of seats) {
    const tableAnchor = new THREE.Group();
    const yHeight =
      seat.id === 'seat_2'
        ? 1.01
        : seat.serviceMode === 'takeout'
          ? 0.92
          : seat.style === 'window'
            ? 0.81
            : 0.77;
    tableAnchor.position.set(seat.tableX, yHeight, seat.tableZ);
    root.add(tableAnchor);
    seatTableAnchors.set(seat.id, tableAnchor);
  }

  // Flush ALL static primitives into minimal InstancedMesh draw calls!
  batch.flush(root);

  return {
    root,
    menuBoardMaterial,
    stationAnchors,
    seatTableAnchors,
    updateDailySpecialBoard(specialId: DailySpecialId) {
      const oldMap = menuBoardMaterial.map;
      const oldEmissive = menuBoardMaterial.emissiveMap;
      const nextTex = createDigitalMenuBoardTexture(specialId);
      menuBoardMaterial.map = nextTex;
      menuBoardMaterial.emissiveMap = nextTex;
      menuBoardMaterial.needsUpdate = true;
      oldMap?.dispose();
      if (oldEmissive && oldEmissive !== oldMap) oldEmissive.dispose();
    },
  };
}
