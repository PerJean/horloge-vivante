import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import {
  BAL_T, CLIPS_JEUX, LIRE_LIVRE, RANGE_T, SABLE_T, TRAIN_T, XYLO_NOTES, XYLO_T, dehors_balance, jouer_fini, jouer_range, jouer_train, jouer_xylo,
  lire_rit,
} from '../../src/anim/clips/jeux';
import { compileClip } from '../../src/anim/compile';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny, createMaman } from '../../src/characters/rig';
import type { ActivityId } from '../../src/core/activities/types';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { STAGES_JEUX } from '../../src/scene/stages/jeux';
import type { Stage, StageEntry } from '../../src/scene/stages/types';
import { targetAt, type Target } from '../../src/scene/staging';

/** Monde minimal sous Node : la maison, le jardin, le lapin et le metteur en scène. */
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
  for (const [id, a] of Object.entries(house.anchors)) {
    const parent = id === 'jar.balancoire' ? { parent: 'balancoire_siege' } : {};
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, standPos: a.pos, nav: false, ...parent });
  }
  const director = new Director({
    scene,
    rig,
    animator,
    hopper: new Hopper(rig, animator),
    camera,
    fx: createFx(scene),
    props: house.props,
    parts: house.parts,
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => house.shots[id] ?? null,
    route: () => [],
    makeExtra: () => {
      const r = createMaman();
      return { rig: r, animator: new Animator(r, { seed: 2 }) };
    },
  });
  return { director, rig, animator, house, scene };
}

const planning = defaultPlanning();
const at = (iso: string): Target => {
  const now = new Date(iso);
  return targetAt(planning, resolveAt(planning, now), now);
};
/** Temps libre n'est pas dans l'emploi du temps par défaut : on part du créneau « jouer » (même tapis). */
const libre = (): Target => ({ ...at('2027-01-11T17:10:00'), activity: 'temps_libre', key: 'temps_libre|sal.tapis' });

const SCENES: { nom: string; activity: ActivityId; target: () => Target; anchor: string }[] = [
  { nom: 'jouer', activity: 'jouer', target: () => at('2027-01-11T17:10:00'), anchor: 'sal.tapis' },
  { nom: 'lire', activity: 'lire', target: () => at('2027-01-11T18:05:00'), anchor: 'sal.fauteuil' },
  { nom: 'balançoire', activity: 'jouer_dehors', target: () => at('2027-01-13T14:32:00'), anchor: 'jar.balancoire' },
  { nom: 'potager', activity: 'jouer_dehors', target: () => at('2027-01-13T13:17:00'), anchor: 'jar.potager' },
  { nom: 'bac à sable', activity: 'jouer_dehors', target: () => at('2027-01-13T13:32:00'), anchor: 'jar.bac_sable' },
  { nom: 'temps libre', activity: 'temps_libre', target: libre, anchor: 'sal.tapis' },
];

const stageOf = (e: StageEntry | undefined, target: Target, posture: 'sit' | 'sitFloor' | 'stand'): Stage =>
  (typeof e === 'function' ? e({ target, posture }) : e) as Stage;

/** Photographie du décor : parent, place, rotation, taille et visibilité de chaque objet et partie mobile. */
function photo(house: ReturnType<typeof createHouse>): Map<string, { o: THREE.Object3D; parent: THREE.Object3D | null; v: number[]; visible: boolean }> {
  const m = new Map<string, { o: THREE.Object3D; parent: THREE.Object3D | null; v: number[]; visible: boolean }>();
  const add = (k: string, o: THREE.Object3D): void => {
    m.set(k, { o, parent: o.parent, v: [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()], visible: o.visible });
  };
  for (const n of house.props.names()) {
    const o = house.props.get(n)!;
    add(n, o);
    // (la feuille qui tourne est cachée au repos ; son angle est recalculé à chaque page)
    o.traverse((c) => c !== o && c.name && c.name !== 'livre_feuille' && add(`${n}/${c.name}`, c));
  }
  // (le poisson nage et les lampes vivent leur vie : on ne regarde que les parties touchées par ce groupe)
  for (const n of ['balancoire', 'balancoire_siege', 'coffre_couvercle']) add(`part:${n}`, house.parts[n]!);
  add('part:balancoire_corps', house.parts.balancoire!.getObjectByName('balancoire_corps')!);
  return m;
}

describe('jouer, lire, temps libre, jouer dehors', () => {
  it('chaque clip compile, a une durée et des instants bien ordonnés', () => {
    for (const [key, def] of Object.entries(CLIPS_JEUX)) {
      expect(def.name).toBe(key);
      expect(() => compileClip(def), key).not.toThrow();
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i]!.t, `${key} clé ${i}`).toBeGreaterThanOrEqual(def.keys[i - 1]!.t);
      for (const list of [def.keys, def.faceKeys ?? [], def.events ?? []]) {
        for (const k of list) expect(k.t, key).toBeLessThanOrEqual(def.duration + 1e-9);
      }
      for (let i = 1; i < (def.faceKeys ?? []).length; i++) expect(def.faceKeys![i]!.t, `${key} visage ${i}`).toBeGreaterThanOrEqual(def.faceKeys![i - 1]!.t);
    }
  });

  it('les repères des objets tiennent dans leurs clips', () => {
    for (const [clip, tr] of LIRE_LIVRE) {
      for (let i = 1; i < tr.keys.length; i++) expect(tr.keys[i]![0], clip.name).toBeGreaterThan(tr.keys[i - 1]![0]);
      expect(tr.keys[tr.keys.length - 1]![0], clip.name).toBeLessThanOrEqual(clip.duration);
      if (tr.page) expect(tr.page[1], clip.name).toBeLessThan(clip.duration);
    }
    for (const n of XYLO_NOTES) expect(n[0]).toBeLessThan(XYLO_T.bravo);
    expect(RANGE_T.debut + RANGE_T.pas * (RANGE_T.n - 1) + RANGE_T.tombe).toBeLessThan(RANGE_T.ferme + 0.4);
    expect(SABLE_T.leve[0]).toBeGreaterThan(SABLE_T.retourne[1]);
    expect(dehors_balance.duration).toBeCloseTo(BAL_T.periode * BAL_T.n, 6);
  });

  it('chaque coin du jardin a sa propre mise en scène, chaque jouet dure au moins 40 s', () => {
    const coins = SCENES.filter((s) => s.activity === 'jouer_dehors').map((s) => stageOf(STAGES_JEUX.jouer_dehors, s.target(), 'stand'));
    expect(new Set(coins).size).toBe(3);
    const prog = stageOf(STAGES_JEUX.jouer, at('2027-01-11T17:10:00'), 'sitFloor').program;
    const duree = (f: (n: string) => boolean): number => prog.filter((p) => f(p.clip.name)).reduce((s, p) => s + (p.secs ?? p.clip.duration), 0);
    expect(duree((n) => n === 'jouer_tour')).toBeGreaterThanOrEqual(40);
    expect(duree((n) => n === jouer_train.name)).toBeGreaterThanOrEqual(40);
    expect(duree((n) => n === jouer_xylo.name)).toBeGreaterThanOrEqual(40);
    expect(TRAIN_T.duree).toBe(jouer_train.duration);
  });

  for (const s of SCENES) {
    it(`${s.nom} : 60 s sans erreur à 0,1, 0,5 et 0,95 du créneau, puis tout est rangé`, () => {
      for (const p of [0.1, 0.5, 0.95]) {
        const { director, house, rig, scene } = setup();
        scene.updateMatrixWorld(true);
        const avant = photo(house);
        const enfants = rig.root.children.length;
        const spread = house.props.book.spread;
        director.setProgress(p);
        director.setTarget(s.target(), { snap: true });
        expect(director.state().anchor, s.nom).toBe(s.anchor);
        for (let t = 0; t < 60; t += 1 / 24) {
          director.update(1 / 24);
          scene.updateMatrixWorld(true);
          for (const n of ['livre', 'arrosoir', 'carotte', 'baguette', 'xylophone']) {
            const o = house.props.get(n)!;
            expect(Number.isFinite(o.position.x + o.position.y + o.position.z + o.quaternion.w), `${s.nom} ${n} à ${t.toFixed(2)} s`).toBe(true);
          }
        }
        // On part ailleurs (au lit) : objets rendus, parties mobiles au repos, rien d'accroché au lapin.
        director.setTarget(at('2027-01-11T23:00:00'), { snap: true });
        for (const [k, a] of avant) {
          expect(a.o.parent, `${s.nom} ${p} : parent de ${k}`).toBe(a.parent);
          expect(a.o.visible, `${s.nom} ${p} : visibilité de ${k}`).toBe(a.visible);
          const v = [...a.o.position.toArray(), ...a.o.quaternion.toArray(), ...a.o.scale.toArray()];
          v.forEach((x, i) => expect(x, `${s.nom} ${p} : ${k} [${i}]`).toBeCloseTo(a.v[i]!, 5));
        }
        expect(house.props.book.spread).toBe(spread);
        expect(rig.root.children.length, `${s.nom} ${p} : accessoires laissés sur le lapin`).toBe(enfants);
      }
    });
  }

  it('jouer : partir au milieu de la tour, du train ou du xylophone remet tous les jouets à leur place', () => {
    const vus = new Set<string>();
    for (const fin of [6, 18, 55, 62, 71, 104, 109, 118]) {
      const { director, animator, house, rig, scene } = setup();
      scene.updateMatrixWorld(true);
      const avant = photo(house);
      const enfants = rig.root.children.length;
      director.setProgress(0.4);
      director.setTarget(at('2027-01-11T17:10:00'), { snap: true });
      for (let t = 0; t < fin; t += 1 / 24) {
        director.update(1 / 24);
        scene.updateMatrixWorld(true);
      }
      vus.add(animator.currentClip?.name ?? '');
      director.setTarget(at('2027-01-11T23:00:00'), { snap: true });
      for (const [k, a] of avant) {
        expect(a.o.parent, `sortie à ${fin} s : parent de ${k}`).toBe(a.parent);
        expect(a.o.visible, `sortie à ${fin} s : visibilité de ${k}`).toBe(a.visible);
        const v = [...a.o.position.toArray(), ...a.o.quaternion.toArray(), ...a.o.scale.toArray()];
        v.forEach((x, i) => expect(x, `sortie à ${fin} s : ${k} [${i}]`).toBeCloseTo(a.v[i]!, 5));
      }
      expect(rig.root.children.length).toBe(enfants);
    }
    for (const n of ['jouer_tour', 'jouer_train', 'jouer_xylo']) expect([...vus], n).toContain(n);
  });

  it('on le touche pendant qu\'il joue : il rit, puis reprend, et tout est rendu en partant', () => {
    for (const s of SCENES) {
      const { director, house, rig, scene } = setup();
      scene.updateMatrixWorld(true);
      const avant = photo(house);
      const enfants = rig.root.children.length;
      director.setProgress(s.nom === 'jouer' ? 0.96 : 0.4);
      director.setTarget(s.target(), { snap: true });
      let touches = 0;
      for (let i = 0; i < 40 * 24; i++) {
        if (i % 100 === 60 && director.react()) touches++;
        director.update(1 / 24);
        scene.updateMatrixWorld(true);
      }
      expect(touches, s.nom).toBeGreaterThan(3);
      director.setTarget(at('2027-01-11T23:00:00'), { snap: true });
      for (const [k, a] of avant) {
        expect(a.o.parent, `${s.nom} : parent de ${k}`).toBe(a.parent);
        expect(a.o.visible, `${s.nom} : visibilité de ${k}`).toBe(a.visible);
        const v = [...a.o.position.toArray(), ...a.o.quaternion.toArray(), ...a.o.scale.toArray()];
        v.forEach((x, i) => expect(x, `${s.nom} : ${k} [${i}]`).toBeCloseTo(a.v[i]!, 5));
      }
      expect(rig.root.children.length, s.nom).toBe(enfants);
    }
  });

  it('xylophone : la boule de la baguette est sur la lame au moment de chaque note', () => {
    const { director, animator, house, scene } = setup();
    scene.updateMatrixWorld(true);
    director.setProgress(0.3);
    director.setTarget(at('2027-01-11T17:10:00'), { snap: true });
    const boule = new THREE.Vector3();
    const lame = new THREE.Vector3();
    let avant = -1;
    const ecarts: number[] = [];
    for (let t = 0; t < 180 && ecarts.length < XYLO_NOTES.length; t += 1 / 60) {
      director.update(1 / 60);
      scene.updateMatrixWorld(true);
      if (animator.currentClip !== jouer_xylo) continue;
      const c = animator.clipTime;
      for (const n of XYLO_NOTES) {
        if (!(avant < n[0] && c >= n[0])) continue;
        house.props.get(n[2] ? 'baguette2' : 'baguette')!.localToWorld(boule.set(0, 0.22, 0));
        // dessus de la lame (repère du xylophone), à un rayon de boule près
        house.props.get('xylophone')!.localToWorld(lame.set(-0.18 + n[1] * 0.09, 0.078, 0));
        ecarts.push(boule.distanceTo(lame));
      }
      avant = c;
    }
    expect(ecarts.length).toBe(XYLO_NOTES.length);
    // (rayon de la boule : 3 cm ; la baguette suit la patte avec une image de retard, d'où la tolérance)
    ecarts.forEach((e, i) => expect(e, `note ${i}`).toBeLessThan(0.08));
  });

  it('jouer : dans les dernières minutes il range tout dans le coffre, puis le couvercle se referme', () => {
    const { director, animator, house, scene } = setup();
    scene.updateMatrixWorld(true);
    director.setProgress(0.5);
    director.setTarget(at('2027-01-11T17:10:00'), { snap: true });
    for (let t = 0; t < 12; t += 1 / 24) director.update(1 / 24);
    expect(animator.currentClip?.name).toBe('jouer_tour');
    // L'heure avance au beau milieu de la tour : le rangement commence.
    director.setProgress(0.96);
    let ouvert = 0;
    for (let t = 0; t < RANGE_T.duree + 2; t += 1 / 24) {
      director.update(1 / 24);
      scene.updateMatrixWorld(true);
      if (t < RANGE_T.duree - 1) expect(animator.currentClip, `à ${t.toFixed(1)} s`).toBe(jouer_range);
      ouvert = Math.min(ouvert, house.parts.coffre_couvercle!.rotation.x);
    }
    expect(ouvert).toBeLessThan(-1.8);
    expect(animator.currentClip).toBe(jouer_fini);
    expect(house.parts.coffre_couvercle!.rotation.x).toBeCloseTo(0, 5);
    for (let i = 0; i < 6; i++) expect(house.props.get('cubes')!.getObjectByName(`cube${i}`)!.visible, `cube${i}`).toBe(false);
    for (const n of ['loco', 'wagon1', 'wagon2', 'rail']) expect(house.props.get('train')!.getObjectByName(n)!.visible, n).toBe(false);
    expect(house.props.get('xylophone')!.visible).toBe(false);
  });

  /** Avance de `secs` secondes (pas de 1/30 s) en rafraîchissant les matrices. */
  const avance = (m: ReturnType<typeof setup>, secs: number, chaque?: () => void): void => {
    for (let k = 0; k < Math.round(secs * 30); k++) {
      m.director.update(1 / 30);
      m.scene.updateMatrixWorld(true);
      chaque?.();
    }
  };

  it('on le touche en plein geste : les objets restent en place, puis il reprend où il en était', () => {
    // [scène, instant du toucher, objet tenu, vérification pendant le rire]
    const cas: { nom: string; fin: number; tient: (m: ReturnType<typeof setup>) => boolean }[] = [
      { nom: 'potager', fin: 5, tient: (m) => m.house.props.get('arrosoir')!.parent === m.rig.sockets.handR },
      { nom: 'potager', fin: 11.5 + 8.5, tient: (m) => m.house.props.get('carotte')!.parent === m.rig.sockets.handR },
      { nom: 'jouer', fin: 3.4 + 6.3, tient: (m) => m.rig.sockets.handL.getObjectByName('cube1') !== undefined },
      { nom: 'bac à sable', fin: 17, tient: (m) => m.rig.root.getObjectByName('jeu_pate')?.visible === true },
      { nom: 'lire', fin: 7, tient: (m) => m.animator.currentClip === lire_rit && m.house.props.get('livre')!.parent === m.rig.root },
    ];
    for (const c of cas) {
      const s = SCENES.find((x) => x.nom === c.nom)!;
      const m = setup();
      m.scene.updateMatrixWorld(true);
      m.director.setProgress(0.4);
      m.director.setTarget(s.target(), { snap: true });
      avance(m, c.fin);
      const clip = m.animator.currentClip;
      const t = m.animator.clipTime;
      if (c.nom !== 'lire') expect(c.tient(m), `${c.nom} à ${c.fin} s : objet tenu avant le toucher (${clip?.name} ${t.toFixed(2)})`).toBe(true);
      expect(m.director.react()).toBe(true);
      avance(m, 0.1);
      avance(m, 1.3, () => expect(c.tient(m), `${c.nom} à ${c.fin} s : objet gardé pendant le rire`).toBe(true));
      avance(m, 0.5);
      expect(m.animator.currentClip, c.nom).toBe(clip);
      expect(m.animator.clipTime, `${c.nom} : reprise à l'instant du toucher`).toBeGreaterThan(t);
      expect(m.animator.clipTime, `${c.nom} : reprise à l'instant du toucher`).toBeLessThan(t + 0.8);
    }
  });

  it('horloge rallumée dans la dernière minute : les jouets sont déjà rangés', () => {
    const m = setup();
    m.scene.updateMatrixWorld(true);
    m.director.setProgress(0.99);
    m.director.setTarget(at('2027-01-11T17:59:30'), { snap: true });
    avance(m, 1);
    expect(m.animator.currentClip).toBe(jouer_fini);
    for (let i = 0; i < 6; i++) expect(m.house.props.get('cubes')!.getObjectByName(`cube${i}`)!.visible, `cube${i}`).toBe(false);
    expect(m.house.props.get('xylophone')!.visible).toBe(false);
  });

  it('son visage reste tourné vers nous presque tout le temps', () => {
    const face = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (const s of SCENES) {
      for (const p of s.nom === 'jouer' ? [0.4, 0.955] : [0.4]) {
        const m = setup();
        m.scene.updateMatrixWorld(true);
        m.director.setProgress(p);
        m.director.setTarget(s.target(), { snap: true });
        let vu = 0;
        let n = 0;
        avance(m, p > 0.9 ? 30 : s.nom === 'jouer' ? 170 : 90, () => {
          // Axe du museau dans le repère du lapin : z > 0,6 = moins de 53° de profil.
          face.set(0, 0, 1).applyQuaternion(m.rig.joints.head.getWorldQuaternion(q)).applyQuaternion(m.rig.root.getWorldQuaternion(q).invert());
          n++;
          if (face.z > 0.6) vu++;
        });
        expect(vu / n, `${s.nom} (${p}) : visage visible`).toBeGreaterThan(0.93);
      }
    }
  });
});
