# Animation et mise en scène

Ce document explique comment le lapin bouge et comment ajouter ou modifier une activité.

## Les briques

| Brique | Fichier | Rôle |
|---|---|---|
| Personnage | `src/characters/rig.ts` | `createBunny()`, `createMaman()`, `createPapa()`, `createCopain('souris' \| 'renard')`, `createMaitresse()`. Squelette en groupes (pas de skinning), tenues, yeux et bouche. |
| Poses | `src/anim/poses.ts` | Poses nommées (`POSES.sit`, `POSES.wave`…), en **décalages** par rapport au repos (debout, bras le long du corps). |
| Clip | `src/anim/types.ts` (`ClipDef`) | Suite de poses dans le temps, expressions, oscillateurs, événements, objets tenus. |
| Animator | `src/anim/Animator.ts` | Joue un clip avec fondu, ajoute les couches vivantes (respiration, clignement, oreilles, regard, nez). |
| Hopper | `src/anim/Hopper.ts` | Déplace le lapin par petits bonds le long d'une polyligne. |
| Mise en scène | `src/scene/stages/*.ts` | Pour chaque activité : programme de clips, objets posés, particules, autres personnages, animation du décor. |
| Metteur en scène | `src/scene/Director.ts` | Exécute les transitions (finir, coucou, ranger, tenue, marcher, chemin) puis joue la mise en scène. |
| Cible | `src/scene/staging.ts` (`targetAt`) | Où doit être le lapin à une heure donnée (activité, ancre, plan caméra, phase de l'école). |

## Repères des poses

Une pose donne, pour chaque articulation, une rotation ajoutée `r` (radians, axes locaux), un décalage
`p` et une échelle `s`. Les poses s'additionnent avec `pose(a, b, …)`.

- **Bras** : `r.x < 0` → vers l'avant ; `armL r.z > 0` / `armR r.z < 0` → écarté puis levé
  (≈ 2,4 = au-dessus de la tête) ; avant-bras `r.x < 0` → coude plié.
- **Jambes** : `r.x < 0` → vers l'avant (−1,4 ≈ horizontale).
- **Tête** : `r.x > 0` → menton baissé ; `r.y > 0` → regarde vers sa gauche ; `r.z > 0` → penchée.
- **Oreilles** : `earX1 r.x < 0` → en arrière ; `earX2 r.x > 0` → pointe pliée vers l'avant.

## Placement sur une ancre

Les ancres sont dans `src/core/nav/layout.ts` (maison, jardin) et `src/scene/village/` (école, église).
`pos` est la position de `root` pendant l'activité :

- `stand`, `sitFloor` : au sol ;
- `sit`, `stool`, `sitBed` : sur l'assise (chaise, marchepied, matelas) ;
- `lieBack` : couché, `root` incliné de `rotX` (voir `lyingRoot`).

`placeAtAnchor(rig, anchor)` (`src/anim/place.ts`) applique la position, le cap et l'inclinaison.

## Écrire un clip

```ts
export const flipHourglass: ClipDef = {
  name: 'flipHourglass',
  duration: 2.4,
  loop: false,
  base: POSES.stool,                 // posture de base
  keys: [
    { t: 0, pose: {} },
    { t: 0.6, pose: reachUp, ease: 'outBack' },
    { t: 1.6, pose: reachUp },
    { t: 2.4, pose: {} },
  ],
  faceKeys: [{ t: 0.6, eyes: 'wide', mouth: 'o' }, { t: 1.8, eyes: 'happy', mouth: 'smile' }],
  events: [{ t: 1.0, name: 'sablier' }],
  exitAt: [2.4],                     // instants où l'on peut quitter proprement le clip
  props: [{ name: 'brosse_a_dents', socket: 'handR', rot: [0, 0, 0] }],
};
```

- Un objet de `props` est pris dans la maison s'il y existe (`PROP_HOMES`), sinon un objet factice
  (`src/anim/fallbackProps.ts`). Il est rendu à sa place quand le clip suivant ne le tient plus.
- Les clips génériques (`wave`, `laugh`, `yawn`…) sont pensés debout. `onPosture(clip, 'sit')` en fait
  une variante assise.

## Ajouter ou modifier une activité

1. L'activité est déclarée dans `src/core/activities/registry.ts` (ancre, plan, tenue, images par seconde, phrase).
2. Sa mise en scène va dans le fichier de son groupe, `src/scene/stages/<groupe>.ts` :

```ts
dents: {
  program: [once(flipHourglass, 'stool'), { clip: brushTeeth2min, secs: 120 }, once(rinse, 'stool')],
  table: [],                                        // objets rendus visibles pendant l'activité
  fx: [{ kind: 'zzz', every: 3, at: 'tete' }],      // particules régulières
  extras: [{ who: 'maman', pos: [...], rotY: 0, program: [...] }],
  enter(rt) { /* au début */ },
  update(rt) { /* à chaque image, sans allocation */ },
  exit(rt) { /* remettre le décor en place */ },
},
```

3. Ses clips vont dans `src/anim/clips/<groupe>.ts`, exportés dans `CLIPS_<GROUPE>`.
4. Pour vérifier : `/?test=1&snap=1&at=2027-01-11T20:05` (heure), `&activity=dents` (forcer),
   `&clipTime=3` (figer), `&camera=SDB_LAVABO` (plan), puis `node scripts/shot.mjs` ou `node scripts/seq.mjs`.
   Pour relire une scène entière sur une seule image : `node scripts/film.mjs "<url>" <sortie.png> 12 2000 1`
   (`TOUCHE=5000` devant la commande touche le lapin à 5 s). `&stageFrom=<clip>` commence les repas et les jeux
   par ce geste (serveur de développement seulement).
