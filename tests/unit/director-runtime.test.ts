import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny } from '../../src/characters/rig';
import { activity } from '../../src/core/activities/registry';
import { ACTIVITY_IDS } from '../../src/core/activities/types';
import { ANCHOR_DEFS, P_ECOLE, P_EGLISE, roomAt, type AnchorDef } from '../../src/core/nav/layout';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { BAIGNOIRE } from '../../src/scene/house/rooms/sdb';
import { HOUSE_SHOTS } from '../../src/scene/house/shots';
import { targetAt } from '../../src/scene/staging';
import { ROUTE_SHOTS } from '../../src/scene/route/layout';
import { CHURCH_SHOTS_LOCAL, PATH_SHOTS, SCHOOL_SHOTS_LOCAL } from '../../src/scene/village/layout';

/** Monde minimal sous Node (sans renderer) : maison, lapin, metteur en scène. */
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
  for (const [id, d] of Object.entries(ANCHOR_DEFS) as [string, AnchorDef][]) {
    anchors.set(id, {
      id, pos: d.pos, rotY: d.rotY, rotX: d.rotX ?? 0, room: d.room, posture: d.posture,
      standPos: d.approaches[0]?.standPos ?? d.pos, parent: d.parent, leap: d.leap, nav: true,
    });
  }
  const director = new Director({
    scene, rig, animator, hopper, camera, fx, props: house.props, parts: house.parts,
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => house.shots[id] ?? null,
    route: (r) => (r === 'ecole' ? P_ECOLE : P_EGLISE),
  });
  return { director, rig, house, animator };
}

const planning = defaultPlanning();
const at = (iso: string) => {
  const now = new Date(iso);
  return targetAt(planning, resolveAt(planning, now), now);
};

/** Fait avancer le monde par pas de 1/30 s ; renvoie le temps écoulé quand `done` devient vrai. */
function run(d: Director, maxS: number, done: () => boolean): number {
  let t = 0;
  while (t < maxS) {
    d.update(1 / 30);
    t += 1 / 30;
    if (done()) return t;
  }
  return Number.POSITIVE_INFINITY;
}

describe('metteur en scène', () => {
  it('place directement le lapin au démarrage (dents, 20:05)', () => {
    const { director, rig } = setup();
    director.setTarget(at('2027-01-11T20:05:00'), { snap: true });
    const s = director.state();
    expect(s.activity).toBe('dents');
    expect(s.anchor).toBe('sdb.lavabo');
    expect(s.room).toBe('sdb');
    expect(s.moving).toBe(false);
    const p = rig.root.position;
    const a = ANCHOR_DEFS['sdb.lavabo'].pos;
    expect(p.distanceTo(new THREE.Vector3(...a))).toBeLessThan(1e-6);
  });

  it('du lit à la table du petit-déjeuner en moins de 35 s, par la coulisse', () => {
    const { director, rig } = setup();
    director.setTarget(at('2027-01-11T07:14:55'), { snap: true });
    expect(director.state().activity).toBe('reveil');
    director.setTarget(at('2027-01-11T07:15:00'), { announce: true, remainingMs: 25 * 60_000 });
    expect(director.state().moving).toBe(true);
    let minY = Infinity;
    const t = run(director, 60, () => {
      minY = Math.min(minY, rig.root.position.y);
      return !director.busy;
    });
    expect(t).toBeLessThan(35);
    const s = director.state();
    expect(s.activity).toBe('petit_dej');
    expect(s.anchor).toBe('cui.chaise');
    expect(minY).toBeLessThan(0.1); // il est bien descendu au rez-de-chaussée
    expect(rig.root.position.distanceTo(new THREE.Vector3(...ANCHOR_DEFS['cui.chaise'].pos))).toBeLessThan(1e-3);
    expect(rig.root.scale.x).toBe(1);
  });

  it('place directement si le créneau est trop court pour marcher', () => {
    const { director } = setup();
    director.setTarget(at('2027-01-11T07:14:55'), { snap: true });
    director.setTarget(at('2027-01-11T07:15:00'), { remainingMs: 10_000 });
    expect(director.state().moving).toBe(false);
    expect(director.state().anchor).toBe('cui.chaise');
    expect(director.state().snaps).toBe(2);
  });

  it('de l’histoire au dodo : glisse dans le lit sans quitter la chambre', () => {
    const { director, rig } = setup();
    director.setTarget(at('2027-01-11T20:20:00'), { snap: true });
    expect(director.state().anchor).toBe('ch.lit_assis');
    director.setTarget(at('2027-01-11T20:30:00'), { remainingMs: 10 * 3600_000 });
    let minY = Infinity;
    const t = run(director, 30, () => {
      minY = Math.min(minY, rig.root.position.y);
      return !director.busy;
    });
    expect(t).toBeLessThan(10);
    expect(minY).toBeGreaterThan(2.8); // jamais redescendu au rez-de-chaussée
    expect(director.state().anchor).toBe('ch.dodo');
    expect(rig.root.rotation.x).toBeCloseTo(ANCHOR_DEFS['ch.dodo'].rotX ?? 0, 5);
  });

  it('se change avant de partir et range la vaisselle', () => {
    const { director, rig, house } = setup();
    director.setTarget(at('2027-01-11T07:20:00'), { snap: true });
    expect(house.props.get('bol')?.visible).toBe(true);
    // 07:40 s'habiller (l'activité change elle-même la tenue à l'arrivée)
    director.setTarget(at('2027-01-11T07:40:00'), { remainingMs: 30 * 60_000 });
    run(director, 60, () => !director.busy);
    expect(director.state().activity).toBe('habiller');
    expect(rig.getOutfit()).toBe('jour');
    expect(house.props.get('bol')?.visible).toBe(false);
  });

  it('en hiver, met son bonnet avant de sortir au jardin et le retire une fois rentré', () => {
    const { director, rig } = setup();
    director.setTarget(at('2027-01-13T12:30:00'), { snap: true });
    expect(director.state().winter).toBe(false);
    const nu: string[] = [];
    const couvert: string[] = [];
    const surveille = () => {
      const p = rig.root.getWorldPosition(new THREE.Vector3()); // sur la balançoire, la position est relative au siège
      const ou = p.toArray().map((v) => v.toFixed(1)).join(',');
      const room = roomAt([p.x, p.y, p.z]);
      if (room === 'jardin' && !director.state().winter) nu.push(ou);
      if (room === 'cuisine' && director.state().winter) couvert.push(ou);
      return !director.busy;
    };
    director.setTarget(at('2027-01-13T13:00:00'), { remainingMs: 3 * 3600_000 });
    expect(run(director, 90, surveille)).toBeLessThan(60);
    expect(director.state()).toMatchObject({ room: 'jardin', winter: true });
    director.setTarget(at('2027-01-13T16:30:00'), { remainingMs: 30 * 60_000 });
    run(director, 90, surveille);
    expect(director.state()).toMatchObject({ anchor: 'cui.chaise', winter: false });
    expect(nu).toEqual([]);
    expect(couvert).toEqual([]);
  });

  it('se baigne sans ses habits et les remet en sortant', () => {
    const planning = defaultPlanning();
    const slots = planning.templates.ecole!.slots;
    slots.splice(slots.findIndex((s) => s.t === '18:00'), 1, { t: '18:00', a: 'bain' }, { t: '18:30', a: 'lire' });
    const cible = (iso: string) => targetAt(planning, resolveAt(planning, new Date(iso)), new Date(iso));
    const { director, rig } = setup();
    director.setTarget(cible('2027-01-11T17:30:00'), { snap: true });
    director.setTarget(cible('2027-01-11T18:00:00'), { remainingMs: 30 * 60_000 });
    run(director, 90, () => !director.busy);
    expect(director.state()).toMatchObject({ activity: 'bain', anchor: 'sdb.bain', outfit: 'bain' });
    expect(rig.root.getObjectByName('tenue:corps')?.visible).toBe(false);
    director.setTarget(cible('2027-01-11T18:30:00'), { remainingMs: 30 * 60_000 });
    run(director, 90, () => !director.busy);
    expect(director.state()).toMatchObject({ activity: 'lire', outfit: 'jour' });
    expect(rig.root.getObjectByName('tenue:corps')?.visible).toBe(true);
  });

  it('enjambe le bord de la baignoire sans passer au travers', () => {
    const { director, rig } = setup();
    const bain = { ...at('2027-01-11T17:30:00'), key: 'bain|sdb.bain', activity: 'bain', room: 'sdb', anchor: 'sdb.bain', outfit: 'bain' } as const;
    const avant = BAIGNOIRE.z + BAIGNOIRE.pz; // paroi côté caméra
    const bord = 2.8 + BAIGNOIRE.bord;
    const pied = new THREE.Vector3();
    let sauts = 0;
    const suivre = () => {
      rig.root.updateWorldMatrix(true, true);
      const r = rig.root.position;
      // Au moment où le milieu du corps franchit la paroi, les pieds sont au-dessus du bord.
      if (r.y > 2.79 && Math.abs(r.x - BAIGNOIRE.x) < 0.3 && Math.abs(r.z - avant) < 0.05) {
        sauts++;
        for (const f of [rig.joints.footL, rig.joints.footR]) expect(f.getWorldPosition(pied).y).toBeGreaterThan(bord);
      }
      return !director.busy;
    };
    director.setTarget(at('2027-01-11T20:05:00'), { snap: true });
    director.setTarget(bain, { remainingMs: 30 * 60_000 });
    run(director, 60, suivre);
    expect(director.state().anchor).toBe('sdb.bain');
    const entree = sauts;
    director.setTarget(at('2027-01-11T20:05:00'), { remainingMs: 15 * 60_000 });
    run(director, 60, suivre);
    expect(entree).toBeGreaterThan(0);
    expect(sauts).toBeGreaterThan(entree);
  });

  it('pendant la sieste, le toucher ne le réveille pas', () => {
    const { director } = setup();
    director.setTarget({ ...at('2027-01-13T13:30:00'), key: 'sieste|ch.dodo', activity: 'sieste', zone: 'maison', room: 'chambre', anchor: 'ch.dodo', winter: false }, { snap: true });
    expect(director.react()).toBe(true);
    expect(director.state().clip).not.toContain('laugh');
  });

  it('réagit au toucher seulement quand il ne se déplace pas', () => {
    const { director } = setup();
    director.setTarget(at('2027-01-11T17:30:00'), { snap: true });
    expect(director.react()).toBe(true);
    expect(director.state().clip).toContain('laugh');
  });

  it('reprend le geste au même instant après le rire', () => {
    const { director, animator } = setup();
    director.setTarget(at('2027-01-11T20:05:00'), { snap: true });
    run(director, 6, () => false);
    const avant = { clip: animator.currentClip, time: animator.clipTime };
    expect(director.react()).toBe(true);
    run(director, 10, () => !String(director.state().clip).includes('laugh'));
    expect(animator.currentClip).toBe(avant.clip);
    expect(animator.clipTime).toBeGreaterThanOrEqual(avant.time - 0.05);
    expect(animator.clipTime).toBeLessThan(avant.time + 0.3);
  });
});

describe('cible du lapin', () => {
  it('suit les phases de l’école', () => {
    expect(at('2027-01-11T08:15:00').anchor).toBe('eco.cour'); // arrivée
    expect(at('2027-01-11T09:00:00').anchor).toBe('eco.pupitre'); // classe
    expect(at('2027-01-11T10:05:00').anchor).toBe('eco.cour'); // récré
    expect(at('2027-01-11T12:10:00').anchor).toBe('eco.cantine');
    expect(at('2027-01-11T13:00:00').anchor).toBe('eco.cour'); // récré de la cantine
  });

  it('dort dans son lit la nuit, au lavabo à 20:05, à l’église le dimanche', () => {
    expect(at('2027-01-12T02:00:00').anchor).toBe('ch.dodo');
    expect(at('2027-01-11T20:05:00').anchor).toBe('sdb.lavabo');
    expect(at('2027-01-17T09:45:00').anchor).toBe('egl.banc');
    expect(at('2027-01-17T11:08:00').anchor).toBe('egl.cierges'); // allume un lumignon à la fin
    expect(at('2027-01-13T12:15:00').activity).toBe('dejeuner'); // mercredi midi à la maison
  });

  it('change de coin du jardin tous les quarts d’heure', () => {
    // Mercredi, jeux dehors de 13:00 à 16:30.
    expect(at('2027-01-13T13:07:00')).toMatchObject({ anchor: 'jar.balancoire', shot: 'JARDIN_BALANCOIRE' });
    expect(at('2027-01-13T13:17:00')).toMatchObject({ anchor: 'jar.potager', shot: 'JARDIN_POTAGER' });
    expect(at('2027-01-13T13:32:00')).toMatchObject({ anchor: 'jar.bac_sable', shot: 'JARDIN_SABLE' });
    expect(at('2027-01-13T14:30:00').anchor).toBe('jar.balancoire');
  });

  it('ne se déplace pas dans le jardin pour moins de 5 minutes', () => {
    // Goûter avancé à 13:33 : les trois dernières minutes ne valent pas un trajet jusqu'au bac à sable.
    const court = structuredClone(defaultPlanning());
    for (const s of court.templates.maison!.slots) if (s.a === 'gouter') s.t = '13:33';
    court.templates.maison!.slots = court.templates.maison!.slots.filter((s) => s.t <= '13:33' || s.t >= '17:00');
    const cible = (iso: string) => targetAt(court, resolveAt(court, new Date(iso)), new Date(iso));
    expect(cible('2027-01-13T13:20:00').anchor).toBe('jar.potager');
    expect(cible('2027-01-13T13:31:00')).toMatchObject({ activity: 'jouer_dehors', anchor: 'jar.potager' });
  });

  it('cadre de près le lapin qui mange seul, et large les repas en famille', () => {
    expect(at('2027-01-11T07:20:00').shot).toBe('CUISINE_SEUL');
    expect(at('2027-01-11T16:40:00').shot).toBe('CUISINE_SEUL');
    expect(at('2027-01-13T12:15:00').shot).toBe('CUISINE_SEUL'); // mercredi midi
    expect(at('2027-01-17T12:15:00').shot).toBe('CUISINE_TABLE'); // dimanche midi
    expect(at('2027-01-11T19:15:00').shot).toBe('CUISINE_TABLE'); // dîner
  });

  it('bonnet dehors, de novembre à mars seulement', () => {
    expect(at('2027-01-13T13:30:00')).toMatchObject({ winter: true, cold: true }); // jardin
    expect(at('2027-01-13T12:15:00')).toMatchObject({ winter: false, cold: true }); // à table
    expect(at('2027-01-11T10:05:00')).toMatchObject({ anchor: 'eco.cour', winter: true }); // récré
    expect(at('2027-01-11T09:00:00').winter).toBe(false); // en classe
    expect(at('2027-01-17T09:45:00').winter).toBe(false); // dans l'église
    for (const [jour, hiver] of [['2026-10-28', false], ['2026-11-04', true], ['2027-03-31', true], ['2027-04-07', false], ['2027-07-14', false]] as const) {
      expect(at(`${jour}T14:00:00`), jour).toMatchObject({ activity: 'jouer_dehors', winter: hiver });
    }
  });

  it('ne nomme que des plans de caméra qui existent', () => {
    const plans = new Set(Object.keys({ ...HOUSE_SHOTS, ...SCHOOL_SHOTS_LOCAL, ...CHURCH_SHOTS_LOCAL, ...PATH_SHOTS, ...ROUTE_SHOTS }));
    const inconnus = new Set<string>();
    for (const id of ACTIVITY_IDS) if (!plans.has(activity(id).plan)) inconnus.add(`${id} : ${activity(id).plan}`);
    // Et ceux que choisit la mise en scène, sur une semaine entière.
    for (let m = 0; m < 7 * 24 * 60; m += 5) {
      const now = new Date(2027, 0, 11, 0, m);
      const t = targetAt(planning, resolveAt(planning, now), now);
      if (!plans.has(t.shot)) inconnus.add(`${t.key} : ${t.shot}`);
    }
    expect([...inconnus]).toEqual([]);
  });

  it('a une clé stable pendant un créneau', () => {
    expect(at('2027-01-11T19:00:00').key).toBe(at('2027-01-11T19:40:00').key);
  });
});
