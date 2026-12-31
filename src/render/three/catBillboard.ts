import * as THREE from 'three';
import { getProcessedSprite } from '../../assets/spriteLoader';
import type { CustomerMood, EmoteType, HoldableItem } from '../../types/game';
import { createFoodMiniature, getHoldableSignature } from './foodMiniatures';

const BILLBOARD_TILT_X = -0.24; // Section 1-3 exact tilt toward camera

export interface CatStandOptions {
  catId: string;
  height?: number;
  ringColor?: string | null;
}

export class CatBillboard {
  public readonly root = new THREE.Group();
  private readonly spritePivot = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly shadowDisc: THREE.Mesh;
  private readonly ringMesh: THREE.Mesh | null = null;
  private readonly carryMount = new THREE.Group();

  private currentCatId: string;
  private appliedCatId: string | null = null;
  private readonly targetHeight: number;
  private currentFlip = 1;
  private heldSignature = 'none';
  private heldObj: THREE.Object3D | null = null;

  constructor(opts: CatStandOptions) {
    this.currentCatId = opts.catId;
    this.targetHeight = opts.height ?? 1.42;

    // Ground contact shadow circle
    const shadowGeo = new THREE.CircleGeometry(0.42, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x3b2a1e,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowDisc.position.y = 0.014;
    this.root.add(this.shadowDisc);

    // Optional glowing player ring
    if (opts.ringColor) {
      const ringGeo = new THREE.RingGeometry(0.44, 0.56, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(opts.ringColor),
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
      this.ringMesh.position.y = 0.026;
      this.root.add(this.ringMesh);
    }

    // Bottom y=0 anchored plane geometry
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    planeGeo.translate(0, 0.5, 0);

    const sprite = getProcessedSprite(this.currentCatId);
    const tex = sprite?.texture ?? null;
    if (sprite) {
      this.appliedCatId = this.currentCatId;
    }

    this.material = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.0,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.24, // Keep white cats bright and clean
    });

    this.depthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.5,
    });

    this.mesh = new THREE.Mesh(planeGeo, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.customDepthMaterial = this.depthMaterial;
    this.mesh.rotation.x = BILLBOARD_TILT_X;

    this.applySpriteDimensions();

    this.spritePivot.add(this.mesh);
    this.root.add(this.spritePivot);

    // Carry mount in front of the cat
    this.carryMount.position.set(0.36, 0.52, 0.34);
    this.root.add(this.carryMount);
  }

  private applySpriteDimensions(): void {
    const sprite = getProcessedSprite(this.currentCatId);
    const aspect = sprite ? Math.max(0.55, Math.min(1.65, sprite.aspect)) : 0.92;
    this.mesh.scale.set(this.targetHeight * aspect, this.targetHeight, 1);
  }

  public setCatId(catId: string): void {
    if (this.currentCatId === catId && this.appliedCatId === catId) return;
    this.currentCatId = catId;
    this.refreshTextureIfReady();
  }

  public refreshTextureIfReady(): void {
    if (this.appliedCatId === this.currentCatId && this.material.map) return;
    const sprite = getProcessedSprite(this.currentCatId);
    if (!sprite) return;
    this.appliedCatId = this.currentCatId;
    this.material.map = sprite.texture;
    this.material.emissiveMap = sprite.texture;
    this.material.needsUpdate = true;
    this.depthMaterial.map = sprite.texture;
    this.depthMaterial.needsUpdate = true;
    this.applySpriteDimensions();
  }

  public setHolding(item: HoldableItem | null): void {
    const sig = getHoldableSignature(item);
    if (sig === this.heldSignature) return;
    this.heldSignature = sig;

    if (this.heldObj) {
      this.carryMount.remove(this.heldObj);
      this.heldObj = null;
    }
    if (item) {
      const mini = createFoodMiniature(item);
      mini.scale.setScalar(1.06);
      this.carryMount.add(mini);
      this.heldObj = mini;
    }
  }

  public updateAnimation(opts: {
    dt: number;
    time: number;
    isMoving: boolean;
    walkPhase: number;
    facingX: number;
    mood?: CustomerMood;
    emote?: EmoteType | null;
    emoteTimer?: number;
  }): void {
    this.refreshTextureIfReady();

    const { dt, time, isMoving, walkPhase, facingX, mood = 'normal', emote = null } = opts;

    // Smooth horizontal flip
    const targetFlip = facingX >= 0 ? 1 : -1;
    this.currentFlip += (targetFlip - this.currentFlip) * Math.min(1, dt * 16);
    const flipSign = this.currentFlip === 0 ? 1 : this.currentFlip;

    let bobY = 0;
    let tiltZ = 0;
    let extraTiltX = 0;
    let scaleY = 1;

    if (mood === 'sleeping') {
      // Gently curled sideways napping on the spot
      bobY = 0.28;
      tiltZ = 1.24 * (facingX >= 0 ? -1 : 1);
      scaleY = 0.96 + Math.sin(time * 2.2) * 0.03;
    } else if (mood === 'playing') {
      // Joyfully swaying and hopping!
      bobY = Math.abs(Math.sin(time * 5.6)) * 0.16;
      tiltZ = Math.sin(time * 5.6) * 0.2;
    } else if (isMoving) {
      bobY = Math.abs(Math.sin(walkPhase)) * 0.13;
      tiltZ = Math.sin(walkPhase) * 0.085;
    } else {
      // Subtle cozy idle breathing
      scaleY = 1 + Math.sin(time * 2.8 + this.root.position.x) * 0.015;
    }

    if (emote === 'meow') {
      bobY += Math.abs(Math.sin(time * 12)) * 0.18;
    } else if (emote === 'purr') {
      tiltZ += Math.sin(time * 14) * 0.12;
    } else if (emote === 'bow') {
      extraTiltX = 0.36;
    }

    this.spritePivot.position.y = bobY;
    this.spritePivot.rotation.z = tiltZ;
    this.spritePivot.scale.set(flipSign, scaleY, 1);
    this.mesh.rotation.x = BILLBOARD_TILT_X + extraTiltX;

    // Position carried 3D food nicely in front of the cat
    this.carryMount.position.set(
      (facingX >= 0 ? 0.34 : -0.34),
      0.48 + bobY * 0.55,
      0.34,
    );

    if (this.ringMesh) {
      const pulse = 1 + Math.sin(time * 4.0) * 0.045;
      this.ringMesh.scale.set(pulse, pulse, 1);
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.depthMaterial.dispose();
    this.shadowDisc.geometry.dispose();
    (this.shadowDisc.material as THREE.Material).dispose();
    if (this.ringMesh) {
      this.ringMesh.geometry.dispose();
      (this.ringMesh.material as THREE.Material).dispose();
    }
  }
}
