import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import type { SkyState } from '../../src/core/sky';
import { createVillage } from '../../src/scene/village/Village';

// Budget mesuré sous Node, sans moteur de rendu : triangles et maillages (≈ draw calls) par bâtiment.
const village = createVillage({ textures: () => null });
afterAll(() => village.dispose());

describe('village : budget tablette', () => {
  const stats = village.stats();

  it('église : ≈ 5 k triangles, ≤ 25 draw calls', () => {
    expect(stats.eglise!.triangles).toBeLessThanOrEqual(5600);
    expect(stats.eglise!.meshes).toBeLessThanOrEqual(25);
  });

  it('école : ≤ 8 k triangles, ≤ 25 draw calls', () => {
    expect(stats.ecole!.triangles).toBeLessThanOrEqual(8000);
    expect(stats.ecole!.meshes).toBeLessThanOrEqual(25);
  });

  it('chemins : dalles instanciées + décor fusionné (≤ 3 draw calls)', () => {
    expect(stats.chemins!.meshes).toBeLessThanOrEqual(3);
    expect(stats.chemins!.triangles).toBeLessThanOrEqual(3000);
    const slabs = village.parts.chemins_dalles as THREE.InstancedMesh;
    expect(slabs.isInstancedMesh).toBe(true);
    expect(slabs.count).toBeGreaterThan(20);
  });

  it('village complet : bien sous les plafonds par plan (90 draw calls, 100 k triangles)', () => {
    let meshes = 0;
    const materials = new Set<THREE.Material>();
    village.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
    });
    const tris = stats.ecole!.triangles + stats.eglise!.triangles + stats.chemins!.triangles;
    expect(meshes).toBeLessThanOrEqual(50);
    expect(tris).toBeLessThanOrEqual(16000);
    // matériaux partagés : bien moins de matériaux que de maillages
    expect(materials.size).toBeLessThan(meshes);
  });

  it('les parties animées existent', () => {
    for (const k of ['eglise_cloche', 'eglise_horloge', 'eglise_flammes', 'eglise_taches', 'eglise_porte_a', 'eglise_porte_b', 'chemins']) {
      expect(village.parts[k], k).toBeInstanceOf(THREE.Object3D);
    }
  });

  it('update / applySky / setZoneVisible / cloche / cierge fonctionnent sans moteur de rendu', () => {
    const sky = { night: 0.8, lamps: 1 } as unknown as SkyState;
    const bell = village.parts.eglise_cloche!;
    village.ringBell(4);
    village.setCandle(0.5);
    village.setChurchDoor(0);
    let swing = 0;
    const now = new Date(2027, 0, 10, 10, 0, 0);
    for (let i = 0; i < 60; i++) {
      village.update(1 / 30, now);
      swing = Math.max(swing, Math.abs(bell.rotation.z));
    }
    expect(swing).toBeGreaterThan(0.05);
    expect(() => village.applySky(sky)).not.toThrow();
    village.setZoneVisible('eglise', false);
    expect(village.parts.eglise_cloche!.parent?.visible === false || !isVisible(bell)).toBe(true);
    village.setZoneVisible('eglise', true);
    expect(isVisible(bell)).toBe(true);
    village.setChurchDoor(1);
  });
});

function isVisible(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
