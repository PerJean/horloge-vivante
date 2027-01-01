import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import { CLIPS_DEHORS } from '../../src/anim/clips/dehors';
import { compileClip } from '../../src/anim/compile';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny, createCopain, createMaitresse, createMaman, createPapa } from '../../src/characters/rig';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { DEHORS_PLACES, DEHORS_STAGES, STAGES_DEHORS } from '../../src/scene/stages/dehors';
import type { Stage, StageEntry } from '../../src/scene/stages/types';
import { targetAt } from '../../src/scene/staging';
import { createVillage } from '../../src/scene/village/Village';

/** Monde minimal sous Node : maison, village (sans textures), lapin, metteur en scène avec les autres personnages. */
function setup() {
  const scene = new THREE.Scene();
  const house = createHouse();
  scene.add(house.group);
  const village = createVillage({ textures: () => null });
  scene.add(village.group);
  const rig = createBunny();
  scene.add(rig.root);
  const animator = new Animator(rig, { props: house.props, seed: 1 });
  const hopper = new Hopper(rig, animator);
  const camera = new CameraRig();
  camera.setViewport(1180, 820);
  const fx = createFx(scene);
  const anchors = new Map<string, AnchorInfo>();
  // Ancres de la maison (pour rentrer à la maison en fin de test), puis celles du village.
  for (const [id, a] of Object.entries(house.anchors)) {
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, standPos: a.pos, nav: false });
  }
  for (const [id, a] of Object.entries(village.anchors)) {
    const seated = a.posture !== 'stand' && a.posture !== 'sitFloor';
    // Point au sol devant une assise (comme World.ts).
    const standPos: [number, number, number] = seated
      ? [a.pos[0] + Math.sin(a.rotY) * 0.5, Math.max(0, a.pos[1] - 0.5), a.pos[2] + Math.cos(a.rotY) * 0.5]
      : [a.pos[0], a.pos[1], a.pos[2]];
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, standPos, nav: false });
  }
  const calls = { bell: 0, candle: [] as number[] };
  let made = 0;
  /** Dernier personnage créé pour chacun (le metteur en scène n'expose pas ses figurants). */
  const extras = new Map<string, { rig: ReturnType<typeof createBunny>; animator: Animator }>();
  const director = new Director({
    scene,
    rig,
    animator,
    hopper,
    camera,
    fx,
    props: house.props,
    parts: { ...village.parts, ...house.parts },
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => village.shots[id] ?? house.shots[id] ?? null,
    route: (r) => (r === 'voiture' ? [] : village.paths[r]),
    village: {
      setGate: (v) => village.setGate(v),
      ringBell: (s) => {
        calls.bell++;
        village.ringBell(s);
      },
      setCandle: (v) => {
        calls.candle.push(v);
        village.setCandle(v);
      },
      setChurchDoor: (v) => village.setChurchDoor(v),
    },
    makeExtra: (who) => {
      const r = who === 'maman' ? createMaman() : who === 'papa' ? createPapa() : who === 'maitresse' ? createMaitresse() : createCopain(who);
      const e = { rig: r, animator: new Animator(r, { seed: 2 + made++ }) };
      extras.set(who, e);
      return e;
    },
  });
  return { director, rig, animator, village, calls, scene, extras };
}

const planning = defaultPlanning();
const at = (iso: string) => {
  const now = new Date(iso);
  return targetAt(planning, resolveAt(planning, now), now);
};

/** Les moments du jour d'école et du dimanche couverts par ce groupe. */
const MOMENTS = [
  { iso: '2027-01-11T08:15:00', activity: 'ecole', phase: 'arrivee', stage: DEHORS_STAGES.ARRIVEE },
  { iso: '2027-01-11T09:30:00', activity: 'ecole', phase: 'classe', stage: DEHORS_STAGES.CLASSE },
  { iso: '2027-01-11T10:05:00', activity: 'ecole', phase: 'recre', stage: DEHORS_STAGES.RECRE_BALLON },
  { iso: '2027-01-11T12:15:00', activity: 'cantine', phase: 'cantine', stage: DEHORS_STAGES.CANTINE },
  { iso: '2027-01-11T13:00:00', activity: 'cantine', phase: 'recre', stage: DEHORS_STAGES.RECRE_TOBOGGAN },
  { iso: '2027-01-11T15:05:00', activity: 'ecole', phase: 'recre', stage: DEHORS_STAGES.RECRE_BALLON },
  { iso: '2027-01-11T16:20:00', activity: 'ecole', phase: 'sortie', stage: DEHORS_STAGES.SORTIE },
  { iso: '2027-01-17T09:45:00', activity: 'eglise', phase: null, stage: DEHORS_STAGES.EGLISE },
  { iso: '2027-01-17T11:08:00', activity: 'eglise', phase: null, stage: DEHORS_STAGES.CIERGES },
] as const;

const resolveStage = (e: StageEntry | undefined, target: ReturnType<typeof at>): Stage | null =>
  !e ? null : typeof e === 'function' ? e({ target, posture: 'stand' }) : e;

describe('école et église : mises en scène', () => {
  it('chaque phase a sa mise en scène (et la bonne)', () => {
    for (const m of MOMENTS) {
      const target = at(m.iso);
      expect(target.activity, m.iso).toBe(m.activity);
      expect(target.phase ?? null, m.iso).toBe(m.phase);
      const st = resolveStage(STAGES_DEHORS[target.activity], target);
      expect(st, m.iso).toBe(m.stage);
      expect(st!.program.length, m.iso).toBeGreaterThan(0);
    }
  });

  it('chaque clip compile, a une durée et des instants bien ordonnés', () => {
    const names = new Set<string>();
    for (const [key, def] of Object.entries(CLIPS_DEHORS)) {
      expect(() => compileClip(def), key).not.toThrow();
      expect(def.duration, key).toBeGreaterThan(0);
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i]!.t, `${key} clé ${i}`).toBeGreaterThanOrEqual(def.keys[i - 1]!.t);
      for (const k of def.keys) expect(k.t, key).toBeLessThanOrEqual(def.duration + 1e-9);
      expect(names.has(def.name) && def.name !== key, `nom en double ${def.name}`).toBe(false);
      names.add(def.name);
    }
    // Les programmes des mises en scène et des personnages ne jouent que des clips qui compilent.
    for (const st of Object.values(DEHORS_STAGES)) {
      for (const p of [...st.program, ...(st.extras ?? []).flatMap((x) => x.program)]) expect(() => compileClip(p.clip), p.clip.name).not.toThrow();
    }
  });

  it('les autres personnages sont près des ancres du village, sans se marcher dessus', () => {
    const village = createVillage({ textures: () => null });
    // La maîtresse de la cour se tient en retrait, côté portail (le portail lui-même est hors du plan de la
    // cour) : on lui laisse un peu plus de marge par rapport à l'ancre du copain voisin.
    const MARGE: Partial<Record<keyof typeof DEHORS_PLACES, number>> = { cour_maitresse: 2.0 };
    for (const [k, p] of Object.entries(DEHORS_PLACES)) {
      const a = village.anchors[p.near];
      expect(a, `${k} → ${p.near}`).toBeTruthy();
      const d = Math.hypot(p.pos[0] - a!.pos[0], p.pos[2] - a!.pos[2]);
      expect(d, `${k} à ${d.toFixed(2)} de ${p.near}`).toBeLessThan(MARGE[k as keyof typeof DEHORS_PLACES] ?? 1.2);
    }
    // Dans chaque scène : au moins 0,55 entre deux personnages (lapin compris, à son ancre).
    for (const m of MOMENTS) {
      const target = at(m.iso);
      const anchor = village.anchors[target.anchor]!;
      const pts = [{ who: 'lapin', pos: anchor.pos }, ...(m.stage.extras ?? []).map((x) => ({ who: x.who, pos: x.pos }))];
      const whos = new Set<string>();
      for (const x of m.stage.extras ?? []) {
        expect(whos.has(x.who), `${m.iso} : ${x.who} en double`).toBe(false);
        whos.add(x.who);
      }
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i]!;
          const b = pts[j]!;
          const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
          expect(d, `${m.iso} : ${a.who}–${b.who} à ${d.toFixed(2)}`).toBeGreaterThan(0.55);
        }
      }
    }
  });

  it('le metteur en scène joue chaque phase 60 s sans erreur, et exit() remet le décor', () => {
    for (const m of MOMENTS) {
      const { director, village, calls, scene, extras } = setup();
      const ball = village.parts.ecole_ballon!;
      const ballHome = ball.position.clone();
      director.setTarget(at(m.iso), { snap: true });
      expect(director.state().anchor, m.iso).toBe(at(m.iso).anchor);
      const pos = new THREE.Vector3();
      const seen = { dessin: false, crayon: false };
      for (let t = 0; t < 60; t += 1 / 30) {
        director.update(1 / 30);
        if (scene.getObjectByName('dessin')?.visible) seen.dessin = true;
        scene.traverse((o) => {
          if (o.name === 'crayon' && o.visible) seen.crayon = true;
        });
        // Les personnages restent dans le monde (pas de NaN, pas de fuite au loin).
        for (const x of m.stage.extras ?? []) {
          const e = extras.get(x.who);
          expect(e, `${m.iso} ${x.who}`).toBeTruthy();
          e!.rig.root.getWorldPosition(pos);
          expect(Number.isFinite(pos.x + pos.y + pos.z), `${m.iso} ${x.who}`).toBe(true);
          expect(Math.hypot(pos.x - x.pos[0], pos.z - x.pos[2]), `${m.iso} ${x.who} s'éloigne`).toBeLessThan(4.5);
        }
      }
      // En classe : on voit les crayons (il écrit) et son dessin brandi dans la première minute.
      if (m.stage === DEHORS_STAGES.CLASSE) expect(seen, m.iso).toEqual({ dessin: true, crayon: true });
      if (m.stage === DEHORS_STAGES.EGLISE) expect(calls.bell).toBeGreaterThan(0);
      if (m.stage === DEHORS_STAGES.CIERGES) expect(Math.max(...calls.candle)).toBeCloseTo(1, 3);
      if (m.stage === DEHORS_STAGES.RECRE_BALLON || m.stage === DEHORS_STAGES.RECRE_TOBOGGAN) {
        expect(ball.position.distanceTo(ballHome), 'le ballon a joué').toBeGreaterThan(0.1);
      }
      // On rentre à la maison : le décor revient à la normale.
      director.setTarget(at('2027-01-11T19:00:00'), { snap: true });
      director.update(1 / 30);
      expect(ball.position.distanceTo(ballHome), `${m.iso} ballon rangé`).toBeLessThan(1e-6);
      if (m.stage === DEHORS_STAGES.CIERGES) expect(calls.candle[calls.candle.length - 1]).toBe(0);
      // Accessoires de la mise en scène rangés : plus de dessin dans la scène, plus de crayon visible.
      expect(scene.getObjectByName('dessin'), `${m.iso} dessin rangé`).toBeUndefined();
      let crayon = false;
      scene.traverse((o) => {
        if (o.name === 'crayon' && o.visible) crayon = true;
      });
      expect(crayon, `${m.iso} crayons rangés`).toBe(false);
    }
  }, 30_000); // environ 2 s au repos, mais plus de 5 s sur une machine chargée
});
