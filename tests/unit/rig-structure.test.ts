import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { JOINT_NAMES } from '../../src/scene/contracts';
import { createBunny, createCopain, createCritter, createMaitresse, createMaman, createPapa, type CritterRig } from '../../src/characters/rig';
import { EYE_MODES, MOUTH_MODES } from '../../src/characters/face';
import { triangleCount } from '../../src/characters/geom';
import { OUTFIT_IDS } from '../../src/core/activities/types';
import { HERO } from '../../src/characters/palette';

/** Maillages visibles (parents visibles compris), hors contour. */
function visibleMeshes(rig: CritterRig, withOutline = false): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    if (o instanceof THREE.Mesh && (withOutline || !o.userData.outline)) out.push(o);
    for (const c of o.children) walk(c);
  };
  walk(rig.root);
  return out;
}

const tris = (ms: THREE.Mesh[]): number => ms.reduce((s, m) => s + triangleCount(m.geometry), 0);

function isDescendant(o: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

describe('rig : squelette et prises', () => {
  const rig = createBunny();

  it('a toutes les articulations du contrat, dans la hiérarchie de root', () => {
    for (const n of JOINT_NAMES) {
      const j = rig.joints[n];
      expect(j, n).toBeInstanceOf(THREE.Object3D);
      expect(isDescendant(j, rig.root), n).toBe(true);
    }
    expect(rig.rest.length).toBe(JOINT_NAMES.length * 9);
  });

  it('a les prises au bon endroit', () => {
    expect(isDescendant(rig.sockets.handL, rig.joints.forearmL)).toBe(true);
    expect(isDescendant(rig.sockets.handR, rig.joints.forearmR)).toBe(true);
    expect(isDescendant(rig.sockets.back, rig.joints.chest)).toBe(true);
    expect(isDescendant(rig.sockets.hat, rig.joints.head)).toBe(true);
    expect(isDescendant(rig.sockets.mouth, rig.joints.head)).toBe(true);
  });

  it('mesure 1,15 u sans les oreilles, centre de la tête vers y 0,84', () => {
    rig.root.updateMatrixWorld(true);
    const head = rig.joints.head.getWorldPosition(new THREE.Vector3());
    expect(head.y).toBeCloseTo(0.84, 2);
    // Sommet du crâne (sans les oreilles ni la mèche) : 1,15 u.
    const skull = new THREE.Box3().setFromBufferAttribute((rig.root.getObjectByName('tete') as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(head.y + skull.max.y).toBeGreaterThan(1.13);
    // La mèche dépasse un peu (≤ 1,23).
    expect(head.y + skull.max.y).toBeLessThan(1.23);
    const box = new THREE.Box3();
    for (const m of visibleMeshes(rig)) if (m.name !== 'ombre') box.expandByObject(m);
    // Les coussinets effleurent le sol (± 3,5 cm).
    expect(box.min.y).toBeGreaterThan(-0.035);
    expect(box.min.y).toBeLessThan(0.02);
    expect(rig.bounds.radius).toBeGreaterThan(0.4);
  });

  it('respecte le budget (< 9 000 triangles, < 36 maillages hors contour) dans toutes les tenues', () => {
    for (const o of OUTFIT_IDS) {
      for (const extras of [{}, { backpack: true, winter: true }, { summerHat: true }]) {
        rig.setOutfit(o, extras);
        // Pire cas : bouche ouverte (plus détaillée que le ω).
        rig.setMouth('open');
        const ms = visibleMeshes(rig);
        expect(ms.length, `${o} ${JSON.stringify(extras)}`).toBeLessThan(36);
        // Pire cas réel : pyjama + cartable + tenue d'hiver ≈ 8,8 k (le lapin est le seul personnage détaillé).
        expect(tris(ms), `${o} ${JSON.stringify(extras)}`).toBeLessThan(9000);
        // Contour compris : reste raisonnable (≈ 1 contour par partie de la silhouette).
        expect(visibleMeshes(rig, true).length).toBeLessThan(60);
      }
    }
    rig.setOutfit('jour');
  });

  it('le contour peut être coupé (qualité « Économie ») ou absent', () => {
    expect(rig.outlineMeshes().length).toBeGreaterThan(5);
    rig.setOutline(false);
    expect(visibleMeshes(rig, true).length).toBe(visibleMeshes(rig).length);
    rig.setOutline(true);
    const eco = createBunny({ outline: false });
    expect(eco.outlineMeshes().length).toBe(0);
  });

  it('change d\'expression sans erreur', () => {
    for (const e of EYE_MODES) {
      rig.setEyes(e);
      expect(rig.getEyes()).toBe(e);
      expect(rig.face.eyesOpen.visible).toBe(e !== 'closed' && e !== 'happy');
    }
    for (const m of MOUTH_MODES) {
      rig.setMouth(m);
      expect(rig.getMouth()).toBe(m);
    }
    rig.setEyes('open');
    rig.setMouth('smile');
  });

  it('dispose détache le personnage', () => {
    const r = createBunny();
    const parent = new THREE.Group();
    parent.add(r.root);
    r.dispose();
    expect(r.root.parent).toBeNull();
  });
});

describe('rig : autres personnages (même squelette)', () => {
  const cast: [string, () => CritterRig][] = [
    ['maman', createMaman],
    ['papa', createPapa],
    ['souris', () => createCopain('souris')],
    ['renard', () => createCopain('renard')],
    ['maitresse', createMaitresse],
  ];
  for (const [name, make] of cast) {
    it(`${name} : articulations, prises, sans contour, budget`, () => {
      const r = make();
      for (const n of JOINT_NAMES) expect(r.joints[n], n).toBeInstanceOf(THREE.Object3D);
      expect(r.outlineMeshes().length).toBe(0);
      expect(r.root.scale.x).toBe(r.params.scale);
      for (const o of OUTFIT_IDS) {
        r.setOutfit(o);
        expect(visibleMeshes(r).length).toBeLessThan(36);
        expect(tris(visibleMeshes(r))).toBeLessThan(8000);
      }
    });
  }

  it('Maman ×1,3 et Papa ×1,35', () => {
    expect(createMaman().root.scale.x).toBeCloseTo(1.3);
    expect(createPapa().root.scale.x).toBeCloseTo(1.35);
  });

  it('createCritter accepte des paramètres libres', () => {
    const r = createCritter({ ...HERO, name: 'Test', earFold: false, tuft: false, outline: false });
    expect(r.joints.earL2.rotation.x).toBeCloseTo(r.joints.earR2.rotation.x);
  });
});
