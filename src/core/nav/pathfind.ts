import {
  ANCHOR_DEFS,
  COULISSE_COST,
  NAV_EDGES,
  NAV_NODES,
  type AnchorDef,
  type AnchorId,
  type EdgeType,
  type NavEdge,
  type NavNode,
  type V3,
} from './layout';

/**
 * Recherche de chemin (PURE) : Dijkstra sur le petit graphe de la maison (≤ 40 nœuds).
 *
 *   const p = findPath([-0.2, 0.55, -1.35], 'sdb.lavabo');
 *   p.points    // [départ, nœuds…, standPos de l'ancre]
 *   p.segments  // [{type:'walk', from, to}, …, {type:'coulisse', from, to}, …]
 */

export interface PathSegment {
  type: EdgeType;
  from: V3;
  to: V3;
}

export interface PathResult {
  points: V3[];
  segments: PathSegment[];
  /** Identifiants des nœuds traversés (debug, tests). */
  nodes: string[];
  /** Longueur totale (unités de marche ; une coulisse compte COULISSE_COST). */
  cost: number;
  /** Ancre visée (position finale, cap…), null si on vise une position. */
  anchor: AnchorDef | null;
}

interface Adj {
  to: number;
  type: EdgeType;
  w: number;
}

const INDEX = new Map<string, number>(NAV_NODES.map((nd, i) => [nd.id, i]));

function dist(a: V3, b: V3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function edgeWeight(e: NavEdge, a: NavNode, b: NavNode): number {
  return e.type === 'coulisse' ? COULISSE_COST : dist(a.pos, b.pos);
}

const ADJ: Adj[][] = (() => {
  const adj: Adj[][] = NAV_NODES.map(() => []);
  for (const e of NAV_EDGES) {
    const ia = INDEX.get(e.a);
    const ib = INDEX.get(e.b);
    if (ia === undefined || ib === undefined) throw new Error(`nav : arête inconnue ${e.a} → ${e.b}`);
    const a = NAV_NODES[ia] as NavNode;
    const b = NAV_NODES[ib] as NavNode;
    const w = edgeWeight(e, a, b);
    (adj[ia] as Adj[]).push({ to: ib, type: e.type, w });
    (adj[ib] as Adj[]).push({ to: ia, type: e.type, w });
  }
  return adj;
})();

export function nodeById(id: string): NavNode | null {
  const i = INDEX.get(id);
  return i === undefined ? null : (NAV_NODES[i] as NavNode);
}

/**
 * Nœud le plus proche d'une position. L'écart vertical compte 4 fois plus :
 * on ne « saute » jamais d'un étage à l'autre en choisissant le nœud de départ.
 */
export function nearestNode(p: V3): NavNode {
  let best = NAV_NODES[0] as NavNode;
  let bestD = Infinity;
  for (const nd of NAV_NODES) {
    const dx = nd.pos[0] - p[0];
    const dy = (nd.pos[1] - p[1]) * 4;
    const dz = nd.pos[2] - p[2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = nd;
    }
  }
  return best;
}

/** Dijkstra entre deux nœuds : indices des nœuds et types des arêtes, ou null si injoignable. */
export function shortestNodePath(fromId: string, toId: string): { ids: string[]; types: EdgeType[]; cost: number } | null {
  const s = INDEX.get(fromId);
  const t = INDEX.get(toId);
  if (s === undefined || t === undefined) return null;
  const N = NAV_NODES.length;
  const d = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const prevType: EdgeType[] = new Array<EdgeType>(N).fill('walk');
  const done = new Uint8Array(N);
  d[s] = 0;
  for (let k = 0; k < N; k++) {
    let u = -1;
    let du = Infinity;
    for (let i = 0; i < N; i++) {
      const di = d[i] as number;
      if (!done[i] && di < du) {
        du = di;
        u = i;
      }
    }
    if (u < 0 || u === t) break;
    done[u] = 1;
    for (const a of ADJ[u] as Adj[]) {
      const nd = du + a.w;
      if (nd < (d[a.to] as number)) {
        d[a.to] = nd;
        prev[a.to] = u;
        prevType[a.to] = a.type;
      }
    }
  }
  if (!Number.isFinite(d[t] as number)) return null;
  const ids: string[] = [];
  const types: EdgeType[] = [];
  for (let v = t; v !== -1; v = prev[v] as number) {
    ids.push((NAV_NODES[v] as NavNode).id);
    if (v !== s) types.push(prevType[v] as EdgeType);
  }
  ids.reverse();
  types.reverse();
  return { ids, types, cost: d[t] as number };
}

const EPS = 0.05;

function build(fromPos: V3, ids: string[], types: EdgeType[], end: V3, cost0: number, anchor: AnchorDef | null): PathResult {
  const points: V3[] = [[fromPos[0], fromPos[1], fromPos[2]]];
  const segTypes: EdgeType[] = [];
  const push = (p: V3, type: EdgeType) => {
    const last = points[points.length - 1] as V3;
    if (dist(last, p) < EPS) {
      // Point confondu : on garde le type le plus « fort » (une porte reste une porte).
      if (type !== 'walk' && segTypes.length > 0) segTypes[segTypes.length - 1] = type;
      return;
    }
    points.push([p[0], p[1], p[2]]);
    segTypes.push(type);
  };
  ids.forEach((id, i) => {
    const nd = nodeById(id) as NavNode;
    push(nd.pos, i === 0 ? 'walk' : (types[i - 1] as EdgeType));
  });
  push(end, 'walk');
  const segments: PathSegment[] = [];
  let cost = cost0;
  for (let i = 0; i < segTypes.length; i++) {
    const from = points[i] as V3;
    const to = points[i + 1] as V3;
    const type = segTypes[i] as EdgeType;
    segments.push({ type, from, to });
  }
  cost += dist(fromPos, (nodeById(ids[0] as string) as NavNode).pos) + dist((nodeById(ids[ids.length - 1] as string) as NavNode).pos, end);
  return { points, segments, nodes: ids, cost, anchor };
}

/**
 * Chemin depuis une position quelconque jusqu'à une ancre.
 * Le dernier point est le `standPos` (au sol, devant le meuble) de l'approche la moins coûteuse ;
 * la montée sur l'assise (`anchor.pos`) est laissée au clip d'entrée. Si le lapin est déjà sur place,
 * le chemin ne contient qu'un point (aucun segment).
 */
export function findPath(fromPos: V3, toAnchorId: AnchorId | string): PathResult {
  const anchor = (ANCHOR_DEFS as Record<string, AnchorDef>)[toAnchorId];
  if (!anchor) throw new Error(`nav : ancre inconnue « ${toAnchorId} »`);
  // Déjà sur l'ancre (ou sur un de ses points d'approche) : pas de déplacement.
  if (dist(fromPos, anchor.pos) < EPS || anchor.approaches.some((a) => dist(fromPos, a.standPos) < EPS)) {
    return { points: [[...fromPos] as V3], segments: [], nodes: [], cost: 0, anchor };
  }
  const start = nearestNode(fromPos);
  let best: PathResult | null = null;
  for (const ap of anchor.approaches) {
    const sp = shortestNodePath(start.id, ap.node);
    if (!sp) continue;
    const r = build(fromPos, sp.ids, sp.types, ap.standPos, sp.cost, anchor);
    if (!best || r.cost < best.cost) best = r;
  }
  if (!best) throw new Error(`nav : ancre injoignable « ${toAnchorId} » depuis ${start.id}`);
  return best;
}

/** Chemin vers une position quelconque (le nœud le plus proche de la cible sert d'arrivée). */
export function findPathToPos(fromPos: V3, toPos: V3): PathResult {
  const start = nearestNode(fromPos);
  const goal = nearestNode(toPos);
  const sp = shortestNodePath(start.id, goal.id);
  if (!sp) throw new Error(`nav : ${goal.id} injoignable depuis ${start.id}`);
  return build(fromPos, sp.ids, sp.types, toPos, sp.cost, null);
}

/** Composantes connexes (tests). */
export function connectedComponents(): string[][] {
  const N = NAV_NODES.length;
  const seen = new Uint8Array(N);
  const comps: string[][] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue;
    const comp: string[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const u = stack.pop() as number;
      comp.push((NAV_NODES[u] as NavNode).id);
      for (const a of ADJ[u] as Adj[]) {
        if (!seen[a.to]) {
          seen[a.to] = 1;
          stack.push(a.to);
        }
      }
    }
    comps.push(comp);
  }
  return comps;
}

/** Longueur d'un chemin en unités de marche (hors coulisse) : utile pour estimer une durée de trajet. */
export function walkLength(p: PathResult): number {
  let L = 0;
  for (const s of p.segments) L += s.type === 'coulisse' ? 0 : dist(s.from, s.to);
  return L;
}

/** Estimation de la durée d'un trajet (s) : 1,0 u/s dedans, 1,2 u/s dehors, 1,5 s par coulisse, 0,6 s par porte. */
export function estimateDuration(p: PathResult): number {
  let t = 0;
  for (const s of p.segments) {
    if (s.type === 'coulisse') t += 1.5;
    else if (s.type === 'chemin') t += dist(s.from, s.to) / 1.2;
    else t += dist(s.from, s.to) / 1.0 + (s.type === 'door' ? 0.6 : 0);
  }
  return t;
}
