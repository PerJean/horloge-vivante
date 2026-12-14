import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { roomToon } from '../../materials';
import { Xf, flatShape, heartShape, planks, starShape, wallFrame, LowBuilder } from '../build';
import { C } from '../palette';
import { DOOR_SDB_CH, PARTITIONS } from '../structure';
import {
  type RoomCtx,
  type RoomResult,
  Z_BACK,
  paintBack,
  paintSide,
  plinthBack,
  plinthSide,
  wainscotBack,
  windowFrame,
} from './common';
import { cloudBoard } from './furniture';

const Y = 2.8;

/** Position de la veilleuse champignon (sur la table de chevet) et de la lumière de nuit qu'elle porte. */
export const VEILLEUSE_POS: [number, number, number] = [3.15, 3.47, -1.72];
export const NIGHT_LIGHT_POS: [number, number, number] = [3.45, 3.85, -1.3];

/**
 * CHAMBRE (étage, x −2,15 → 5,95) : armoire à 2 portes, miroir sur pied, panier à linge, chevet + veilleuse
 * champignon + réveil, LIT perpendiculaire au mur (couette, oreiller, doudou), fenêtre au-dessus du lit
 * (rideaux), fauteuil bas du parent, mobile d'étoiles, plafonnier, papier peint à étoiles.
 */
export function buildChambre(ctx: RoomCtx): RoomResult {
  const mb = new LowBuilder();
  const x0 = PARTITIONS.sdbCh + 0.1;
  const x1 = 5.95;
  const mat = roomToon('chambre');

  planks(mb, x0, x1, Z_BACK, 2.0, Y, C.parquet1, C.parquet2);
  paintBack(mb, x0, x1, Y, Y + 2.6, C.murChambre);
  paintSide(mb, x0, 1, Y, Y + 2.6, C.murChambre, [DOOR_SDB_CH]);
  paintSide(mb, x1, -1, Y, Y + 2.6, C.murChambre);
  wainscotBack(mb, x0, x1, Y, 0.7, '#EEE8F8', C.tranche, [[0.55, 1.45]]);
  plinthBack(mb, x0, x1, Y, [[0.55, 1.45]]);
  plinthSide(mb, x0, 1, Y, [[-0.32, 0.62]]);
  plinthSide(mb, x1, -1, Y);

  // ── Papier peint à étoiles (fond + mur droit) ──
  const busy = (x: number, y: number) =>
    (x > 3.6 && x < 5.0 && y > 4.1) || // fenêtre
    (x > 0.5 && x < 1.5 && y < 4.75) || // coulisse
    (x > -1.85 && x < -0.55 && y < 4.8) || // armoire
    (x > 1.7 && x < 2.9 && y > 4.05 && y < 5.0) || // étagère + cadre
    (x > -0.35 && x < 0.15 && y > 4.2 && y < 4.7); // cadre cœur
  let k = 0;
  for (let y = 3.75; y < 5.3; y += 0.4) {
    for (let x = x0 + 0.25 + ((k++ % 2) * 0.27); x < x1 - 0.15; x += 0.55) {
      if (busy(x, y)) continue;
      const r = 0.045 + ((Math.round(x * 7 + y * 3) % 3) * 0.012);
      flatShape(mb, starShape(r, r * 0.45), C.etoileMur, { pos: [x, y, Z_BACK + 0.004], rot: [0, 0, (x * 1.7) % 1] });
    }
  }
  for (let z = -1.5; z < 1.9; z += 0.55) {
    for (let y = 3.75; y < 5.3; y += 0.4) {
      flatShape(mb, starShape(0.05, 0.022), C.etoileMur, { pos: [x1 - 0.004, y + (z % 0.3), z], rot: [0, -Math.PI / 2, 0] });
    }
  }

  // ── Armoire (x −1,75 → −0,65 ; z −1,95 → −1,4 ; h 1,9) : caisson, penderie, vêtements ──
  {
    const x = new Xf(mb, [-1.2, Y, -1.675]);
    const W = 1.1;
    const D = 0.55;
    const body = '#F7F3FF';
    x.box(0.05, 1.86, D, body, { pos: [-W / 2 + 0.025, 0.95, 0] });
    x.box(0.05, 1.86, D, body, { pos: [W / 2 - 0.025, 0.95, 0] });
    x.roundedBox(W + 0.1, 0.09, D + 0.08, 0.03, C.bois, { pos: [0, 1.92, 0.02] });
    x.box(W, 0.1, D, C.bois, { pos: [0, 0.05, 0] });
    x.box(W - 0.1, 1.8, 0.02, '#E6DDF6', { pos: [0, 0.95, -D / 2 + 0.01] });
    x.box(W - 0.1, 0.03, D - 0.05, body, { pos: [0, 0.4, 0] });
    x.box(W - 0.1, 0.03, D - 0.05, body, { pos: [0, 1.62, 0] });
    x.cylinder(0.012, 0.012, W - 0.1, '#D9E3EA', { pos: [0, 1.5, 0], rot: [0, 0, Math.PI / 2] }, 6);
    // vêtements sur cintres : marinière, short rouge, pyjama
    const hang = (hx: number, col: THREE.ColorRepresentation, stripes?: THREE.ColorRepresentation) => {
      x.torus(0.1, 0.008, C.boisFonce, { pos: [hx, 1.42, 0], rot: [0, 0, 0] }, Math.PI, 3, 8);
      x.roundedBox(0.26, 0.34, 0.05, 0.02, col, { pos: [hx, 1.22, 0] });
      if (stripes) for (let i = 0; i < 4; i++) x.box(0.262, 0.03, 0.052, stripes, { pos: [hx, 1.1 + i * 0.07, 0] });
    };
    hang(-0.3, '#FFFFFF', '#4A6FB5');
    hang(0.0, '#B7D3F2');
    x.roundedBox(0.22, 0.18, 0.05, 0.02, C.rouge, { pos: [0.27, 1.32, 0] });
    x.torus(0.09, 0.008, C.boisFonce, { pos: [0.27, 1.42, 0] }, Math.PI, 3, 8);
    for (let i = 0; i < 3; i++) x.roundedBox(0.3, 0.06, 0.28, 0.02, [C.jaune, C.rose, C.bleu][i] ?? C.rose, { pos: [-0.2 + i * 0.05, 1.67 + i * 0.065, 0] });
    x.roundedBox(0.3, 0.12, 0.3, 0.03, C.sarcelle, { pos: [0.25, 0.48, 0] });
    for (const sx of [-0.45, 0.45]) x.sphere(0.04, C.bois, { pos: [sx, 0.0, 0.2] }, 6, 4);
  }
  ctx.shadows.add(-1.2, Y + 0.004, -1.6, 0.72, 0.38, 0.22);
  ctx.place('place_armoire', [-1.2, Y + 1.2, -1.6]);
  // portes (ouvertes : G rotation.y = −1,9 ; D = +1,9)
  {
    const door = (sign: 1 | -1, name: string, hx: number) => {
      const d = new LowBuilder();
      const w = 0.545;
      const cx = (sign * w) / 2;
      d.roundedBox(w, 1.7, 0.04, 0.015, '#F7F3FF', { pos: [cx, 0.85, 0] });
      d.box(w - 0.12, 1.45, 0.012, '#E9E1FA', { pos: [cx, 0.85, 0.022] });
      d.sphere(0.035, C.sarcelle, { pos: [sign * (w - 0.07), 0.85, 0.04] }, 8, 6);
      if (sign > 0) {
        // lune
        d.cylinder(0.11, 0.11, 0.01, C.jaune, { pos: [cx, 1.25, 0.03], rot: [Math.PI / 2, 0, 0] }, 20);
        d.cylinder(0.095, 0.095, 0.012, '#E9E1FA', { pos: [cx + 0.05, 1.28, 0.031], rot: [Math.PI / 2, 0, 0] }, 20);
      } else {
        d.extrude(starShape(0.11, 0.05), 0.01, C.jaune, { pos: [cx, 1.25, 0.025] });
      }
      const m = d.mesh(mat, name);
      m.position.set(hx, Y + 0.1, -1.38);
      ctx.part(name, m);
    };
    door(1, 'armoire_porteG', -1.73);
    door(-1, 'armoire_porteD', -0.67);
  }

  // ── Miroir sur pied (0,05 ; −1,55), tourné vers la caméra ──
  {
    const x = new Xf(mb, [0.05, Y, -1.55], [0, 0.6, 0]);
    for (const sx of [-0.3, 0.3]) {
      x.cylinder(0.025, 0.03, 1.35, C.bois, { pos: [sx, 0.68, 0] }, 6);
      x.box(0.06, 0.04, 0.36, C.bois, { pos: [sx, 0.02, 0] });
      x.sphere(0.04, C.moutarde, { pos: [sx, 1.37, 0] }, 8, 6);
    }
    const m = x.sub([0, 0.8, 0], [-0.08, 0, 0]);
    m.torus(0.26, 0.03, C.bois, { scale: [1, 1.75, 1] }, Math.PI * 2, 6, 28);
    m.cylinder(0.26, 0.26, 0.012, '#CFE9F2', { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.75] }, 28);
    m.box(0.04, 0.45, 0.006, '#FFFFFF', { pos: [-0.08, 0.08, 0.01], rot: [0, 0, -0.35] });
    m.box(0.022, 0.25, 0.006, '#FFFFFF', { pos: [0.0, 0.16, 0.01], rot: [0, 0, -0.35] });
  }
  ctx.shadows.add(0.05, Y + 0.004, -1.55, 0.38, 0.22, 0.18, 0.6);

  // ── Porte de coulisse (arche x 0,6 → 1,4 ; ouverte : rotation.y = −1,4) ──
  {
    const d = new LowBuilder();
    d.box(0.8, 1.4, 0.05, '#B9A6E0', { pos: [0.4, 0.7, 0] });
    d.add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18, 1, false, Math.PI / 2, Math.PI), '#B9A6E0', {
      pos: [0.4, 1.4, 0],
      rot: [Math.PI / 2, 0, 0],
    });
    d.box(0.6, 0.5, 0.012, '#C9B9EA', { pos: [0.4, 0.5, 0.03] });
    d.extrude(starShape(0.13, 0.06), 0.012, C.jaune, { pos: [0.4, 1.25, 0.025] });
    d.sphere(0.04, C.moutarde, { pos: [0.68, 0.8, 0.05] }, 8, 6);
    const door = d.mesh(mat, 'coulisse_chambre');
    door.position.set(0.6, Y, Z_BACK - 0.03);
    ctx.part('coulisse_chambre', door);
  }

  // ── Panier à linge en osier (1,85 ; −1,6) ; couvercle ouvert : rotation.x = −1,6 ──
  {
    const x = new Xf(mb, [1.85, Y, -1.6]);
    x.cylinder(0.25, 0.21, 0.5, '#D9B27C', { pos: [0, 0.25, 0] }, 16);
    for (const ty of [0.08, 0.2, 0.32, 0.44]) x.torus(0.24 - ty * 0.06 + 0.01, 0.012, '#C49A62', { pos: [0, ty, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 18);
    for (const sx of [-0.25, 0.25]) x.torus(0.05, 0.012, '#C49A62', { pos: [sx, 0.4, 0], rot: [0, Math.PI / 2, 0] }, Math.PI, 4, 8);
    x.box(0.12, 0.06, 0.04, C.rouge, { pos: [0.06, 0.5, 0.15], rot: [0, 0, 0.3] });
  }
  ctx.shadows.add(1.85, Y + 0.004, -1.58, 0.3, 0.3, 0.22);
  {
    const l = new LowBuilder();
    l.cylinder(0.27, 0.27, 0.04, '#C49A62', { pos: [0, 0.02, 0.25] }, 16);
    l.sphere(0.035, '#A87A55', { pos: [0, 0.055, 0.25] }, 8, 6);
    const lid = l.mesh(mat, 'panier_couvercle');
    lid.position.set(1.85, Y + 0.5, -1.85);
    ctx.part('panier_couvercle', lid);
  }
  ctx.place('place_panier', [1.85, Y + 0.42, -1.6]);

  // ── Table de chevet (3,25 ; −1,7), veilleuse champignon, (réveil : objet « reveil ») ──
  {
    const x = new Xf(mb, [3.25, Y, -1.72]);
    x.roundedBox(0.5, 0.55, 0.4, 0.04, '#BFE3D4', { pos: [0, 0.275, 0] });
    x.box(0.4, 0.008, 0.01, '#9CCBB8', { pos: [0, 0.36, 0.2] });
    x.sphere(0.03, C.rose, { pos: [0, 0.27, 0.21] }, 8, 6);
    x.cylinder(0.05, 0.065, 0.13, C.creme, { pos: [-0.1, 0.615, 0] }, 10);
  }
  ctx.shadows.add(3.25, Y + 0.004, -1.68, 0.32, 0.26, 0.2);
  ctx.place('place_chevet', [3.4, Y + 0.55, -1.62]);

  // ── Lit (x 3,7 → 4,9 ; z −1,95 → −0,05 ; matelas à 3,35), tête de lit « nuage » ──
  {
    const x = new Xf(mb, [4.3, Y, -1.0]);
    for (const sx of [-0.54, 0.54]) for (const sz of [-0.86, 0.86]) x.cylinder(0.045, 0.04, 0.16, C.bois, { pos: [sx, 0.08, sz] }, 8);
    x.roundedBox(1.22, 0.22, 1.9, 0.05, '#FBF6EE', { pos: [0, 0.26, 0] });
    x.roundedBox(1.16, 0.19, 1.84, 0.07, '#FFFFFF', { pos: [0, 0.455, 0] });
    // pied de lit bas (sommet y 3,6) avec un cœur
    x.roundedBox(1.24, 0.66, 0.07, 0.03, '#FBF6EE', { pos: [0, 0.47, 0.93] });
    x.cylinder(0.045, 0.045, 1.28, C.rose, { pos: [0, 0.8, 0.93], rot: [0, 0, Math.PI / 2] }, 10);
    x.extrude(heartShape(0.1), 0.012, C.rose, { pos: [0, 0.5, 0.966] });
  }
  cloudBoard(new Xf(mb, [4.3, Y, Z_BACK + 0.06]), 1.24, 0.95, 1.35, 0.08, '#F4F0FF');
  for (const [sx, sy] of [[-0.3, 1.12], [0.32, 1.08], [0.0, 1.25]] as const) {
    flatShape(mb, starShape(0.05, 0.022), C.jaune, { pos: [4.3 + sx, Y + sy, Z_BACK + 0.105] });
  }
  ctx.shadows.add(4.3, Y + 0.004, -1.0, 0.75, 1.05, 0.2);

  // oreiller (incliné de 25°, contre la tête de lit) et couette : parties mobiles
  {
    const o = new LowBuilder();
    o.roundedBox(0.74, 0.15, 0.44, 0.07, '#FFFFFF', {});
    o.box(0.6, 0.012, 0.06, '#D8CCEC', { pos: [0, 0.07, 0.1] });
    const pillow = o.mesh(mat, 'oreiller');
    pillow.position.set(4.3, 3.47, -1.68);
    pillow.rotation.x = 0.44;
    ctx.part('oreiller', pillow);
  }
  {
    const c = new LowBuilder();
    c.roundedBox(1.26, 0.22, 1.28, 0.09, '#A9C8F0', { pos: [0, 0.11, 0] });
    c.roundedBox(1.27, 0.08, 0.2, 0.04, '#FFFFFF', { pos: [0, 0.2, -0.56] });
    c.box(0.03, 0.26, 1.22, '#A9C8F0', { pos: [-0.63, -0.04, 0] });
    c.box(0.03, 0.26, 1.22, '#A9C8F0', { pos: [0.63, -0.04, 0] });
    for (const [sx, sz, r] of [[-0.35, -0.2, 0.07], [0.3, 0.05, 0.06], [-0.05, 0.38, 0.065], [0.38, -0.35, 0.05], [-0.38, 0.4, 0.05]] as const) {
      c.extrude(starShape(r, r * 0.45), 0.01, C.jaune, { pos: [sx, 0.215, sz], rot: [-Math.PI / 2, 0, sx * 3] });
    }
    const duvet = c.mesh(mat, 'couette');
    duvet.position.set(4.3, 3.35, -0.73);
    ctx.part('couette', duvet);
  }
  ctx.place('place_lit', [4.62, 3.58, -1.22]);
  ctx.place('place_oreiller', [4.3, 3.6, -1.6]);

  // ── Veilleuse champignon (chapeau = partie « veilleuse ») + guirlande lumineuse de la tête de lit ──
  {
    const v = new LowBuilder();
    v.dome(0.15, C.rose, { scale: [1, 0.75, 1] }, 18, 8);
    v.cylinder(0.15, 0.15, 0.02, '#FBD3DD', { pos: [0, 0.0, 0] }, 18);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const t = i % 2 ? 0.55 : 0.9;
      v.sphere(0.022, '#FFFFFF', { pos: [Math.cos(a) * 0.15 * Math.sin(t), 0.11 * Math.cos(t), Math.sin(a) * 0.15 * Math.sin(t)], scale: [1, 0.5, 1] }, 6, 4);
    }
    v.sphere(0.025, '#FFFFFF', { pos: [0, 0.112, 0], scale: [1, 0.5, 1] }, 6, 4);
    // guirlande : 9 petites ampoules le long du nuage
    const [vx, vy, vz] = VEILLEUSE_POS;
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const gx = 4.3 + (t - 0.5) * 1.15;
      const gy = Y + 1.0 + Math.sin(t * Math.PI) * 0.36 + (i % 2) * 0.03;
      v.sphere(0.03, [C.jaune, C.rose, '#BFE6E6', '#FFE9A8'][i % 4] ?? C.jaune, { pos: [gx - vx, gy - vy, Z_BACK + 0.12 - vz] }, 8, 6);
    }
    const lamp = v.mesh(ctx.mats.night, 'veilleuse');
    lamp.position.set(vx, vy, vz);
    ctx.part('veilleuse', lamp);
  }

  // ── Fenêtre au-dessus du lit (x 3,8 → 4,8 ; y 4,25 → 5,05), tringle ──
  windowFrame(mb, 3.8, 4.8, 4.25, 5.05);
  mb.cylinder(0.014, 0.014, 1.6, C.bois, { pos: [4.3, 5.18, Z_BACK + 0.12], rot: [0, 0, Math.PI / 2] }, 6);
  for (const sx of [3.5, 5.1]) mb.sphere(0.03, C.moutarde, { pos: [sx, 5.18, Z_BACK + 0.12] }, 8, 6);
  // rideaux roses à pois (fermés : rideauG.scale.x = rideauD.scale.x = 2,1)
  {
    const curtain = (sign: 1 | -1, name: string, ox: number) => {
      const c = new LowBuilder();
      const w = 0.36;
      for (let i = 0; i < 3; i++) {
        c.cylinder(0.055, 0.065, 0.98, C.rose, { pos: [sign * (0.06 + i * 0.12), -0.49, (i % 2) * 0.02], scale: [1, 1, 0.6] }, 8);
      }
      c.box(w, 0.06, 0.05, '#F08FA8', { pos: [sign * w / 2, -0.95, 0.01] });
      for (let i = 0; i < 8; i++) {
        c.sphere(0.016, '#FFFFFF', { pos: [sign * (0.05 + (i % 3) * 0.12), -0.15 - i * 0.1, 0.045], scale: [1, 1, 0.3] }, 6, 4);
      }
      const m = c.mesh(mat, name);
      m.position.set(ox, 5.16, Z_BACK + 0.1);
      ctx.part(name, m);
    };
    curtain(1, 'rideauG', 3.52);
    curtain(-1, 'rideauD', 5.08);
  }

  // ── Fauteuil bas du parent (5,4 ; −1,0), cap −1,2 ──
  {
    const x = new Xf(mb, [5.4, Y, -1.0], [0, -1.2, 0]);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.32, 0.32]) x.cylinder(0.035, 0.03, 0.08, C.boisFonce, { pos: [sx, 0.04, sz] }, 6);
    x.roundedBox(0.96, 0.2, 0.86, 0.08, '#E9A0B4', { pos: [0, 0.17, 0] });
    x.roundedBox(0.7, 0.08, 0.66, 0.04, '#F2BFCC', { pos: [0, 0.29, 0.05] });
    x.roundedBox(0.96, 0.6, 0.22, 0.1, '#E9A0B4', { pos: [0, 0.47, -0.34], rot: [-0.15, 0, 0] });
    for (const sx of [-0.43, 0.43]) x.roundedBox(0.14, 0.26, 0.8, 0.06, '#E9A0B4', { pos: [sx, 0.34, 0.0] });
    x.roundedBox(0.4, 0.3, 0.06, 0.03, C.creme, { pos: [0.1, 0.5, -0.2], rot: [-0.2, 0.3, 0.1] });
  }
  ctx.shadows.add(5.4, Y + 0.004, -1.0, 0.55, 0.6, 0.22, -1.2);
  ctx.place('place_fauteuil_parent', [5.4, Y + 0.33, -1.0]);

  // ── Tapis ovale, étagère à peluches, cadres ──
  mb.disc(0.8, '#E3C4EA', { pos: [2.2, Y + 0.007, 0.0], scale: [1, 1, 0.62] }, 36);
  mb.disc(0.66, '#F2E0F4', { pos: [2.2, Y + 0.01, 0.0], scale: [1, 1, 0.6] }, 36);
  {
    const x = new Xf(mb, [2.3, 4.2, Z_BACK]);
    x.roundedBox(1.0, 0.04, 0.22, 0.01, C.bois, { pos: [0, 0, 0.11] });
    for (const sx of [-0.4, 0.4]) x.box(0.03, 0.1, 0.03, C.boisFonce, { pos: [sx, -0.06, 0.02] });
    // ourson
    x.sphere(0.09, '#C98B5B', { pos: [-0.3, 0.11, 0.12] }, 10, 8);
    x.sphere(0.07, '#C98B5B', { pos: [-0.3, 0.24, 0.12] }, 10, 8);
    for (const ex of [-0.05, 0.05]) x.sphere(0.028, '#C98B5B', { pos: [-0.3 + ex, 0.3, 0.12] }, 6, 4);
    x.sphere(0.03, C.creme, { pos: [-0.3, 0.22, 0.18] }, 6, 4);
    // petit éléphant bleu
    x.sphere(0.1, '#9FB8E0', { pos: [0.02, 0.12, 0.12], scale: [1.2, 1, 1] }, 10, 8);
    x.sphere(0.075, '#9FB8E0', { pos: [0.12, 0.2, 0.14] }, 10, 8);
    x.sphere(0.06, '#B8CCEC', { pos: [0.08, 0.22, 0.2], scale: [0.4, 1, 1] }, 8, 6);
    x.capsule(0.02, 0.08, '#9FB8E0', { pos: [0.2, 0.14, 0.18], rot: [0.3, 0, 0.2] }, 2, 6);
    // poussin
    x.sphere(0.07, C.jaune, { pos: [0.33, 0.09, 0.12] }, 10, 8);
    x.sphere(0.05, C.jaune, { pos: [0.33, 0.19, 0.13] }, 8, 6);
    x.cone(0.015, 0.03, '#F28C38', { pos: [0.33, 0.19, 0.19], rot: [Math.PI / 2, 0, 0] }, 6);
  }
  wallFrame(mb, 2.3, 4.72, Z_BACK, 0.36, 0.28, C.violet, '#E8F4FB', 'montagne');
  wallFrame(mb, -0.1, 4.45, Z_BACK, 0.26, 0.3, C.rose, '#FFF3DC', 'coeur');

  // ── Mobile d'étoiles (4,3 ; 5,25 ; −0,9) : tourne autour de y ──
  {
    const m = new LowBuilder();
    m.cylinder(0.006, 0.006, 0.16, '#FFFFFF', { pos: [0, -0.08, 0] }, 4);
    m.cylinder(0.008, 0.008, 0.6, C.bois, { pos: [0, -0.16, 0], rot: [0, 0, Math.PI / 2] }, 4);
    m.cylinder(0.008, 0.008, 0.6, C.bois, { pos: [0, -0.16, 0], rot: [Math.PI / 2, 0, 0] }, 4);
    const items: [number, number, number, string, 'star' | 'moon' | 'cloud'][] = [
      [0.3, 0, 0.18, C.jaune, 'star'],
      [-0.3, 0, 0.12, C.rose, 'star'],
      [0, 0.3, 0.2, '#FFFFFF', 'cloud'],
      [0, -0.3, 0.15, C.jaune, 'moon'],
    ];
    for (const [ix, iz, len, col, kind] of items) {
      m.cylinder(0.004, 0.004, len, '#FFFFFF', { pos: [ix, -0.16 - len / 2, iz] }, 3);
      const y = -0.16 - len - 0.06;
      if (kind === 'star') m.extrude(starShape(0.07, 0.032), 0.02, col, { pos: [ix, y, iz - 0.01] });
      else if (kind === 'cloud') {
        m.sphere(0.05, col, { pos: [ix - 0.04, y, iz] }, 8, 6);
        m.sphere(0.065, col, { pos: [ix + 0.02, y + 0.02, iz] }, 8, 6);
        m.sphere(0.045, col, { pos: [ix + 0.08, y, iz] }, 8, 6);
      } else {
        m.torus(0.05, 0.022, col, { pos: [ix, y, iz], rot: [0, 0, 0.6] }, Math.PI * 1.2, 5, 10);
      }
    }
    const mobile = m.mesh(mat, 'mobile');
    mobile.position.set(4.3, Y + 2.6, -0.9);
    ctx.part('mobile', mobile);
  }

  // ── Plafonnier (partie « plafonnier ») ──
  {
    const p = new LowBuilder();
    p.dome(0.28, '#FFF3D0', { rot: [Math.PI, 0, 0], scale: [1, 0.45, 1] }, 20, 6);
    p.torus(0.28, 0.02, C.violet, { rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 24);
    const lamp = p.mesh(ctx.mats.lamp, 'plafonnier');
    lamp.position.set(1.9, Y + 2.58, -0.6);
    ctx.part('plafonnier', lamp);
  }

  return { id: 'chambre', mb, lampPos: [1.9, 4.95, -0.5] };
}
