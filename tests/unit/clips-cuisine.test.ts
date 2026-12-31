import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import { CLIPS_CUISINE, PARENTS, PLACES, REPAS_T, miroir } from '../../src/anim/clips/cuisine';
import { compileClip } from '../../src/anim/compile';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny, createCopain, createMaitresse, createMaman, createPapa } from '../../src/characters/rig';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { CUISINE_STAGES, STAGES_CUISINE } from '../../src/scene/stages/cuisine';
import type { Stage, StageEntry } from '../../src/scene/stages/types';
import { targetAt } from '../../src/scene/staging';

/** Monde minimal sous Node : la maison, le lapin, le metteur en scène, Papa et Maman à la demande. */
function setup() {
  const scene = new THREE.Scene();
  const house = createHouse();
  scene.add(house.group);
  const rig = createBunny();
  scene.add(rig.root);
  const animator = new Animator(rig, { props: house.props, seed: 1 });
  const hopper = new Hopper(rig, animator);
  const camera = new CameraRig();
  camera.setViewport(1180, 820);
  const fx = createFx(scene);
  const anchors = new Map<string, AnchorInfo>();
  for (const [id, a] of Object.entries(house.anchors)) {
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, standPos: a.pos, nav: false });
  }
  const extras = new Map<string, { rig: ReturnType<typeof createBunny>; animator: Animator }>();
  const director = new Director({
    scene,
    rig,
    animator,
    hopper,
    camera,
    fx,
    props: house.props,
    parts: house.parts,
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => house.shots[id] ?? null,
    route: () => [],
    makeExtra: (who) => {
      const r = who === 'maman' ? createMaman() : who === 'papa' ? createPapa() : who === 'maitresse' ? createMaitresse() : createCopain(who);
      const e = { rig: r, animator: new Animator(r, { seed: 2 }) };
      extras.set(who, e);
      return e;
    },
  });
  return { director, rig, animator, house, scene, extras };
}

const planning = defaultPlanning();
const at = (iso: string) => {
  const now = new Date(iso);
  return targetAt(planning, resolveAt(planning, now), now);
};

const MOMENTS = [
  { iso: '2027-01-11T07:18:00', activity: 'petit_dej', stage: CUISINE_STAGES.petitDej },
  { iso: '2027-01-11T16:33:00', activity: 'gouter', stage: CUISINE_STAGES.gouter },
  { iso: '2027-01-13T12:05:00', activity: 'dejeuner', stage: CUISINE_STAGES.dejeunerSemaine },
  { iso: '2027-01-17T12:10:00', activity: 'dejeuner', stage: CUISINE_STAGES.dejeunerDimanche },
  { iso: '2027-01-11T19:05:00', activity: 'diner', stage: CUISINE_STAGES.diner },
] as const;

const OBJETS = ['bol', 'soupe', 'assiette', 'compote', 'verre_lait', 'tartine', 'pain_chocolat', 'cuillere', 'fourchette'];
const PARTIES = ['suspension', 'nappe_dimanche'];

/** État complet d'un objet : parent, transformation, visibilité, calque, et la même chose pour ses enfants. */
function etat(o: THREE.Object3D): unknown {
  return {
    parent: o.parent?.uuid,
    p: o.position.toArray().map((v) => +v.toFixed(5)),
    q: o.quaternion.toArray().map((v) => +v.toFixed(5)),
    s: o.scale.toArray().map((v) => +v.toFixed(5)),
    visible: o.visible,
    calque: o.layers.mask,
    enfants: o.children.map((c) => [c.name, c.visible, c.scale.toArray().map((v) => +v.toFixed(5))]),
  };
}

const resolveStage = (e: StageEntry | undefined, target: ReturnType<typeof at>): Stage | null =>
  !e ? null : typeof e === 'function' ? e({ target, posture: 'sit' }) : e;

const nomsDansLaScene = (scene: THREE.Object3D): string[] => {
  const out: string[] = [];
  scene.traverse((o) => {
    if (/_repas$|^moustache_chocolat$|^bouchee$/.test(o.name)) out.push(o.name);
  });
  return out;
};

describe('repas : clips et mises en scène', () => {
  it('chaque clip compile, avec des instants bien ordonnés', () => {
    const vus = new Set<string>();
    for (const [key, def] of Object.entries(CLIPS_CUISINE)) {
      expect(() => compileClip(def), key).not.toThrow();
      expect(def.name).toBe(key);
      expect(vus.has(key), `nom en double ${key}`).toBe(false);
      vus.add(key);
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i]!.t, `${key} clé ${i}`).toBeGreaterThanOrEqual(def.keys[i - 1]!.t);
      for (const f of [...def.keys, ...(def.faceKeys ?? []), ...(def.events ?? [])]) expect(f.t, key).toBeLessThanOrEqual(def.duration + 1e-9);
      // Les objets sont gérés par la mise en scène, jamais par les clips.
      expect(def.props ?? [], key).toEqual([]);
    }
  });

  it('chaque repas a sa mise en scène, et son programme dure au moins 60 s', () => {
    for (const m of MOMENTS) {
      const target = at(m.iso);
      expect(target.activity, m.iso).toBe(m.activity);
      const st = resolveStage(STAGES_CUISINE[target.activity], target);
      expect(st, m.iso).toBe(m.stage);
      const secs = st!.program.reduce((s, p) => s + (p.secs ?? p.clip.duration), 0);
      expect(secs, `${m.iso} : ${secs.toFixed(1)} s`).toBeGreaterThanOrEqual(60);
      expect(new Set(st!.program.map((p) => p.clip)).size, m.iso).toBeGreaterThanOrEqual(5);
    }
  });

  it('miroir : gauche et droite échangées, et deux fois = identité', () => {
    const p = { armL: { r: [0.1, 0.2, 0.3] as [number, number, number], p: [1, 2, 3] as [number, number, number] }, head: { r: [0.4, 0.5, 0.6] as [number, number, number] } };
    expect(miroir(p)).toEqual({ armR: { r: [0.1, -0.2, -0.3], p: [-1, 2, 3] }, head: { r: [0.4, -0.5, -0.6] } });
    expect(miroir(miroir(p))).toEqual(p);
  });

  // Un test par repas : 3 × 60 s simulées à 30 images/s, c'est long sur une machine chargée.
  for (const m of MOMENTS) {
    it(`${m.activity} (${m.iso}) joue 60 s à progress 0,1, 0,5 et 0,95 sans erreur, puis tout revient à sa place`, () => {
      for (const progress of [0.1, 0.5, 0.95]) {
        const tag = `${m.activity} ${m.iso} p=${progress}`;
        const { director, rig, animator, house, scene, extras } = setup();
        const objets = OBJETS.map((n) => [n, house.props.get(n)!] as const);
        const parties = PARTIES.map((n) => [n, house.parts[n]!] as const);
        const avant = [...objets, ...parties].map(([n, o]) => [n, etat(o)]);

        director.setProgress(progress);
        director.setTarget(at(m.iso), { snap: true });
        const joues = new Set<string>();
        const tenus = new Set<string>();
        const p = new THREE.Vector3();
        const main = new THREE.Vector3();
        for (let t = 0; t < 60; t += 1 / 30) {
          director.update(1 / 30);
          joues.add(animator.currentClip?.name ?? '');
          for (const [n, o] of objets) {
            if (!o.visible) continue;
            o.getWorldPosition(p);
            expect(Number.isFinite(p.x + p.y + p.z), `${tag} ${n}`).toBe(true);
            // Rien ne s'envole : tout reste autour de la table, au-dessus du plateau.
            expect(Math.hypot(p.x + 0.2, p.z + 0.95), `${tag} ${n} loin`).toBeLessThan(0.6);
            expect(p.y, `${tag} ${n} hauteur`).toBeGreaterThan(0.72);
            expect(p.y, `${tag} ${n} hauteur`).toBeLessThan(1.4);
            if (o.parent === rig.sockets.handL || o.parent === rig.sockets.handR) {
              tenus.add(n);
              // Un objet en main est vraiment dans la patte (la prise le garde à quelques centimètres).
              o.parent.getWorldPosition(main);
              expect(main.distanceTo(p), `${tag} ${n} dans la patte`).toBeLessThan(0.36);
            }
          }
        }
        expect(joues.size, `${tag} : ${[...joues]}`).toBeGreaterThanOrEqual(3);
        if (progress > 0.9) expect(joues.has('repas_repu'), `${tag} repu`).toBe(true);
        if (progress < 0.6) {
          expect(joues.has('repas_repu'), `${tag} pas encore repu`).toBe(false);
          if (m.activity === 'petit_dej') expect([...tenus].sort()).toEqual(['tartine', 'verre_lait']);
          if (m.activity === 'gouter') expect([...tenus].sort()).toEqual(['cuillere', 'pain_chocolat']);
          if (m.activity === 'dejeuner') expect([...tenus].sort()).toEqual(['fourchette', 'verre_lait']);
          if (m.activity === 'diner') expect([...tenus].sort()).toEqual(['cuillere', 'verre_lait']);
        }
        const famille = m.stage === CUISINE_STAGES.diner || m.stage === CUISINE_STAGES.dejeunerDimanche;
        expect([...extras.keys()].sort(), tag).toEqual(famille ? ['maman', 'papa'] : []);

        // Il va jouer : toute la vaisselle, la lampe et la nappe reprennent exactement leur état.
        director.setTarget(at('2027-01-11T17:30:00'), { snap: true });
        director.update(1 / 30);
        const apres = [...objets, ...parties].map(([n, o]) => [n, etat(o)]);
        expect(apres, tag).toEqual(avant);
        expect(nomsDansLaScene(scene), `${tag} accessoires rangés`).toEqual([]);
        for (const e of extras.values()) expect(e.rig.sockets.handR.children.length, `${tag} couverts des parents`).toBe(0);
      }
    }, 20_000);
  }

  it('départ normal en plein geste (sans placement direct) : tout est rendu aussi', () => {
    for (const [iso, secs] of [['2027-01-11T07:18:00', 4], ['2027-01-11T19:05:00', 3], ['2027-01-17T12:10:00', 20]] as const) {
      const { director, house, scene, extras } = setup();
      const tout = [...OBJETS.map((n) => house.props.get(n)!), ...PARTIES.map((n) => house.parts[n]!)];
      const avant = tout.map(etat);
      director.setProgress(0.3);
      director.setTarget(at(iso), { snap: true });
      for (let t = 0; t < secs; t += 1 / 30) director.update(1 / 30);
      expect(tout.map(etat), iso).not.toEqual(avant);
      director.setTarget(at('2027-01-11T17:30:00'));
      for (let t = 0; t < 40; t += 1 / 30) director.update(1 / 30);
      expect(tout.map(etat), iso).toEqual(avant);
      expect(nomsDansLaScene(scene), iso).toEqual([]);
      for (const e of extras.values()) expect(e.rig.root.visible, iso).toBe(false);
    }
  });

  it('la tartine diminue au fil du cycle, la moustache apparaît puis disparaît', () => {
    const { director, house, scene } = setup();
    director.setProgress(0.1);
    director.setTarget(at('2027-01-11T07:18:00'), { snap: true });
    const morceaux = () => house.props.get('tartine')!.children.filter((c) => /^m\d$/.test(c.name) && c.visible).length;
    const moustache = scene.getObjectByName('moustache_chocolat')!;
    expect(morceaux()).toBe(4);
    let vue = false;
    let mini = 4;
    for (let t = 0; t < 45; t += 1 / 30) {
      director.update(1 / 30);
      if (moustache.visible) vue = true;
      const n = morceaux();
      expect(n).toBeLessThanOrEqual(mini);
      mini = Math.min(mini, n);
      if (t > REPAS_T.essuieTo + 0.5 && t < 25) expect(moustache.visible).toBe(false);
    }
    expect(vue).toBe(true);
    expect(mini).toBe(1);
  });

  it('rechargement au milieu du créneau (progression connue après le placement) : tartine déjà entamée', () => {
    for (const [progress, reste] of [[0.1, 4], [0.5, 3], [0.7, 2], [0.95, 1]] as const) {
      const { director, house } = setup();
      director.setTarget(at('2027-01-11T07:18:00'), { snap: true });
      director.setProgress(progress);
      director.update(1 / 30);
      const n = house.props.get('tartine')!.children.filter((c) => /^m\d$/.test(c.name) && c.visible).length;
      expect(n, `p=${progress}`).toBe(reste);
    }
  });

  it('Papa raconte quand le lapin écoute Papa, et tout le monde rit ensemble', () => {
    const { director, animator, extras } = setup();
    director.setProgress(0.2);
    director.setTarget(at('2027-01-11T19:05:00'), { snap: true });
    const vus = { papa: false, maman: false, rire: false };
    for (let t = 0; t < 80; t += 1 / 30) {
      director.update(1 / 30);
      const c = animator.currentClip?.name;
      const papa = extras.get('papa')!.animator.currentClip;
      const maman = extras.get('maman')!.animator.currentClip;
      if (c === 'repas_ecoute_papa' && papa === PARENTS.papa.raconte && maman === PARENTS.maman.ecoute) vus.papa = true;
      if (c === 'repas_ecoute_maman' && maman === PARENTS.maman.raconte && papa === PARENTS.papa.ecoute) vus.maman = true;
      if (c === 'repas_rit' && papa === PARENTS.papa.rit && maman === PARENTS.maman.rit) vus.rire = true;
    }
    expect(vus).toEqual({ papa: true, maman: true, rire: true });
  });

  it('il s’essuie la moustache sans cacher son visage, la patte devant la bouche', () => {
    const { director, rig, animator } = setup();
    director.setProgress(0.1);
    director.setTarget(at('2027-01-11T07:18:00'), { snap: true });
    const bouche = new THREE.Vector3();
    const patte = new THREE.Vector3();
    const face = new THREE.Vector3();
    let images = 0;
    let mini = Infinity;
    for (let t = 0; t < REPAS_T.essuieTo; t += 1 / 30) {
      director.update(1 / 30);
      if (animator.currentClip?.name !== 'pdj_moustache' || animator.clipTime < REPAS_T.essuieFrom) continue;
      images++;
      rig.sockets.mouth.getWorldPosition(bouche);
      rig.sockets.handL.localToWorld(patte.set(0, 0, -0.0385));
      mini = Math.min(mini, patte.distanceTo(bouche));
      rig.joints.head.getWorldDirection(face);
      // La caméra (plan CUISINE_TABLE) regarde de face, 16° vers le bas : le visage reste tourné vers elle.
      expect(face.z * Math.cos(0.28) + face.y * Math.sin(0.28), 'visage vers la caméra').toBeGreaterThan(0.7);
      expect(patte.distanceTo(bouche), 'patte devant la bouche').toBeLessThan(0.17);
    }
    expect(images).toBeGreaterThan(20);
    expect(mini).toBeLessThan(0.09);
  });

  it('Papa et Maman sont assis sur leur chaise, mangent à contretemps, et leur cuillère arrive à la bouche', () => {
    const { director, extras } = setup();
    director.setProgress(0.2);
    director.setTarget(at('2027-01-11T19:05:00'), { snap: true });
    const bouche = new THREE.Vector3();
    const bout = new THREE.Vector3();
    const hanches = new THREE.Vector3();
    const mini = { maman: Infinity, papa: Infinity };
    const quand = { maman: -1, papa: -1 };
    for (let t = 0; t < 8; t += 1 / 30) {
      director.update(1 / 30);
      for (const [who, x] of [['maman', -1.2], ['papa', 0.8]] as const) {
        const r = extras.get(who)!.rig;
        r.joints.hips.getWorldPosition(hanches);
        expect(Math.hypot(hanches.x - x, hanches.z + 0.45), `${who} sur sa chaise`).toBeLessThan(0.12);
        expect(r.root.position.y, `${who} sur l’assise`).toBeCloseTo(0.48, 5);
        const cuillere = r.sockets.handR.children.find((o) => o.name === 'cuillere')!;
        cuillere.localToWorld(bout.set(0, 0.17, 0));
        const d = bout.distanceTo(r.sockets.mouth.getWorldPosition(bouche));
        if (d < mini[who]) {
          mini[who] = d;
          quand[who] = t;
        }
      }
    }
    expect(mini.maman).toBeLessThan(0.08);
    expect(mini.papa).toBeLessThan(0.08);
    expect(Math.abs(quand.maman - quand.papa), 'pas en même temps').toBeGreaterThan(1);
  });

  it('touché en plein geste, il rit : verre et tartine retournent sur la table, puis le repas reprend', () => {
    for (const [iso, objet, clip] of [['2027-01-11T07:18:00', 'tartine', 'repas_croque'], ['2027-01-13T12:05:00', 'verre_lait', 'repas_boit']] as const) {
      const { director, house, animator, rig } = setup();
      director.setProgress(0.1);
      director.setTarget(at(iso), { snap: true });
      const o = house.props.get(objet)!;
      let t = 0;
      while (o.parent !== rig.sockets.handL && t < 60) {
        director.update(1 / 30);
        t += 1 / 30;
      }
      expect(animator.currentClip?.name, iso).toBe(clip);
      for (let k = 0; k < 15; k++) director.update(1 / 30);
      expect(director.react(), iso).toBe(true);
      for (let k = 0; k < 15; k++) director.update(1 / 30);
      expect(o.parent, `${objet} reposé`).toBe(house.parts.place_table);
      expect(o.position.x, objet).toBeCloseTo(0.24, 3);
      expect(o.visible, objet).toBe(true);
      for (let k = 0; k < 300; k++) director.update(1 / 30);
      expect(Object.keys(CLIPS_CUISINE), iso).toContain(animator.currentClip?.name);
    }
  });

  it('au cycle suivant, une nouvelle tartine entière surgit et reprend sa taille', () => {
    const { director, house } = setup();
    director.setProgress(0.1);
    director.setTarget(at('2027-01-11T07:18:00'), { snap: true });
    const o = house.props.get('tartine')!;
    const morceaux = () => o.children.filter((c) => /^m\d$/.test(c.name) && c.visible).length;
    let entamee = false;
    let surgie = false;
    for (let t = 0; t < 100 && !surgie; t += 1 / 30) {
      director.update(1 / 30);
      if (morceaux() === 1) entamee = true;
      else if (entamee && morceaux() === 4) surgie = true;
    }
    expect(surgie).toBe(true);
    for (let k = 0; k < 20; k++) director.update(1 / 30);
    expect(o.scale.toArray()).toEqual([1, 1, 1]);
  });

  it('la vaisselle est posée sur la table, sans se chevaucher', () => {
    const r = { bol: 0.145, main: 0.1, verreG: 0.06, verreD: 0.06 };
    for (const [a, b] of [['bol', 'main'], ['bol', 'verreG'], ['bol', 'verreD']] as const) {
      const d = Math.hypot(PLACES[a].pos[0] - PLACES[b].pos[0], PLACES[a].pos[2] - PLACES[b].pos[2]);
      expect(d, `${a}–${b}`).toBeGreaterThan(r[a] + r[b] - 0.02);
    }
  });
});
