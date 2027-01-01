import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBunny, createMaman, type CritterRig } from '../../src/characters/rig';
import { OUTFIT_IDS } from '../../src/core/activities/types';
import type { OutfitExtras } from '../../src/scene/contracts';

function snapshot(rig: CritterRig): { meshes: string[]; geoms: string[] } {
  const meshes: string[] = [];
  const geoms = new Set<string>();
  rig.root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      meshes.push(o.uuid);
      geoms.add(o.geometry.uuid);
    }
  });
  return { meshes: meshes.sort(), geoms: [...geoms].sort() };
}

function shown(rig: CritterRig, name: string): boolean {
  const o = rig.root.getObjectByName(name);
  if (!o) throw new Error(`introuvable : ${name}`);
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

describe('tenues par coques partagées', () => {
  it('changer de tenue ne crée ni maillage ni géométrie', () => {
    for (const rig of [createBunny(), createMaman()]) {
      const before = snapshot(rig);
      const extras: OutfitExtras[] = [{}, { backpack: true }, { winter: true }, { summerHat: true }, { backpack: true, winter: true }];
      for (let i = 0; i < 3; i++) {
        for (const o of OUTFIT_IDS) {
          for (const e of extras) {
            rig.setOutfit(o, e);
            expect(rig.getOutfit()).toBe(o);
          }
        }
      }
      expect(snapshot(rig)).toEqual(before);
    }
  });

  it('pyjama : coques à étoiles, bonnet de nuit (oreille pliée rentrée), chaussons', () => {
    const rig = createBunny();
    rig.setOutfit('pyjama');
    expect(shown(rig, 'tenue:bonnetNuit')).toBe(true);
    expect(shown(rig, 'tenue:chaussonG')).toBe(true);
    expect(shown(rig, 'tenue:poignetG')).toBe(true);
    expect(shown(rig, 'tenue:noeudPapillon')).toBe(false);
    expect(shown(rig, 'oreilleG2')).toBe(false);
    const body = rig.root.getObjectByName('tenue:corps') as THREE.Mesh;
    const mats = body.material as THREE.MeshToonMaterial[];
    expect(mats[0]?.map?.name).toMatch(/^etoiles/);
  });

  it('jour : marinière rayée et short, sans bonnet ni nœud', () => {
    const rig = createBunny();
    rig.setOutfit('pyjama');
    rig.setOutfit('jour');
    expect(shown(rig, 'tenue:bonnetNuit')).toBe(false);
    expect(shown(rig, 'tenue:chaussonG')).toBe(false);
    expect(shown(rig, 'tenue:noeudPapillon')).toBe(false);
    expect(shown(rig, 'oreilleG2')).toBe(true);
    const body = rig.root.getObjectByName('tenue:corps') as THREE.Mesh;
    const mats = body.material as THREE.MeshToonMaterial[];
    expect(mats[0]?.map?.name).toMatch(/^rayures:#FFFFFF:#4A6FB5/);
    expect(mats[1]?.color.getHexString()).toBe(new THREE.Color('#E86A5A').getHexString());
  });

  it('dimanche : comme jour, avec le nœud papillon', () => {
    const rig = createBunny();
    rig.setOutfit('dimanche');
    expect(shown(rig, 'tenue:noeudPapillon')).toBe(true);
  });

  it('bain : sans habits, puis tout revient', () => {
    const rig = createBunny();
    expect(shown(rig, 'tenue:poitrail')).toBe(false);
    rig.setOutfit('bain');
    expect(shown(rig, 'tenue:poitrail')).toBe(true);
    for (const n of ['tenue:corps', 'tenue:mancheG', 'tenue:poignetG', 'tenue:noeudPapillon', 'tenue:bonnetNuit']) expect(shown(rig, n), n).toBe(false);
    rig.setOutfit('jour');
    expect(shown(rig, 'tenue:poitrail')).toBe(false);
    for (const n of ['tenue:corps', 'tenue:mancheG']) expect(shown(rig, n), n).toBe(true);
  });

  it('accessoires : cartable sur la prise du dos, hiver (bonnet + écharpe), chapeau de paille', () => {
    const rig = createBunny();
    rig.setOutfit('jour', { backpack: true });
    expect(shown(rig, 'tenue:cartable')).toBe(true);
    expect(rig.root.getObjectByName('tenue:cartable')?.parent).toBe(rig.sockets.back);
    rig.setOutfit('jour', { winter: true });
    expect(shown(rig, 'tenue:cartable')).toBe(false);
    expect(shown(rig, 'tenue:bonnetHiver')).toBe(true);
    expect(shown(rig, 'tenue:echarpe')).toBe(true);
    rig.setOutfit('jour', { summerHat: true });
    expect(shown(rig, 'tenue:chapeauPaille')).toBe(true);
    expect(shown(rig, 'tenue:bonnetHiver')).toBe(false);
    expect(rig.getExtras()).toEqual({ backpack: false, winter: false, summerHat: true });
  });
});
