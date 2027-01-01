import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../../src/anim/Animator';
import { BAIN_T, CLIPS_BAIN } from '../../src/anim/clips/bain';
import { compileClip } from '../../src/anim/compile';
import { Hopper } from '../../src/anim/Hopper';
import { createBunny, createCopain } from '../../src/characters/rig';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { CameraRig } from '../../src/scene/CameraRig';
import { Director, type AnchorInfo } from '../../src/scene/Director';
import { createFx } from '../../src/scene/fx/Fx';
import { createHouse } from '../../src/scene/house/House';
import { BAIGNOIRE, SDB_Y } from '../../src/scene/house/rooms/sdb';
import { BAIN_SCENE, STAGES_BAIN } from '../../src/scene/stages/bain';
import type { Stage } from '../../src/scene/stages/types';
import { targetAt } from '../../src/scene/staging';

/** Monde minimal sous Node : la maison, le lapin et le metteur en scène. */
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
      const r = createCopain(who as 'renard');
      return { rig: r, animator: new Animator(r, { seed: 2 }) };
    },
  });
  const avance = (secs: number, chaque?: () => void): void => {
    for (let t = 0; t < secs; t += 1 / 30) {
      director.update(1 / 30);
      chaque?.();
    }
  };
  /** Le clip en cours est `nom`, à l'instant `t` au moins. */
  const jusqua = (nom: string, t: number): void => {
    for (let k = 0; k < 30 * 90; k++) {
      if (animator.currentClip?.name === nom && animator.clipTime >= t) return;
      director.update(1 / 30);
    }
    throw new Error(`${nom} à ${t} s : jamais atteint`);
  };
  return { director, rig, animator, house, scene, avance, jusqua };
}

/** Un soir type avec un bain : il n'est pas dans le planning par défaut. */
const planning = defaultPlanning();
for (const t of Object.values(planning.templates)) {
  t.slots = [...t.slots.filter((s) => s.t < '17:00'), { t: '17:00', a: 'bain' }, { t: '18:00', a: 'lire' }, { t: '20:30', a: 'dormir' }];
}
const at = (heure: string) => {
  const now = new Date(`2027-01-11T${heure}:00`);
  return targetAt(planning, resolveAt(planning, now), now);
};
const BAIN = at('17:30');
const LIRE = at('18:10');
const stage = STAGES_BAIN.bain as Stage;
const OBJETS = ['eponge', 'douchette', 'serviette'];
const PARTIES = ['canard_flot', 'mousse_bain', 'flexible'];
const MOUSSES = ['mousse_tapis', 'mousse_chapeau', 'mousse_barbe', 'mousse_ventre', 'mousse_joue', 'mousse_bras', 'mousse_poignee'];
const AJOUTS = [...MOUSSES, 'bulles_bain', 'vapeur_bain', 'gouttes_bain', 'pluie_bain', 'flexible_bain', 'serviette_capuche', 'serviette_cape'];

function etat(o: THREE.Object3D): unknown {
  return {
    parent: o.parent?.uuid,
    p: o.position.toArray().map((v) => +v.toFixed(5)),
    q: o.quaternion.toArray().map((v) => +v.toFixed(5)),
    s: o.scale.toArray().map((v) => +v.toFixed(5)),
    visible: o.visible,
  };
}

/** Flocons visibles d'un tas de mousse. */
function flocons(scene: THREE.Object3D, nom: string): number {
  const g = scene.getObjectByName(nom);
  if (!g?.visible) return 0;
  const m = g.getObjectByName(`${nom}_blanc`) as THREE.InstancedMesh;
  let n = 0;
  for (let i = 0; i < m.count; i++) if ((m.instanceMatrix.array[i * 16] as number) > 0.005) n++;
  return n;
}

describe('le bain : clips et mise en scène', () => {
  it('chaque clip compile, avec des instants bien ordonnés', () => {
    for (const [key, def] of Object.entries(CLIPS_BAIN)) {
      expect(() => compileClip(def), key).not.toThrow();
      expect(def.name).toBe(key);
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i]!.t, `${key} clé ${i}`).toBeGreaterThanOrEqual(def.keys[i - 1]!.t);
      for (let i = 1; i < (def.faceKeys ?? []).length; i++) expect(def.faceKeys![i]!.t, `${key} visage ${i}`).toBeGreaterThanOrEqual(def.faceKeys![i - 1]!.t);
      for (const f of [...def.keys, ...(def.faceKeys ?? []), ...(def.events ?? [])]) expect(f.t, key).toBeLessThanOrEqual(def.duration + 1e-9);
      // Les objets sont gérés par la mise en scène, jamais par les clips.
      expect(def.props ?? [], key).toEqual([]);
    }
  });

  it('la cible du bain : tout nu, dans la baignoire, avec son plan', () => {
    expect(BAIN.activity).toBe('bain');
    expect(BAIN.anchor).toBe('sdb.bain');
    expect(BAIN.outfit).toBe('bain');
    expect(Object.keys(createHouse().shots)).toContain(BAIN.shot);
    expect(LIRE.outfit).not.toBe('bain');
  });

  it('le programme dure au moins une minute et enchaîne sept jeux différents', () => {
    const secs = stage.program.reduce((s, p) => s + (p.secs ?? p.clip.duration), 0);
    expect(secs).toBeGreaterThanOrEqual(60);
    expect(new Set(stage.program.map((p) => p.clip)).size).toBe(7);
  });

  // 3 × 60 s simulées à 30 images/s.
  it('joue 60 s à progress 0,1, 0,5 et 0,97 sans erreur, puis tout revient à sa place', () => {
    for (const progress of [0.1, 0.5, 0.97]) {
      const { director, rig, animator, house, scene, avance } = setup();
      const suivis = [...OBJETS.map((n) => house.props.get(n)!), ...PARTIES.map((n) => house.parts[n]!)];
      for (const o of suivis) expect(o).toBeTruthy();
      const avant = suivis.map(etat);
      director.setProgress(progress);
      director.setTarget(BAIN, { snap: true });
      expect(rig.getOutfit()).toBe('bain');
      const joues = new Set<string>();
      const tenus = new Set<string>();
      const p = new THREE.Vector3();
      const main = new THREE.Vector3();
      const tete = new THREE.Vector3();
      const canard = house.parts.canard_flot!;
      avance(60, () => {
        joues.add(animator.currentClip?.name ?? '');
        for (const n of ['eponge', 'douchette']) {
          const o = house.props.get(n)!;
          o.getWorldPosition(p);
          expect(Number.isFinite(p.x + p.y + p.z), n).toBe(true);
          // Jamais loin de la baignoire, jamais sous le bord.
          expect(Math.hypot(p.x - BAIGNOIRE.x, p.z - BAIGNOIRE.z), `${n} loin`).toBeLessThan(0.95);
          expect(p.y - SDB_Y, `${n} trop bas`).toBeGreaterThan(BAIGNOIRE.eau);
          if (o.parent === rig.sockets.handL || o.parent === rig.sockets.handR) {
            tenus.add(n);
            expect(o.parent.getWorldPosition(main).distanceTo(p), `${n} dans la patte`).toBeLessThan(0.16);
          }
        }
        canard.getWorldPosition(p);
        expect(Math.abs(p.x - BAIGNOIRE.x), 'canard dans la baignoire').toBeLessThan(BAIGNOIRE.px);
        expect(Math.abs(p.z - BAIGNOIRE.z), 'canard dans la baignoire').toBeLessThan(BAIGNOIRE.pz);
        // Il reste assis dans l'eau, la tête bien au-dessus de la mousse.
        rig.joints.head.getWorldPosition(tete);
        expect(tete.y - SDB_Y).toBeGreaterThan(BAIGNOIRE.bord + 0.25);
        expect(Math.hypot(tete.x - BAIGNOIRE.x, tete.z - BAIGNOIRE.z)).toBeLessThan(0.4);
      });
      if (progress < 0.9) {
        expect([...tenus].sort(), `p=${progress}`).toEqual(['douchette', 'eponge']);
        for (const i of stage.program) expect([...joues], `p=${progress}`).toContain(i.clip.name);
        expect(joues.has('bain_seche'), `p=${progress} : pas encore`).toBe(false);
      } else {
        expect([...joues].sort()).toEqual(['bain_propre', 'bain_rince', 'bain_seche']);
      }

      // Le bain est fini : il lit. Plus rien de mouillé, tout est rendu.
      director.setTarget(LIRE, { snap: true });
      avance(0.1);
      expect(suivis.map(etat), `p=${progress}`).toEqual(avant);
      for (const n of AJOUTS) expect(scene.getObjectByName(n), n).toBeUndefined();
      expect(rig.getOutfit()).toBe(LIRE.outfit);
      if (rig.shadow) expect(rig.shadow.visible).toBe(true);
    }
  }, 30_000);

  it('départ normal en plein geste (sans placement direct) : tout est rendu aussi', () => {
    for (const [progress, secs] of [[0.3, 3], [0.3, 57], [0.97, 2], [0.97, 30]] as const) {
      const { director, rig, house, scene, avance } = setup();
      const suivis = [...OBJETS.map((n) => house.props.get(n)!), ...PARTIES.map((n) => house.parts[n]!)];
      const avant = suivis.map(etat);
      director.setProgress(progress);
      director.setTarget(BAIN, { snap: true });
      avance(secs);
      expect(suivis.map(etat), `${progress} ${secs}`).not.toEqual(avant);
      director.setTarget(LIRE);
      avance(40);
      expect(suivis.map(etat), `${progress} ${secs}`).toEqual(avant);
      for (const n of AJOUTS) expect(scene.getObjectByName(n), n).toBeUndefined();
      expect(rig.getOutfit()).toBe(LIRE.outfit);
    }
  }, 30_000);

  it('le chapeau de mousse pousse quand il se frotte la tête, reste, et s’en va sous la douchette', () => {
    const { director, scene, avance, jusqua } = setup();
    director.setProgress(0.5);
    director.setTarget(BAIN, { snap: true });
    const n = () => flocons(scene, 'mousse_chapeau');
    avance(0.5);
    expect(n()).toBe(0);
    jusqua('bain_tete', 2.5);
    const debut = n();
    jusqua('bain_tete', 4.5);
    expect(n()).toBeGreaterThan(debut);
    jusqua('bain_tete', BAIN_T.tete.tada);
    const plein = n();
    expect(plein).toBeGreaterThanOrEqual(14);
    expect(flocons(scene, 'mousse_barbe')).toBe(0);
    jusqua('bain_barbe', BAIN_T.barbe.posee + 0.3);
    expect(flocons(scene, 'mousse_barbe')).toBeGreaterThanOrEqual(10);
    jusqua('bain_eclabousse', 4);
    expect(n()).toBe(plein);
    jusqua('bain_rince', BAIN_T.rince.coupe);
    expect(n()).toBe(0);
    expect(flocons(scene, 'mousse_barbe')).toBe(0);
    expect(flocons(scene, 'mousse_ventre')).toBe(0);
    expect(flocons(scene, 'mousse_tapis'), 'le bain mousse toujours').toBeGreaterThanOrEqual(45);
  });

  it('le canard plonge sous la mousse, jaillit, et retrouve sa place', () => {
    const { director, house, avance, jusqua } = setup();
    director.setProgress(0.5);
    director.setTarget(BAIN, { snap: true });
    const c = house.parts.canard_flot!;
    const repos = c.position.y;
    jusqua('bain_canard', BAIN_T.canard.lache - 0.2);
    expect(c.position.y).toBeLessThan(repos - 0.18);
    jusqua('bain_canard', (BAIN_T.canard.lache + BAIN_T.canard.plouf) / 2);
    expect(c.position.y).toBeGreaterThan(repos + 0.45);
    avance(3);
    expect(c.position.y).toBeCloseTo(repos, 2);
  });

  it('chaque gerbe part d’un clip et d’un instant qui existent', () => {
    for (const g of BAIN_SCENE.GERBES) {
      expect(Object.values(CLIPS_BAIN)).toContain(g.clip);
      expect(g.t).toBeLessThan(g.clip.duration);
    }
  });

  it('fin du créneau : il se rince, se sèche, et finit tout propre dans sa serviette', () => {
    const { director, house, scene, animator, avance, jusqua } = setup();
    director.setProgress(0.5);
    director.setTarget(BAIN, { snap: true });
    jusqua('bain_barbe', 3);
    expect(flocons(scene, 'mousse_barbe')).toBeGreaterThan(8);
    director.setProgress(0.951);
    avance(0.5);
    expect(animator.currentClip?.name).toBe('bain_rince');
    expect(flocons(scene, 'mousse_chapeau'), 'le chapeau ne disparaît pas d’un coup').toBeGreaterThan(10);
    const capuche = scene.getObjectByName('serviette_capuche')!;
    expect(capuche.visible).toBe(false);
    jusqua('bain_seche', BAIN_T.seche.coucou);
    expect(capuche.visible).toBe(true);
    expect(house.props.get('serviette')!.visible, 'une seule serviette').toBe(false);
    avance(20);
    expect(animator.currentClip?.name).toBe('bain_propre');
    for (const n of MOUSSES.slice(1)) expect(flocons(scene, n), n).toBe(0);
    expect(flocons(scene, 'mousse_tapis')).toBeLessThan(20);
  });

  it('les cheveux : les deux pattes frottent devant la tête, dans la mousse, jamais derrière ni dedans', () => {
    const { director, rig, avance, jusqua } = setup();
    director.setProgress(0.5);
    director.setTarget(BAIN, { snap: true });
    jusqua('bain_tete', BAIN_T.tete.frotte + 0.4);
    const p = new THREE.Vector3();
    let haut = 0;
    avance(BAIN_T.tete.fini - BAIN_T.tete.frotte - 0.6, () => {
      rig.root.updateWorldMatrix(true, true);
      for (const s of [rig.sockets.handL, rig.sockets.handR]) {
        rig.joints.head.worldToLocal(s.getWorldPosition(p));
        expect(p.z).toBeGreaterThan(0.1);
        // Hors du crâne (ellipsoïde 0,374 × 0,33 × 0,34).
        expect((p.x / 0.374) ** 2 + (p.y / 0.33) ** 2 + (p.z / 0.34) ** 2).toBeGreaterThan(0.95);
        haut = Math.max(haut, p.y);
      }
    });
    expect(haut, 'la patte atteint la mousse').toBeGreaterThan(0.18);
  });

  it('la serviette : on voit son visage pendant qu’il frotte, il se cache un instant, puis coucou', () => {
    const { director, scene, avance, jusqua } = setup();
    director.setProgress(0.96);
    director.setTarget(BAIN, { snap: true });
    const capuche = scene.getObjectByName('serviette_capuche')!;
    const S = BAIN_T.seche;
    jusqua('bain_seche', S.frotte);
    avance(S.cache - S.frotte - 0.2, () => {
      expect(capuche.visible).toBe(true);
      expect(capuche.rotation.x).toBeLessThan(-0.35);
    });
    jusqua('bain_seche', S.cache + 0.35);
    expect(capuche.rotation.x).toBeGreaterThan(0.25);
    jusqua('bain_seche', S.coucou + 0.3);
    expect(capuche.rotation.x).toBeLessThan(-0.9);
  });

  it('rechargement : en fin de créneau il est déjà propre, au milieu il joue dans la mousse', () => {
    for (const [progress, clip, capuche] of [[0.99, 'bain_propre', true], [0.96, 'bain_rince', false], [0.5, 'bain_eponge', false]] as const) {
      const { director, scene, animator, avance } = setup();
      // La progression n'est connue qu'après le placement, comme dans l'application.
      director.setTarget(BAIN, { snap: true });
      director.setProgress(progress);
      avance(0.2);
      expect(animator.currentClip?.name, `p=${progress}`).toBe(clip);
      expect(scene.getObjectByName('serviette_capuche')!.visible, `p=${progress}`).toBe(capuche);
    }
  });

  it('touché en plein geste, il rit puis reprend au même instant, l’objet toujours dans la patte', () => {
    for (const [clip, t, objet] of [['bain_eponge', 3, 'eponge'], ['bain_rince', 3, 'douchette'], ['bain_canard', 4.3, null], ['bain_canard', 5.3, null]] as const) {
      const { director, rig, house, animator, avance, jusqua } = setup();
      director.setProgress(0.4);
      director.setTarget(BAIN, { snap: true });
      jusqua(clip, t);
      const o = objet ? house.props.get(objet)! : null;
      const dansLaPatte = () => o === null || o.parent === rig.sockets.handL || o.parent === rig.sockets.handR;
      expect(dansLaPatte(), clip).toBe(true);
      expect(director.react(), clip).toBe(true);
      avance(0.8, () => expect(dansLaPatte(), `${clip} pendant le rire`).toBe(true));
      expect(animator.currentClip?.name).toMatch(/^laugh/);
      for (let k = 0; k < 90 && animator.currentClip?.name !== clip; k++) avance(1 / 31);
      expect(animator.currentClip?.name).toBe(clip);
      expect(animator.clipTime, clip).toBeGreaterThan(t - 0.1);
      avance(0.3);
      expect(house.parts.canard_flot!.position.toArray().every(Number.isFinite)).toBe(true);
      avance(60);
      expect(Object.keys(CLIPS_BAIN)).toContain(animator.currentClip?.name);
    }
  }, 30_000);

  it('touché dans sa serviette, il reste dedans', () => {
    const { director, scene, animator, avance, jusqua } = setup();
    director.setProgress(0.96);
    director.setTarget(BAIN, { snap: true });
    jusqua('bain_seche', 3);
    const capuche = scene.getObjectByName('serviette_capuche')!;
    expect(director.react()).toBe(true);
    avance(4, () => expect(capuche.visible).toBe(true));
    avance(10);
    expect(animator.currentClip?.name).toBe('bain_propre');
    expect(director.react()).toBe(true);
    avance(4, () => expect(capuche.visible).toBe(true));
    expect(animator.currentClip?.name).toBe('bain_propre');
  });

  it('le monde reconstruit (03:00) : la mousse se raccroche au nouveau lapin', () => {
    const a = setup();
    a.director.setProgress(0.5);
    a.director.setTarget(BAIN, { snap: true });
    a.avance(1);
    const b = setup();
    b.director.setProgress(0.5);
    b.director.setTarget(BAIN, { snap: true });
    b.avance(1);
    for (const n of AJOUTS) expect(b.scene.getObjectByName(n), n).toBeTruthy();
    expect(flocons(b.scene, 'mousse_tapis')).toBeGreaterThanOrEqual(45);
    expect(b.house.parts.mousse_bain!.visible).toBe(false);
  });

  it('sans habits dans l’eau, même quand l’activité est forcée hors de son créneau', () => {
    const now = new Date('2027-01-11T17:30:00');
    const r = resolveAt(defaultPlanning(), now);
    expect(r.current.activity).toBe('jouer');
    const cible = targetAt(defaultPlanning(), { ...r, current: { ...r.current, activity: 'bain' } }, now);
    expect(cible).toMatchObject({ activity: 'bain', anchor: 'sdb.bain', shot: 'SDB_BAIN', outfit: 'bain', winter: false });
  });
});
