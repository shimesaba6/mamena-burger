import * as THREE from 'three';

type ParticleStyle = 'dust' | 'steam' | 'bubble' | 'sparkle' | 'heart';

interface ActiveParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  spin: number;
}

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private particles: ActiveParticle[] = [];
  private readonly sphereGeo = new THREE.SphereGeometry(0.08, 7, 7);
  private readonly starGeo = new THREE.OctahedronGeometry(0.09, 0);

  public emit(
    style: ParticleStyle,
    x: number,
    y: number,
    z: number,
    count = 4,
    customColor?: number,
  ): void {
    if (this.particles.length > 160) return;

    for (let i = 0; i < count; i++) {
      let color = customColor ?? 0xffffff;
      let geo: THREE.BufferGeometry = this.sphereGeo;
      let vx = (Math.random() - 0.5) * 0.5;
      let vy = 0.6 + Math.random() * 0.7;
      let vz = (Math.random() - 0.5) * 0.5;
      let life = 0.65 + Math.random() * 0.35;
      let startScale = 0.7;
      let endScale = 0.1;

      if (style === 'dust') {
        color = 0xf2e4cc;
        vy = 0.25 + Math.random() * 0.25;
        vx = (Math.random() - 0.5) * 0.6;
        vz = (Math.random() - 0.5) * 0.6;
        life = 0.42 + Math.random() * 0.18;
        startScale = 0.65;
        endScale = 1.25;
      } else if (style === 'steam') {
        color = 0xffffff;
        vx = (Math.random() - 0.5) * 0.22;
        vy = 0.85 + Math.random() * 0.45;
        vz = (Math.random() - 0.5) * 0.22;
        life = 0.75 + Math.random() * 0.35;
        startScale = 0.55;
        endScale = 1.5;
      } else if (style === 'bubble') {
        color = 0xfde047;
        vx = (Math.random() - 0.5) * 0.45;
        vy = 0.9 + Math.random() * 0.6;
        vz = (Math.random() - 0.5) * 0.45;
        life = 0.45 + Math.random() * 0.2;
        startScale = 0.55;
        endScale = 0.15;
      } else if (style === 'sparkle') {
        geo = this.starGeo;
        color = customColor ?? (i % 2 === 0 ? 0xfacc15 : 0xfff7ed);
        const angle = (Math.PI * 2 * i) / Math.max(1, count) + Math.random() * 0.4;
        const spd = 0.7 + Math.random() * 0.9;
        vx = Math.cos(angle) * spd;
        vz = Math.sin(angle) * spd;
        vy = 1.15 + Math.random() * 0.8;
        life = 0.65 + Math.random() * 0.3;
        startScale = 1.05;
        endScale = 0.08;
      } else if (style === 'heart') {
        geo = this.starGeo;
        color = i % 2 === 0 ? 0xfb7185 : 0xfbbf24;
        vx = (Math.random() - 0.5) * 0.55;
        vy = 1.0 + Math.random() * 0.55;
        vz = (Math.random() - 0.5) * 0.55;
        life = 0.85 + Math.random() * 0.35;
        startScale = 0.95;
        endScale = 0.15;
      }

      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.22,
        y + (Math.random() - 0.5) * 0.12,
        z + (Math.random() - 0.5) * 0.22,
      );
      mesh.scale.setScalar(startScale);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        mat,
        vx,
        vy,
        vz,
        age: 0,
        life,
        startScale,
        endScale,
        spin: (Math.random() - 0.5) * 8,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.group.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.y += p.spin * dt;
      p.mesh.rotation.x += p.spin * 0.5 * dt;

      const s = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(Math.max(0.01, s));
      p.mat.opacity = Math.max(0, (1 - t) * 0.9);
    }
  }

  public dispose(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      p.mat.dispose();
    }
    this.particles = [];
    this.sphereGeo.dispose();
    this.starGeo.dispose();
  }
}
