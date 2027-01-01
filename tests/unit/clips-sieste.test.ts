import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import {
  CLIPS_CHAMBRE, SIESTE_T, sieste_dort, sieste_eveille, sieste_installe, sieste_reveille,
} from '../../src/anim/clips/chambre';
import { compileClip } from '../../src/anim/compile';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny } from '../../src/characters/rig';
import { ANCHOR_DEFS, type AnchorDef } from '../../src/core/nav/layout';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx, type Fx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { SIESTE_INSTALLE_MAX, SIESTE_REVEIL_FAIT, SIESTE_REVEIL_FROM, STAGES_CHAMBRE } from '../../src/scene/stages/chambre';
import { targetAt, type Target } from '../../src/scene/staging';

/** Monde minimal sous Node : la maison, le lapin et le metteur en scène. Compte les « Zzz ». */
function setup() {
  const scene = new THREE.Scene();
  const house = createHouse();
  scene.add(house.group);
  const rig = createBunny();
  scene.add(rig.root);
  const animator = new Animator(rig, { props: house.props, seed: 1 });
  const camera = new CameraRig();
  camera.setViewport(1180, 820);
  const anchors = new Map<string, AnchorInfo>();
  // Les vraies ancres de la maison : au lit, il est couché (inclinaison `rotX`).
  for (const [id, a] of Object.entries(ANCHOR_DEFS) as [string, AnchorDef][]) {
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: a.rotX ?? 0, room: a.room, posture: a.posture, standPos: a.approaches[0]?.standPos ?? a.pos, nav: true });
  }
  const compte = { zzz: 0 };
  const fx = createFx(scene);
  const emit = fx.emit.bind(fx);
  fx.emit = ((kind, ...reste) => {
    if (kind === 'zzz') compte.zzz++;
    return emit(kind, ...reste);
  }) as Fx['emit'];
  const director = new Director({
    scene,
    rig,
    animator,
    hopper: new Hopper(rig, animator),
    camera,
    fx,
    props: house.props,
    parts: house.parts,
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => house.shots[id] ?? null,
    route: () => [],
  });
  scene.updateMatrixWorld(true);
  return { director, rig, animator, house, scene, compte };
}
type Monde = ReturnType<typeof setup>;

/** La sieste n'est pas dans l'emploi du temps par défaut : on l'ajoute au mercredi, de 13:30 à 14:30. */
const planning = defaultPlanning();
planning.templates.maison!.slots.splice(8, 0, { t: '13:30', a: 'sieste' }, { t: '14:30', a: 'jouer' });
const at = (iso: string): Target => {
  const now = new Date(iso);
  return targetAt(planning, resolveAt(planning, now), now);
};
const SIESTE = (): Target => at('2027-01-13T13:45:00');
const AILLEURS = (): Target => at('2027-01-13T15:00:00');

/** Avance de `secs` secondes (pas de 1/30 s) en rafraîchissant les matrices. */
function avance(m: Monde, secs: number, chaque?: () => void): void {
  for (let k = 0; k < Math.round(secs * 30); k++) {
    m.director.update(1 / 30);
    m.scene.updateMatrixWorld(true);
    chaque?.();
  }
}

/** Placement direct (page rechargée) à cet endroit du créneau. */
function place(progress: number, m = setup()): Monde {
  m.director.setProgress(progress);
  m.director.setTarget(SIESTE(), { snap: true });
  avance(m, 0.1);
  return m;
}

const rideau = (m: Monde): number => m.house.parts.rideauG!.scale.x;
const doudou = (m: Monde): THREE.Object3D => m.house.props.get('doudou')!;
const soleil = (m: Monde): THREE.Object3D | undefined => m.scene.getObjectByName('sieste_soleil');
const nombres = (o: THREE.Object3D): number[] => [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];

/** Ce que la sieste déplace : rideaux, couette, doudou. */
function photo(m: Monde) {
  return [m.house.parts.rideauG!, m.house.parts.rideauD!, m.house.parts.couette!, doudou(m)].map((o) => ({ o, parent: o.parent, v: nombres(o) }));
}
function commeAvant(avant: ReturnType<typeof photo>, quand: string): void {
  avant.forEach((a, k) => {
    expect(a.o.parent, `${quand} : parent ${k}`).toBe(a.parent);
    nombres(a.o).forEach((x, i) => expect(x, `${quand} : objet ${k} [${i}]`).toBeCloseTo(a.v[i]!, 5));
  });
}

const CLIPS = [sieste_installe, sieste_dort, sieste_reveille, sieste_eveille];

describe('sieste', () => {
  it('les quatre clips compilent, avec des instants bien ordonnés', () => {
    for (const def of CLIPS) {
      expect(CLIPS_CHAMBRE[def.name as keyof typeof CLIPS_CHAMBRE], def.name).toBe(def);
      expect(() => compileClip(def), def.name).not.toThrow();
      for (const list of [def.keys, def.faceKeys ?? []]) {
        for (let i = 1; i < list.length; i++) expect(list[i]!.t, `${def.name} clé ${i}`).toBeGreaterThanOrEqual(list[i - 1]!.t);
      }
      for (const list of [def.keys, def.faceKeys ?? [], def.events ?? []]) {
        for (const k of list) expect(k.t, def.name).toBeLessThanOrEqual(def.duration + 1e-9);
      }
    }
    expect(SIESTE_T.prendTo).toBeLessThan(sieste_installe.duration);
    expect(SIESTE_T.dosTo).toBeLessThan(sieste_dort.duration);
    expect(SIESTE_T.ouvreTo).toBeLessThan(sieste_reveille.duration);
  });

  it('dans son lit, avec sa mise en scène et un plan de caméra qui existe', () => {
    const t = SIESTE();
    expect([t.activity, t.anchor, t.shot]).toEqual(['sieste', 'ch.dodo', 'SIESTE']);
    expect(STAGES_CHAMBRE.sieste).toBeDefined();
    const { house } = setup();
    expect(house.shots[t.shot]).toBeDefined();
    expect(house.anchors[t.anchor]).toBeDefined();
  });

  it('au début : il bâille, les rideaux se ferment, il prend son doudou, puis il dort', () => {
    const m = place(0);
    expect(m.animator.currentClip).toBe(sieste_installe);
    expect(rideau(m)).toBeCloseTo(1, 2);
    expect(doudou(m).parent).not.toBe(m.rig.joints.chest);
    avance(m, SIESTE_T.fermeTo + 0.4);
    expect(rideau(m)).toBeCloseTo(2.1, 2);
    expect(soleil(m)!.visible).toBe(true);
    avance(m, SIESTE_T.prendTo - SIESTE_T.fermeTo);
    expect(doudou(m).parent).toBe(m.rig.joints.chest);
    expect(m.compte.zzz).toBe(0);
    avance(m, sieste_installe.duration - SIESTE_T.prendTo + 1);
    expect(m.animator.currentClip).toBe(sieste_dort);
    avance(m, 4);
    expect(m.compte.zzz).toBeGreaterThan(1);
  });

  it('horloge rallumée en plein milieu : rideaux déjà tirés, il dort déjà avec son doudou', () => {
    for (const p of [SIESTE_INSTALLE_MAX + 0.01, 0.5, SIESTE_REVEIL_FROM - 0.01]) {
      const m = place(p);
      expect(m.animator.currentClip, `à ${p}`).toBe(sieste_dort);
      expect(rideau(m), `à ${p}`).toBeCloseTo(2.1, 5);
      expect(m.rig.root.rotation.x, 'couché').toBeLessThan(-0.9);
      expect(doudou(m).parent, `à ${p}`).toBe(m.rig.joints.chest);
    }
  });

  it('il dort deux boucles entières : le doudou reste contre lui, la couette respire', () => {
    const m = place(0.5);
    const d = new THREE.Vector3();
    const b = new THREE.Vector3();
    let [min, max, loin] = [9, 0, 0];
    avance(m, 2 * sieste_dort.duration, () => {
      doudou(m).getWorldPosition(d);
      m.rig.joints.chest.getWorldPosition(b);
      loin = Math.max(loin, Number.isFinite(d.x) ? d.distanceTo(b) : Infinity);
      min = Math.min(min, m.house.parts.couette!.scale.y);
      max = Math.max(max, m.house.parts.couette!.scale.y);
      if (rideau(m) < 2.09) throw new Error('les rideaux se sont rouverts');
    });
    expect(loin).toBeLessThan(0.6);
    expect(min, 'la couette reste remontée').toBeGreaterThanOrEqual(1.2);
    expect(max - min).toBeGreaterThan(0.05);
    expect(max).toBeLessThan(1.45);
    expect(m.animator.currentClip).toBe(sieste_dort);
  });

  it('endormi, sur le dos comme sur le côté : une patte tient le doudou, qui dépasse de la couette', () => {
    const m = place(0.5);
    const d = new THREE.Vector3();
    const h = new THREE.Vector3();
    const couette = m.house.parts.couette!;
    avance(m, sieste_dort.duration, () => {
      const t = m.animator.clipTime;
      doudou(m).getWorldPosition(d);
      m.rig.sockets.handL.getWorldPosition(h);
      expect(h.distanceTo(d), `patte à ${t.toFixed(1)} s`).toBeLessThan(0.19);
      // Dessus de la couette : 0,22 au-dessus de son origine, à l'échelle du moment.
      const dessus = couette.getWorldPosition(h).y + 0.22 * couette.scale.y;
      expect(d.y, `doudou à ${t.toFixed(1)} s`).toBeGreaterThan(dessus);
    });
  });

  it('ses oreilles ne traversent ni le mur, ni l\'appui de la fenêtre, ni les rideaux', () => {
    // Devant la tête de lit, l'appui de la fenêtre et les rideaux (à 1 cm près). Une oreille qui bascule peut
    // frôler l'appui un court instant.
    const limite = (y: number): number => (y < 4.18 ? -1.86 : y < 4.26 ? -1.78 : -1.805);
    const v = new THREE.Vector3();
    for (const p of [0, 0.5, 0.97, 0.99]) {
      const m = place(p);
      const pieces: THREE.Mesh[] = [];
      for (const o of [m.rig.joints.earL1, m.rig.joints.earR1]) o.traverse((x) => x instanceof THREE.Mesh && pieces.push(x));
      expect(pieces.length).toBeGreaterThan(0);
      let image = 0;
      const fautes: string[] = [];
      avance(m, p === 0.5 ? sieste_dort.duration : 13, () => {
        if (image++ % 6) return;
        const dedans = pieces.some((o) => {
          const pos = o.geometry.getAttribute('position');
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            if (v.z < limite(v.y)) return true;
          }
          return false;
        });
        if (dedans) fautes.push(`${m.animator.currentClip?.name} ${m.animator.clipTime.toFixed(1)} s (y ${v.y.toFixed(2)}, z ${v.z.toFixed(2)})`);
      });
      // Une image sur six, à 30 images/s : deux relevés = 0,4 s.
      expect(fautes.length, `à ${p} : ${fautes.join(', ')}`).toBeLessThanOrEqual(2);
    }
  });

  it('à la fin du créneau : il se réveille, les rideaux s\'ouvrent, le doudou retrouve sa place', () => {
    const m = setup();
    const avant = photo(m);
    place(0.9, m);
    avance(m, 20);
    m.director.setProgress(SIESTE_REVEIL_FROM + 0.001);
    avance(m, 0.1);
    expect(m.animator.currentClip).toBe(sieste_reveille);
    const zzz = m.compte.zzz;
    avance(m, sieste_reveille.duration + 1);
    expect(m.animator.currentClip).toBe(sieste_eveille);
    expect(m.compte.zzz, 'plus de Zzz une fois réveillé').toBe(zzz);
    expect(rideau(m)).toBeCloseTo(1, 5);
    expect(soleil(m)!.visible).toBe(false);
    commeAvant(avant.filter((a) => a.o === doudou(m)), 'réveillé');
    // Il reste au lit, éveillé, jusqu'à ce que le Director le fasse se lever.
    avance(m, 30);
    expect(m.animator.currentClip).toBe(sieste_eveille);
  });

  it('réveillé alors qu\'il était sur le côté : ni les rideaux ni le doudou ne sautent', () => {
    const m = place(0.9);
    avance(m, 30);
    m.director.setProgress(0.97);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    doudou(m).getWorldPosition(p);
    let r = rideau(m);
    avance(m, sieste_reveille.duration, () => {
      doudou(m).getWorldPosition(q);
      expect(q.distanceTo(p), `doudou à ${m.animator.clipTime.toFixed(2)} s`).toBeLessThan(0.1);
      expect(Math.abs(rideau(m) - r)).toBeLessThan(0.08);
      p.copy(q);
      r = rideau(m);
    });
  });

  it('horloge rallumée dans les dernières secondes : il est déjà réveillé, rideaux ouverts', () => {
    const m = place(SIESTE_REVEIL_FAIT + 0.005);
    expect(m.animator.currentClip).toBe(sieste_eveille);
    expect(rideau(m)).toBeCloseTo(1, 5);
    expect(doudou(m).parent).not.toBe(m.rig.joints.chest);
  });

  it('progression du créneau précédent encore affichée à l\'arrivée : il s\'endort quand même normalement', () => {
    const m = setup();
    m.director.setProgress(1);
    m.director.setTarget(SIESTE(), { snap: true });
    avance(m, 0.1);
    m.director.setProgress(0);
    avance(m, 0.2);
    expect(m.animator.currentClip).toBe(sieste_installe);
    expect(rideau(m)).toBeLessThan(1.1);
  });

  it('l\'heure reculée pendant le réveil le rendort', () => {
    const m = place(0.97);
    avance(m, 9);
    m.director.setProgress(0.5);
    avance(m, 3);
    expect(m.animator.currentClip).toBe(sieste_dort);
    expect(rideau(m)).toBeCloseTo(2.1, 2);
    expect(doudou(m).parent).toBe(m.rig.joints.chest);
  });

  it('on le touche : ses oreilles frémissent, il ne se réveille pas', () => {
    const m = place(0.5);
    avance(m, 5);
    const t = m.animator.clipTime;
    expect(m.director.react()).toBe(true);
    avance(m, 2);
    expect(m.animator.currentClip).toBe(sieste_dort);
    expect(m.animator.clipTime).toBeCloseTo(t + 2, 1);
    expect(rideau(m)).toBeCloseTo(2.1, 5);
  });

  // [progression, secondes passées] : en bâillant, en prenant le doudou, endormi, sur le côté, au réveil…
  const DEPARTS: [number, number][] = [[0, 2], [0, 6.4], [0, 10], [0.5, 3], [0.5, 17.5], [0.5, 30], [0.97, 4], [0.97, 6.5], [0.99, 3]];
  for (const [p, secs] of DEPARTS) {
    it(`partir ${secs} s après être arrivé à ${p} du créneau remet rideaux, couette et doudou exactement en place`, () => {
      for (const snap of [true, false]) {
        const m = setup();
        const avant = photo(m);
        place(p, m);
        avance(m, secs);
        m.director.setTarget(AILLEURS(), { snap });
        avance(m, snap ? 0.1 : 6);
        commeAvant(avant, snap ? 'placement direct' : 'à pied');
        expect(soleil(m), 'le soleil des rideaux est retiré').toBeUndefined();
      }
    });
  }

  it('3D reconstruite à 03:00 (sans sortie de scène) : la lumière des rideaux suit la nouvelle maison', () => {
    const ancien = place(0.5);
    expect(soleil(ancien)).toBeDefined();
    const neuf = place(0);
    expect(soleil(neuf)).toBeDefined();
    expect(soleil(ancien)).toBeUndefined();
    expect(rideau(neuf)).toBeLessThan(1.1);
    avance(neuf, SIESTE_T.fermeTo + 0.5);
    expect(soleil(neuf)!.visible).toBe(true);
  });
});
