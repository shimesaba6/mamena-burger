import * as THREE from 'three';
import type { BurgerType, DailySpecialId, DrinkType, HoldableItem } from '../../types/game';

const matCache = new Map<string, THREE.MeshStandardMaterial>();

function getMat(color: number | string, roughness = 0.6, metalness = 0.05): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    matCache.set(key, m);
  }
  return m;
}

export function createBurgerMesh(burgerType: BurgerType): THREE.Group {
  const g = new THREE.Group();

  // Bottom sesame bun
  const bottomBun = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.17, 0.075, 14),
    getMat('#e7a95f', 0.72),
  );
  bottomBun.position.y = 0.038;
  bottomBun.castShadow = true;
  g.add(bottomBun);

  // Patty
  const pattyColor =
    burgerType === 'cheese'
      ? '#6b3a24'
      : burgerType === 'teriyaki'
        ? '#582914'
        : '#d9913b'; // crispy golden chicken
  const patty = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.185, 0.068, 14),
    getMat(pattyColor, burgerType === 'teriyaki' ? 0.35 : 0.68),
  );
  patty.position.y = 0.105;
  patty.castShadow = true;
  g.add(patty);

  // Signature topping
  if (burgerType === 'cheese') {
    const cheese = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.025, 0.32),
      getMat('#fbbf24', 0.45),
    );
    cheese.position.y = 0.145;
    cheese.rotation.y = Math.PI / 4;
    g.add(cheese);
  } else if (burgerType === 'teriyaki') {
    const lettuce = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.195, 0.035, 10),
      getMat('#4ade80', 0.55),
    );
    lettuce.position.y = 0.15;
    g.add(lettuce);
    const mayo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.02, 10),
      getMat('#fffbeb', 0.4),
    );
    mayo.position.y = 0.172;
    g.add(mayo);
  } else {
    // Island Lemon Chicken: tomato + bright Setouchi lemon slice
    const tomato = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.175, 0.032, 12),
      getMat('#ef4444', 0.45),
    );
    tomato.position.y = 0.148;
    g.add(tomato);
    const lemon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, 0.026, 12),
      getMat('#facc15', 0.4),
    );
    lemon.position.set(0.05, 0.172, 0.03);
    lemon.rotation.z = -0.14;
    g.add(lemon);
  }

  // Top domed bun
  const topBun = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    getMat('#e5a050', 0.65),
  );
  topBun.scale.set(1, 0.72, 1);
  topBun.position.y = 0.165;
  topBun.castShadow = true;
  g.add(topBun);

  // Sesame seeds
  const seedMat = getMat('#fff7dc', 0.5);
  const seedGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const seedOffsets: Array<[number, number, number]> = [
    [0.06, 0.285, 0.04],
    [-0.07, 0.28, 0.03],
    [0.01, 0.295, -0.06],
    [-0.04, 0.278, -0.05],
    [0.07, 0.27, -0.05],
  ];
  for (const [sx, sy, sz] of seedOffsets) {
    const seed = new THREE.Mesh(seedGeo, seedMat);
    seed.position.set(sx, sy, sz);
    g.add(seed);
  }

  return g;
}

export function createFriesMesh(crispy = false): THREE.Group {
  const g = new THREE.Group();

  // Iconic red fry carton
  const carton = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.23, 0.14),
    getMat('#dc2626', 0.5),
  );
  carton.position.y = 0.115;
  carton.castShadow = true;
  g.add(carton);

  // Yellow M badge stripe on carton
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.06, 0.148),
    getMat('#facc15', 0.45),
  );
  stripe.position.y = 0.1;
  g.add(stripe);

  // Golden fry sticks
  const stickMat = getMat(crispy ? '#d98218' : '#facc15', 0.6);
  const stickGeo = new THREE.BoxGeometry(0.032, 0.19, 0.032);
  const positions: Array<[number, number, number, number]> = [
    [-0.065, 0.24, 0.02, 0.14],
    [-0.028, 0.27, -0.015, 0.04],
    [0.012, 0.28, 0.025, -0.04],
    [0.055, 0.25, -0.01, -0.14],
    [-0.042, 0.25, -0.03, 0.08],
    [0.038, 0.26, 0.03, -0.08],
    [0.0, 0.265, -0.025, 0.02],
  ];
  for (const [fx, fy, fz, rotZ] of positions) {
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.set(fx, fy, fz);
    stick.rotation.z = rotZ;
    stick.castShadow = true;
    g.add(stick);
  }

  return g;
}

export function createRawFriesMesh(): THREE.Group {
  const g = new THREE.Group();
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.14, 0.2),
    getMat('#94a3b8', 0.35, 0.6),
  );
  basket.position.y = 0.07;
  g.add(basket);

  const stickMat = getMat('#fef3c7', 0.75);
  for (let i = -2; i <= 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.14), stickMat);
    s.position.set(i * 0.044, 0.13, 0);
    s.rotation.x = 0.22;
    g.add(s);
  }
  return g;
}

export function createPattyMesh(): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.2, 0.03, 14),
    getMat('#cbd5e1', 0.3, 0.65),
  );
  plate.position.y = 0.015;
  g.add(plate);

  const patty = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.175, 0.07, 14),
    getMat('#6b3a24', 0.6),
  );
  patty.position.y = 0.065;
  patty.castShadow = true;
  g.add(patty);
  return g;
}

export function createDrinkMesh(
  drinkType: DrinkType,
  specialId: DailySpecialId = 'vanilla_shake',
): THREE.Group {
  const g = new THREE.Group();

  if (drinkType === 'special' && specialId === 'mikan_pie') {
    // Handheld golden crispy pie in warm sleeve!
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.16, 0.1),
      getMat('#f97316', 0.55),
    );
    sleeve.position.y = 0.08;
    sleeve.castShadow = true;
    g.add(sleeve);

    const crust = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, 0.08),
      getMat('#eab308', 0.65),
    );
    crust.position.y = 0.2;
    crust.castShadow = true;
    g.add(crust);
    return g;
  }

  const cupColor =
    drinkType === 'cola'
      ? '#dc2626'
      : drinkType === 'mikan'
        ? '#fb923c'
        : specialId === 'lemon_shake'
          ? '#fde047'
          : '#60a5fa';

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.095, 0.29, 14),
    getMat(cupColor, 0.45),
  );
  cup.position.y = 0.145;
  cup.castShadow = true;
  g.add(cup);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.11, 0.075, 14),
    getMat('#fffaf0', 0.5),
  );
  band.position.y = 0.16;
  g.add(band);

  if (drinkType === 'special') {
    // Whipped cream dome for shakes
    const cream = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      getMat(specialId === 'lemon_shake' ? '#fef9c3' : '#fffdf7', 0.5),
    );
    cream.position.y = 0.285;
    g.add(cream);
    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      getMat('#ef4444', 0.3),
    );
    cherry.position.set(0.04, 0.39, 0.02);
    g.add(cherry);
  } else {
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.132, 0.028, 14),
      getMat('#f8fafc', 0.4),
    );
    lid.position.y = 0.3;
    g.add(lid);
  }

  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8),
    getMat(drinkType === 'cola' ? '#fff7ed' : '#f43f5e', 0.4),
  );
  straw.position.set(-0.02, 0.38, 0);
  straw.rotation.z = 0.18;
  g.add(straw);

  return g;
}

export function createTrayAssemblyMesh(opts: {
  serviceMode: 'dine_in' | 'takeout' | 'drive_thru';
  burgerType?: BurgerType;
  burgerDone: boolean;
  hasFries: boolean;
  friesDone: boolean;
  crispyFries?: boolean;
  drinkType?: DrinkType;
  drinkDone: boolean;
  specialId?: DailySpecialId;
  completed?: boolean;
}): THREE.Group {
  const g = new THREE.Group();

  if (opts.serviceMode === 'takeout' || opts.serviceMode === 'drive_thru') {
    // Cute kraft paper takeout bag (blue sticker badge for Drive-Thru!)
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.42, 0.28),
      getMat('#c9955a', 0.8),
    );
    bag.position.set(-0.06, 0.21, 0);
    bag.castShadow = true;
    g.add(bag);

    // Folded top rim
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(0.47, 0.06, 0.29),
      getMat('#b68044', 0.8),
    );
    rim.position.set(-0.06, 0.41, 0);
    g.add(rim);

    // Emblem sticker: sky-blue for Drive-Thru, burger-red for indoor takeout
    const sticker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.015, 14),
      getMat(opts.serviceMode === 'drive_thru' ? '#0284c7' : '#d9483b', 0.45),
    );
    sticker.rotation.x = Math.PI / 2;
    sticker.position.set(-0.06, 0.23, 0.145);
    g.add(sticker);

    if (opts.burgerType && opts.burgerDone) {
      const b = createBurgerMesh(opts.burgerType);
      b.scale.setScalar(0.68);
      b.position.set(-0.14, 0.43, 0.01);
      g.add(b);
    }
    if (opts.hasFries && opts.friesDone) {
      const f = createFriesMesh(opts.crispyFries);
      f.scale.setScalar(0.76);
      f.position.set(0.05, 0.41, -0.02);
      g.add(f);
    }
    if (opts.drinkType && opts.drinkDone) {
      const d = createDrinkMesh(opts.drinkType, opts.specialId);
      d.scale.setScalar(0.84);
      d.position.set(0.28, 0.0, 0.02);
      g.add(d);
    }
    return g;
  }

  // Dine-In Red Fast-Food Tray
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.04, 0.54),
    getMat('#d9483b', 0.45),
  );
  tray.position.y = 0.02;
  tray.castShadow = true;
  tray.receiveShadow = true;
  g.add(tray);

  const liner = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.01, 0.46),
    getMat('#fffaf0', 0.8),
  );
  liner.position.y = 0.042;
  g.add(liner);

  if (opts.burgerType && opts.burgerDone) {
    const b = createBurgerMesh(opts.burgerType);
    b.scale.setScalar(0.84);
    b.position.set(-0.18, 0.048, 0.04);
    g.add(b);
  }
  if (opts.hasFries && opts.friesDone) {
    const f = createFriesMesh(opts.crispyFries);
    f.scale.setScalar(0.84);
    f.position.set(0.07, 0.048, -0.08);
    g.add(f);
  }
  if (opts.drinkType && opts.drinkDone) {
    const d = createDrinkMesh(opts.drinkType, opts.specialId);
    d.scale.setScalar(0.84);
    d.position.set(0.24, 0.048, 0.06);
    g.add(d);
  }

  return g;
}

export function createDirtyTrayMesh(): THREE.Group {
  const g = new THREE.Group();
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.04, 0.5),
    getMat('#b9382e', 0.55),
  );
  tray.position.y = 0.02;
  tray.castShadow = true;
  g.add(tray);

  // Crumpled burger wrapper
  const wrapper = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.11, 0),
    getMat('#f5ecd7', 0.85),
  );
  wrapper.scale.set(1.2, 0.6, 1.0);
  wrapper.position.set(-0.14, 0.09, 0.03);
  g.add(wrapper);

  // Tilted empty cup
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.07, 0.22, 10),
    getMat('#e2e8f0', 0.6),
  );
  cup.rotation.z = 1.25;
  cup.position.set(0.14, 0.1, -0.04);
  g.add(cup);

  return g;
}

export function createFoodMiniature(item: HoldableItem): THREE.Group {
  switch (item.kind) {
    case 'raw_fries':
      return createRawFriesMesh();
    case 'fries':
      return createFriesMesh(item.crispy);
    case 'cooked_patty':
      return createPattyMesh();
    case 'burger':
      return createBurgerMesh(item.burgerType);
    case 'drink':
      return createDrinkMesh(item.drinkType, item.specialId);
    case 'completed_order':
      return createTrayAssemblyMesh({
        serviceMode: item.serviceMode,
        burgerType: item.burgerType,
        burgerDone: Boolean(item.burgerType),
        hasFries: item.hasFries,
        friesDone: item.hasFries,
        crispyFries: item.crispyFries,
        drinkType: item.drinkType,
        drinkDone: Boolean(item.drinkType),
        specialId: item.specialId,
        completed: true,
      });
    case 'dirty_tray':
      return createDirtyTrayMesh();
  }
}

export function getHoldableSignature(item: HoldableItem | null): string {
  if (!item) return 'none';
  if (item.kind === 'burger') return `burger_${item.burgerType}`;
  if (item.kind === 'drink') return `drink_${item.drinkType}_${item.specialId ?? ''}`;
  if (item.kind === 'fries') return `fries_${item.crispy ? 'c' : 'n'}`;
  if (item.kind === 'completed_order') {
    return `co_${item.serviceMode}_${item.burgerType ?? ''}_${item.hasFries ? 1 : 0}_${item.drinkType ?? ''}_${item.specialId ?? ''}`;
  }
  return item.kind;
}
