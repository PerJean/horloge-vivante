# Conception : personnage, animation & moteur

# Horloge vivante : spécification de l'architecture, du lapin et du système d'animation

Versions vérifiées sur npm le 14/12/2026. Aucun fichier n'a été créé : le dossier `C:\Users\pierr\source\repos\horlogeVivante` est toujours vide.

---

## 0. Décisions principales

- **Pile** : Vite 8 + TypeScript + Three.js avec `WebGLRenderer` (WebGL2). Sans framework d'interface. vite-plugin-pwa pour le hors-ligne, Vitest pour les tests unitaires, Playwright pour les tests de bout en bout et les captures.
- **Personnage** : une hiérarchie de groupes rigides, sans squelette déformant (pas de skinning). La géométrie de chaque articulation est fusionnée et colorée par sommets, avec un seul matériau toon partagé. Le lapin fait 24 à 32 draw calls et environ 5 000 triangles.
- **Animation** : des poses-clés authored en objets, compilées en `Float32Array`. On y ajoute des oscillateurs procéduraux, puis des couches additives (respiration, clignement, ressort des oreilles, regard). Les déplacements se font en sautillant sur un graphe de points de passage.
- **Pas d'état temporel** : tout se déduit de `(horloge, planning)`. On peut recharger la page à tout moment, ce qui sert à la fois pour la robustesse, pour le debug et pour les captures déterministes.
- **Moteur d'activités** : une fonction pure `resolveAt(schedule, now)`, et une machine à états pure `directorStep(state, input) → {state, effects}`. Les effets sont exécutés par une couche impure fine.

---

## 1. Pile technique

| Paquet | Version | Rôle |
|---|---|---|
| `three` | 0.187.0 (r187, 30/10/2026) | rendu 3D, `WebGLRenderer` (WebGL2 obligatoire depuis r163) |
| `@types/three` | 0.187.0 | types |
| `vite` | 8.4.3 (Node `^20.19 \|\| >=22.12`, compatible avec Node 25) | dev et build |
| `vite-plugin-pwa` | 2.0.0 (peer `vite ^8`, `workbox-* ^7.4.1`) | manifeste et service worker |
| `workbox-window` | 7.4.1 | enregistrement du service worker |
| `typescript` | 7.0.2 (compilateur natif ; replier sur 6.0.3 en cas de souci d'outillage) | `tsc --noEmit` uniquement, car Vite transpile seul |
| `vitest` | 5.1.2 | tests unitaires (environnement `node`) |
| `fast-check` | 4.11.0 | tests de propriétés sur le planning |
| `@playwright/test` | 1.66.0 | tests de bout en bout, captures, test d'endurance, hors-ligne |
| `lil-gui` | 0.21.0 (dev, chargé à la demande) | éditeur de poses en mode `?dev=rig` |

**Pourquoi WebGL plutôt que WebGPU.** La documentation three.js indique que les efforts portent désormais sur `WebGPURenderer`. Mais `WebGLRenderer` reste le plus éprouvé sur des tablettes anciennes, et le paquet est plus léger. Pour une scène low-poly, WebGPU n'apporte rien.

**Pourquoi TypeScript plutôt que JavaScript.**
- Une grande partie du projet est de la donnée : planning, registre d'activités, poses, clips, graphe de navigation. Les unions littérales (`ActivityId`, `JointName`, `AnchorId`…) font que le compilateur attrape les fautes de frappe dans des centaines de keyframes.
- Les fonctions pures sont typées, donc faciles à tester.
- Le coût est nul avec Vite, qui transpile seul, et Node 25 exécute les scripts `.ts` nativement.

**Cible navigateur** : `build.target: 'safari16'`, donc iPadOS ≥ 16.4 (Wake Lock disponible) et Chrome Android récent. Aucune télémétrie, aucun appel réseau à l'exécution.

### Configuration clé

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',            // '/horlogeVivante/' sur GitHub Pages, '/' sur Netlify
  build: { target: 'safari16', chunkSizeWarningLimit: 900 },
  plugins: [VitePWA({
    registerType: 'prompt', injectRegister: false,   // mise à jour appliquée la nuit (voir §6)
    includeAssets: ['favicon.svg', 'icons/*.png'],
    manifest: {
      name: "L'horloge du lapin", short_name: 'Horloge', lang: 'fr',
      display: 'fullscreen', display_override: ['fullscreen', 'standalone'],
      orientation: 'any', start_url: '.', scope: '.',
      background_color: '#1d2340', theme_color: '#1d2340',
      icons: [ {src:'icons/pwa-192.png',sizes:'192x192',type:'image/png'},
               {src:'icons/pwa-512.png',sizes:'512x512',type:'image/png'},
               {src:'icons/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'} ],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,json}'],
               navigateFallback: 'index.html', cleanupOutdatedCaches: true },
  })],
});
```

- **`tsconfig.json`** : `target ES2022`, `module ESNext`, `moduleResolution bundler`, `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `types: ["vite/client","vite-plugin-pwa/client"]`.
- **`vitest.config.ts`** : la première ligne est `process.env.TZ = 'Europe/Paris'`. Les workers en héritent. Une assertion de garde vérifie `new Date(2027,2,28,2,30).getHours() === 3`, ce qui prouve que le changement d'heure est actif dans les tests.
- **Scripts npm** :
  - `dev` : `vite --host`
  - `build` : `tsc --noEmit && vite build`
  - `preview` : `vite preview --host`
  - `test` : `vitest run`
  - `typecheck`
  - `e2e` : `playwright test`
  - `e2e:update` : `playwright test --update-snapshots`
  - `shots` (planche-contact)
  - `soak` : `playwright test --grep @soak`
  - `icons` : `node scripts/make-icons.ts`
- **Icônes** : `make-icons.ts` lance Playwright sur `?icon=1` pour faire un rendu 3D de la tête du lapin en 512², puis le découpe en 192, 512, maskable et apple-touch 180. Le paquet `@vite-pwa/assets-generator` (qui dépend de sharp) n'est donc pas nécessaire.
- **Hébergement** : GitHub Pages via `.github/workflows/deploy.yml`. Le workflow lance `npm ci`, `npm test`, puis `BASE_PATH=/horlogeVivante/ npm run build`, puis `actions/deploy-pages`. Netlify fonctionne aussi avec `base '/'`.
- **Note sur les tests sur tablette** : Wake Lock et le service worker exigent un contexte sécurisé. `vite --host` en http sur le réseau local ne suffit pas. Il faut utiliser un déploiement de prévisualisation (Netlify ou Pages).

### Arborescence

```
horlogeVivante/
├─ index.html                 # <canvas id="scene">, <div id="hud">, metas iOS (apple-touch-icon, mobile-web-app-capable,
│                             #   status-bar black-translucent), viewport-fit=cover, user-scalable=no
├─ package.json, tsconfig.json, vite.config.ts, vitest.config.ts, playwright.config.ts
├─ .github/workflows/deploy.yml   # tests + build + Pages ; workflow manuel pour régénérer les baselines Linux
├─ public/
│  ├─ favicon.svg
│  ├─ icons/…                 # générées par scripts/make-icons.ts
│  └─ planning.json           # optionnel : planning "config-as-code" (priorité < localStorage, > défaut intégré)
├─ scripts/
│  └─ make-icons.ts
├─ src/
│  ├─ main.ts                 # bootstrap : lit params debug → crée TimeSource → App ; HMR dispose
│  ├─ app/
│  │  ├─ App.ts               # assemble tout ; boucle update() ; branche Director ↔ Scene ↔ HUD ↔ services
│  │  ├─ Loop.ts              # rAF + plafond FPS dynamique + pause visibilité + mesure qualité adaptative
│  │  └─ EffectRunner.ts      # exécute les Effect[] du Director (impur) et renvoie 'stepDone'
│  ├─ core/                   # 100 % pur, sans three ni DOM → testé dans Node
│  │  ├─ time/
│  │  │  ├─ TimeSource.ts     # interface + RealClock + SimClock(start, speed) ; seul endroit avec Date.now()
│  │  │  └─ civil.ts          # parseHHMM, wallTimeToDate, localDayKey, addLocalDays (jamais +86400000)
│  │  ├─ schedule/
│  │  │  ├─ types.ts          # Schedule, Template, Slot, DayKey, HHMM
│  │  │  ├─ defaultSchedule.ts
│  │  │  ├─ resolve.ts        # resolveAt, slotsInWindow, outfitAt
│  │  │  ├─ validate.ts       # normalise/valide (tri, doublons, durée min, ids inconnus)
│  │  │  └─ storage.ts        # localStorage versionné + migrations + export/import JSON
│  │  ├─ activities/
│  │  │  ├─ types.ts          # ActivityDef, PropUse, OutfitId, AccessoryId…
│  │  │  └─ registry.ts       # ACTIVITIES : Record<ActivityId, ActivityDef>
│  │  ├─ director/
│  │  │  ├─ machine.ts        # directorStep (pur)
│  │  │  └─ planner.ts        # planTransition, estimateDurationSec, propPlacement (purs)
│  │  ├─ nav/
│  │  │  ├─ layout.ts         # pièces, portes, fenêtres, nœuds, arêtes, ancres (données)
│  │  │  └─ pathfind.ts       # Dijkstra + lissage du chemin (pur)
│  │  ├─ sky.ts               # élévation solaire approchée + phase ciel (pur)
│  │  ├─ dial.ts              # angles des aiguilles, arcs des secteurs (pur)
│  │  └─ rng.ts               # PRNG seedé (mulberry32)
│  ├─ scene/
│  │  ├─ createRenderer.ts    # config renderer + DPR + gestion perte de contexte
│  │  ├─ SceneRoot.ts         # scène, caméra, lumières constantes, zones
│  │  ├─ textures.ts          # DataTextures générées (gradient toon, ombre blob, motifs pyjama) – sans DOM
│  │  ├─ materials.ts         # cache de matériaux (≈ 15 instances au total)
│  │  ├─ MeshBuilder.ts       # primitives → BufferGeometry colorées par sommets → mergeGeometries
│  │  ├─ house/
│  │  │  ├─ House.ts          # construit les pièces (1 mesh fusionné / pièce)
│  │  │  ├─ rooms/chambre.ts, sdb.ts, cuisine.ts, salon.ts, jardin.ts
│  │  │  └─ sets/ecole.ts, eglise.ts   # décors distants, visibles seulement quand la zone est active
│  │  ├─ env/
│  │  │  ├─ SkyDome.ts        # dôme dégradé (ShaderMaterial), soleil/lune, étoiles (Points)
│  │  │  └─ DayNight.ts       # anime lumières/ciel/lampes émissives/rideaux selon sky + mode maison
│  │  ├─ props/
│  │  │  ├─ PropLibrary.ts    # brosse, verre, bol, cuillère, livre, cubes, balle, doudou, cartable, pelle…
│  │  │  └─ propAnimators.ts  # pages qui tournent, tour de cubes, balançoire, flamme bougie
│  │  ├─ fx/
│  │  │  ├─ Puff.ts           # nuage d'apparition (InstancedMesh 8)
│  │  │  ├─ Zzz.ts            # pool de 3 sprites
│  │  │  └─ Foam.ts           # mousse dentifrice (InstancedMesh 6)
│  │  └─ CameraRig.ts         # presets par ancre, suivi pendant la marche, adaptation au ratio
│  ├─ bunny/
│  │  ├─ rig.ts               # buildBunny() → BunnyRig (joints, sockets, faceParts)
│  │  ├─ parts.ts             # géométries des parties (dimensions §2)
│  │  ├─ outfits.ts           # coques de vêtements + matériaux par tenue + accessoires
│  │  └─ palette.ts           # couleurs du lapin
│  ├─ anim/
│  │  ├─ types.ts             # JointName, Pose, Key, ClipDef, Oscillator, ClipEvent
│  │  ├─ easing.ts
│  │  ├─ poses.ts             # bibliothèque de poses + helper pose()
│  │  ├─ compile.ts           # ClipDef → CompiledClip (Float32Array)
│  │  ├─ PoseBuffer.ts        # layout fixe joints×canaux, sample/blend/apply sans allocation
│  │  ├─ Animator.ts          # clip courant, fondu enchaîné, variantes seedées, événements
│  │  ├─ layers/
│  │  │  ├─ breathing.ts, blink.ts, earSpring.ts, lookAt.ts, idleNoise.ts, tailWag.ts
│  │  ├─ Hopper.ts            # locomotion sautillée sur un chemin
│  │  └─ clips/               # un fichier par famille : reveil.ts, repas.ts, habiller.ts, ecole.ts, jeux.ts,
│  │                          #   lecture.ts, dents.ts, nuit.ts, eglise.ts, transitions.ts (au_revoir, s_asseoir…)
│  ├─ ui/
│  │  ├─ Hud.ts               # mise en page (paysage/portrait), décalage anti-marquage OLED
│  │  ├─ AnalogClock.ts       # SVG : cadran 12 h, secteurs colorés + pictos, aiguilles en CSS transform
│  │  ├─ NextBubble.ts        # picto + mot + jauge
│  │  ├─ CurrentBadge.ts      # picto + mot de l'activité courante
│  │  ├─ pictos.ts            # SVG inline originaux (viewBox 64)
│  │  ├─ StartOverlay.ts      # « Toucher pour commencer » : voix + audio + wake lock + plein écran
│  │  ├─ parent/
│  │  │  ├─ ParentGate.ts     # appui long 3 s sur l'horloge + calcul simple
│  │  │  └─ ParentPanel.ts    # éditeur de planning, réglages, aperçu d'activité, export/import
│  │  └─ styles.css
│  ├─ services/
│  │  ├─ voice.ts             # speechSynthesis fr-FR + carillon WebAudio + heures calmes
│  │  ├─ wakeLock.ts
│  │  ├─ pwa.ts               # registerSW, update différée la nuit, registration.update() toutes les 6 h
│  │  └─ watchdog.ts          # détection saut d'horloge, erreurs → rechargement, statistiques mémoire
│  ├─ debug/
│  │  ├─ params.ts            # parseDebugParams (pur)
│  │  ├─ keys.ts
│  │  ├─ DebugOverlay.ts
│  │  ├─ RigEditor.ts         # ?dev=rig (lil-gui, import dynamique)
│  │  └─ testHooks.ts         # window.__horloge (si ?test=1 ou DEV)
│  └─ i18n/fr.ts              # tous les libellés et phrases
└─ tests/
   ├─ unit/…                  # §7
   └─ e2e/…                   # §7
```

---

## 2. Le lapin en primitives

### Conventions

- Unités : 1 = 1 m « échelle lapin ».
- Axes : Y vers le haut, le lapin regarde vers +Z.
- Hauteur : 0,95 au sommet de la tête, environ 1,36 au bout des oreilles. Tête très grosse (style chibi : tête d'environ 0,5 de large pour un corps de 0,42 de haut).
- Les articulations sont des `THREE.Group` dont l'origine est le pivot. Les maillages sont enfants des groupes.
- Les sphères se chevauchent aux jointures, ce qui cache les coutures (effet jouet en peluche).

### Hiérarchie, positions locales des pivots et maillages

```
bunnyRoot (Group)            pos (x,0,z) monde, rotation.y = cap
├─ shadowBlob                plan 0.55×0.45, DataTexture radiale, depthWrite=false (reste au sol)
└─ hips            (0, 0.26, 0)       ← canaux p (sautillement, assis, couché) + r
   ├─ [body]       Lathe en poire : y −0.12→0.18, rayon max 0.24 à y=0, échelle z 0.9   gris
   ├─ [belly]      sphère r0.17 éch.(1,1.25,0.5) à (0,0.02,0.15)                         crème
   ├─ tail         (0, 0.02, −0.21)   [pompon] icosaèdre r0.075 detail 1                 blanc cassé
   ├─ legL         (0.11, −0.06, 0.04) [cuisse] sphère r0.11 éch.(1,0.9,1.15) à (0,−0.04,0.03)
   │  └─ footL     (0, −0.13, 0.04)    [pied] capsule r0.055 L0.12 couchée sur Z à (0,−0.015,0.07) + coussinet crème
   ├─ legR         miroir
   ├─ backSocket   (0, 0.12, −0.2)     ← cartable
   └─ chest        (0, 0.16, 0)        ← colonne (flexion ≤ 25°)
      ├─ [upper]   sphère r0.19 éch.(1,0.9,0.85) à (0,0.04,0)                            gris
      ├─ armL      (0.17, 0.05, 0.03)  repos rz=+0.25
      │  ├─ [haut du bras] capsule r0.045 L0.10 à (0,−0.07,0)
      │  └─ forearmL (0, −0.14, 0)
      │     ├─ [avant-bras] capsule r0.042 L0.09 à (0,−0.06,0)
      │     └─ pawL  (0, −0.13, 0) [patte] sphère r0.05 crème ; socket handL (0,−0.02,0.03)
      ├─ armR      miroir → handR
      └─ neck      (0, 0.14, 0)
         └─ head   (0, 0.17, 0)        (centre de la tête ≈ y 0.73 monde)
            ├─ [skull]  sphère r0.24 (20×14) éch.(1.08,0.94,0.98)                         gris
            ├─ [muzzle] sphère r0.10 éch.(1.3,0.8,0.7) à (0,−0.07,0.19)                  crème
            ├─ [nose]   sphère r0.028 éch.(1.3,0.8,0.8) à (0,−0.03,0.255)                rose
            ├─ [tuft]   3 icosaèdres r0.04–0.05 vers (0,0.22,0.06)  ← mèche (signature)   gris clair
            ├─ [cheeks] 2 disques r0.045 à (±0.15,−0.06,0.18), orientés selon la normale, polygonOffset   rose
            ├─ mouth    (0,−0.08,0.245) : smile = 2 arcs torus (« ω ») ; open = disque ellipse + langue ;
            │           chew/o/grin = variantes ; visibilité commutée
            ├─ eyeL     (0.095, 0.02, 0.205) rot.y 0.25
            │  ├─ [eyeball] sphère r0.052 éch.(0.85,1.1,0.5)                              #1E1B22
            │  ├─ [reflets] sphères r0.016 et r0.008 en MeshBasic blanc
            │  └─ [closedArc] arc torus « ∪ » (yeux fermés) / « ∩ » (heureux), masqué par défaut
            ├─ eyeR     miroir
            ├─ hatSocket (0, 0.21, 0) ← bonnet de nuit / bonnet d'hiver
            ├─ earL1    (0.10, 0.19, −0.04) repos rz −0.18, rx −0.1
            │  ├─ [ear1] capsule r0.06 L0.22 éch.z 0.45 à (0,0.14,0) + intérieur rose r0.038 éch.z 0.2 (z +0.02)
            │  └─ earL2 (0, 0.26, 0)
            │     └─ [ear2] capsule r0.058 L0.14 éch.z 0.45 à (0,0.09,0) + intérieur
            └─ earR1/earR2 miroir ; repos earR2 rx +0.6 → oreille droite pliée vers l'avant (signature)
```

Les noms d'articulations :

```ts
type JointName = 'root'|'hips'|'chest'|'neck'|'head'|'earL1'|'earL2'|'earR1'|'earR2'
 |'armL'|'forearmL'|'pawL'|'armR'|'forearmR'|'pawR'|'legL'|'footL'|'legR'|'footR'|'tail'|'eyeL'|'eyeR';
```

Le clignement passe par `eyeX.scale.y`, et la tenue d'un objet par un `socket`.

### Palette (`bunny/palette.ts`)

| Élément | Couleur |
|---|---|
| Fourrure | `#9DA3AE` |
| Fourrure claire (mèche) | `#B9BEC7` |
| Crème (ventre, museau, pattes) | `#EDE6DA` |
| Pompon | `#F4F1EC` |
| Intérieur des oreilles | `#F2B8C0` |
| Nez | `#E58FA0` |
| Joues | `#F6B5C0` |
| Yeux | `#1E1B22` |
| Bouche | `#4A3B3B` |

### Rendu et fusion

- À la construction, `MeshBuilder` transforme chaque primitive, ajoute un attribut `color` par sommet, supprime `uv` (sinon `mergeGeometries` échoue sur des attributs hétérogènes), puis fusionne **tout ce qui est porté par une même articulation** en un seul `Mesh`.
- Matériau unique `MeshToonMaterial({ vertexColors: true, gradientMap })`. Le `gradientMap` est une `DataTexture` 4×1 à 3 paliers, en `NearestFilter`.
- Les reflets des yeux et les joues utilisent un `MeshBasicMaterial` partagé, également coloré par sommets.
- Résultat : environ 24 draw calls pour le corps et 6 à 8 pour les vêtements et accessoires visibles, soit environ 5 000 triangles. Le budget est vérifié par un test unitaire (moins de 8 000 triangles, moins de 34 meshes).

### Tenues et accessoires (`outfits.ts`)

Les coques sont construites une seule fois et ne sont jamais recréées.

- **Coques partagées** : `topHips` (bande sur le haut de `body`, échelle 1.06), `topChest` (sur `upper`), `sleeveL/R` (sur le haut du bras), `bottomHips` (bande basse), `thighL/R` (calottes de cuisse).
- **Changer de tenue** consiste uniquement à échanger le `material` sur ces coques (matériaux pris dans le cache) et à basculer `visible`.

| Tenue | Haut | Bas | Accessoires fixes |
|---|---|---|---|
| `pyjama` | motif rayures bleu ciel et blanc (DataTexture 32×32, UV conservés sur ces coques uniquement) | même motif | bonnet de nuit à pompon (en option, sur `hatSocket`) |
| `jour` | pull moutarde `#E9B949` | short vert canard `#2A9D8F` | — |
| `dimanche` | haut marine `#22304A` + col blanc (torus) | short marine | nœud papillon rouge `#C8553D` (2 cônes et une sphère) |

- **Accessoires** à la demande : `cartable` (boîte arrondie `#D1495B`, rabat, boucle jaune, bretelles en arcs de torus, sur `backSocket`) et `hiver` (écharpe torus et bonnet sur `hatSocket`, ajoutés automatiquement pour sortir de novembre à mars).
- **Effets de changement** :
  - `dress` : dans les clips `habiller_*` et `habiller_pyjama`, le canal de pose `dress ∈ [0,1]` pilote la coque du haut. Elle passe d'une échelle (1.3, 0.2, 1.3) au-dessus de la tête à l'échelle normale ; on voit le pull « descendre ». L'ancienne tenue disparaît sous l'effet `puff`.
  - `puff` : pour les autres changements (par exemple le passage à `dimanche` si le créneau `habiller` a été supprimé), le lapin tourne sur lui-même pendant 0,8 s et un nuage d'InstancedMesh masque l'échange.

### Garde-fous d'originalité

- Le lapin est gris : pas blanc comme Miffy ou Simon (Superlapin), pas noir comme Bing.
- Pas de bouche en X, pas de veste bleue (Peter Rabbit), pas de mimiques de Bugs Bunny.
- Signes distinctifs : mèche de trois touffes, oreille droite pliée, pull moutarde.
- Nom réglable par le parent, par défaut « Lapinou » (terme générique), inséré via `{nom}` dans les phrases.

---

## 3. Système d'animation procédural

### Types (`anim/types.ts`)

```ts
type Vec3 = readonly [number, number, number];
interface JointPose { r?: Vec3; p?: Vec3; s?: Vec3 }          // Euler XYZ (rad), offset, échelle
interface FaceState { eyes?: 'open'|'closed'|'happy'|'half'; mouth?: 'smile'|'open'|'o'|'chew'|'grin' }
type Pose = Partial<Record<JointName, JointPose>> & { face?: FaceState; dress?: number };
type EaseName = 'linear'|'step'|'inOutSine'|'inOutCubic'|'outQuad'|'outBack';
interface Key { t: number; pose: Pose; ease?: EaseName }               // ease = de la clé précédente vers celle-ci
interface Oscillator { joint: JointName; ch: 'r'|'p'|'s'; axis: 0|1|2; amp: number; freq: number;
                       phase?: number; from?: number; to?: number; fade?: number }  // mouvements répétitifs
interface ClipEvent { t: number; type: 'prop'|'outfit'|'fx'|'accessory'|'look'; arg: string }
interface ClipDef { id: ClipId; duration: number; mode: 'loop'|'once'; base: BasePose;
                    keys: Key[]; osc?: Oscillator[]; events?: ClipEvent[];
                    exitAt?: number[];                 // instants où l'on peut quitter proprement
                    layers?: { blink?: boolean; breath?: number; ears?: number; look?: boolean } }
type BasePose = 'stand'|'sit'|'sitFloor'|'stool'|'lieBack'|'lieSide'|'sitBed';
```

### Bibliothèque de poses (`anim/poses.ts`)

Le helper `pose(base, ...overrides)` fait une fusion profonde des poses. Poses fournies :

- Postures : `neutral`, `sit` (hips p.y = assise + 0,12, cuisses rx −1,4, pieds rx +1,2), `sitFloor`, `stool`, `sitBed`, `lieBack` (hips r.x −π/2, tête tournée vers la caméra), `lieSide`.
- Actions : `stretch` (bras levés, dos cambré, bouche `open`), `rubEyes`, `wave`, `spoonDip`, `spoonMouth`, `cupDrink`, `holdBook`, `pageTurn`, `brushPrep` (patte droite à la bouche, bouche `grin`), `handsJoined`, `sing`, `crouch`, `apex`, `land`, `armsUp` (pour enfiler un vêtement), `pickUp`, `throw`.

Chaque pose est testée dans `?dev=rig`. L'éditeur lil-gui expose des curseurs par articulation, un bouton « copier en TS » et un réglage de la position dans le clip.

### Compilation et échantillonnage, sans allocation par image

- `PoseBuffer` : un `Float32Array(J × 9)` (r, p, s par articulation), plus `face` et `dress` gérés à part.
- `compileClip(def, P.neutral) → CompiledClip` : les clés sont complétées depuis la pose de base, puis rangées dans des `Float32Array`.

```ts
function sampleClip(c: CompiledClip, t: number, out: PoseBuffer): void   // clés + oscillateurs
function blendPose(a: PoseBuffer, b: PoseBuffer, w: number, out: PoseBuffer): void
function applyPose(rig: BunnyRig, p: PoseBuffer): void                    // rotation.set / position / scale
```

- **Interpolation** : Euler canal par canal, avec l'easing de la clé. C'est suffisant parce que les amplitudes restent inférieures à π et que c'est facile à authorer.
- **Canaux discrets** : `face` change à l'instant de la clé, sans interpolation. Les pistes `p` ne concernent que `root` et `hips`.
- **Fondu enchaîné** : 0,35 s entre deux clips, sur un buffer de pose « gelée » de sortie.

### Variantes et longues durées

Une activité ne joue pas une seule boucle. `ActivityDef.loops` est une liste pondérée `{ clip, w }[]`, tirée par un PRNG seedé avec `hash(activité, date, n° de boucle)`. C'est déterministe, donc les captures sont reproductibles. Un « idle break » (regard vers la caméra, oreille qui frémit, étirement) est inséré toutes les 20 à 40 s.

Certains clips lisent `ctx.slotProgress`. Exemple : pendant `histoire`, la fréquence des bâillements augmente avec la progression du créneau.

### Couches additives (ordre d'application après la base)

| Couche | Effet |
|---|---|
| `breathing` | `chest.s.y += 0.015·sin(2πt/T)`, `hips.p.y += 0.004·…` ; T = 3,2 s éveillé, 5 s en dormant (amplitude ×1,5, la couverture suit) |
| `blink` | intervalle 2,5 à 6 s (seedé), 120 ms, double clignement dans 15 % des cas ; désactivé si `face.eyes ≠ 'open'` |
| `earSpring` | ressort amorti par oreille et par axe (rx, rz), k = 90, c = 9, dt plafonné à 1/20. Cible = repos − κ·(vitesse angulaire de la tête) − κ'·(accélération verticale des hanches). `ear2` a 1,5 fois l'amplitude, d'où l'effet de fouet. Petit frémissement d'une oreille toutes les 8 à 20 s. |
| `lookAt` | lacet et tangage de la tête vers une cible (caméra ou objet), répartis 30 % cou / 70 % tête, borne ±35°, lissage par smoothDamp ; déclenché par les événements `look` ou par les pauses |
| `idleNoise` | balancement de ±1° du `chest` à 0,2 Hz, pour éviter l'effet statue |
| `tailWag` | sur événement de joie |

### Locomotion sautillée (`Hopper.ts`)

```ts
interface PathPlan { pts: Float32Array /* x,z */; cum: Float32Array; total: number; doorsAt: number[] }
class Hopper { start(plan: PathPlan, from: {pos, heading}): void; update(dt: number, out: PoseBuffer): boolean /*fini*/ }
```

- Un saut dure 0,42 s pour une foulée de 0,32 unité, soit 0,76 u/s.
- Phase φ ∈ [0,1) :
  - φ < 0,15 : accroupi (s.y 0,9, s.x 1,05).
  - 0,15 à 0,5 : étiré (s.y 1,08), pieds rentrés (rx −0,6), bras en arrière.
  - Trajectoire : `hips.p.y = base + 0.13·4φ(1−φ)`.
  - Atterrissage : écrasement à 0,88 pendant 80 ms ; les oreilles retombent seules grâce au ressort.
- Anticipation de 0,2 s au départ, stabilisation de 0,25 s à l'arrivée.
- Cap : on suit la tangente avec une vitesse maximale de 6 rad/s. Un angle supérieur à 60° déclenche un « saut tournant » sur place.

### Graphe de navigation (`core/nav/layout.ts`)

La maison est une maison de poupée de plain-pied, coupée vers +Z : pas de mur avant, pas de plafond, caméra légèrement plongeante (environ 15°).

Les pièces sont alignées sur X, chacune de 4 × 3,6, murs de 2,4 :
- chambre [−8,−4]
- salle de bain [−4,0]
- cuisine/salle à manger [0,4]
- salon [4,8]
- jardin [8,15], portail à x = 14,5

Les portes intérieures sont centrées en z = −0,2 (largeur 0,9). Les décors distants sont l'école en x = +40 et l'église en x = +70.

```ts
interface NavNode { id: string; x: number; z: number; zone: ZoneId; room: RoomId }
interface NavEdge { a: string; b: string; kind?: 'walk'|'door'|'iris' }
interface Anchor  { id: AnchorId; room: RoomId; zone: ZoneId; pos: Vec3; heading: number;
                    approach: string; base: BasePose; enter?: ClipId; exit?: ClipId; camera: CameraPresetId }
```

```json
{ "nodes": [
  {"id":"ch_c","x":-6,"z":0.3,"zone":"maison","room":"chambre"},
  {"id":"p_ch_sdb","x":-4,"z":-0.2,"zone":"maison","room":"chambre"},
  {"id":"sdb_c","x":-2,"z":0.3,"zone":"maison","room":"sdb"},
  {"id":"p_sdb_cui","x":0,"z":-0.2,"zone":"maison","room":"cuisine"},
  {"id":"cui_c","x":2,"z":0.4,"zone":"maison","room":"cuisine"},
  {"id":"p_cui_sal","x":4,"z":-0.2,"zone":"maison","room":"salon"},
  {"id":"sal_c","x":6,"z":0.4,"zone":"maison","room":"salon"},
  {"id":"p_entree","x":8,"z":-0.2,"zone":"maison","room":"jardin"},
  {"id":"jar_c","x":11,"z":0.5,"zone":"maison","room":"jardin"},
  {"id":"jar_portail","x":14.5,"z":0.5,"zone":"maison","room":"jardin"},
  {"id":"eco_portail","x":36,"z":1.0,"zone":"ecole","room":"classe"},
  {"id":"egl_porte","x":66,"z":1.0,"zone":"eglise","room":"nef"} ],
  "edges": [ {"a":"ch_c","b":"p_ch_sdb","kind":"door"}, {"a":"p_ch_sdb","b":"sdb_c"},
             {"a":"jar_portail","b":"eco_portail","kind":"iris"}, {"a":"jar_portail","b":"egl_porte","kind":"iris"} ],
  "anchors": [
    {"id":"sdb.lavabo","room":"sdb","zone":"maison","pos":[-3.3,0.2,-0.6],"heading":1.5708,
     "approach":"sdb_c","base":"stool","enter":"monter_marchepied","exit":"ranger_brosse","camera":"sdb.lavabo"} ] }
```

Ancres prévues :
- maison : `ch.lit`, `ch.armoire`, `ch.tapis`, `sdb.lavabo`, `cui.chaise`, `sal.fauteuil`, `sal.tapis`, `jar.bac_sable`, `jar.balancoire`, `maison.porte`
- école : `eco.pupitre`, `eco.cantine`
- église : `egl.banc`

**Règle d'ancrage** (vérifiée par test) : le lapin fait face à la caméra (cap dans un cône de ±60° autour de +Z), ou il est de profil devant un miroir ou un tableau. Il n'est jamais de dos. C'est pourquoi le lavabo et le miroir sont sur le mur latéral, et le tableau de l'école aussi.

**Recherche de chemin** (`pathfind.ts`) : Dijkstra sur au plus 40 nœuds. Chemin = position actuelle → nœud le plus proche → … → `approach` → ancre. Les arêtes `iris` coupent le chemin en deux segments séparés par une transition en iris (masque radial CSS de 0,6 s, pendant lequel on bascule la visibilité des zones).

### Caméra (`CameraRig.ts`)

- Un preset `{pos, target, fov}` par ancre, avec une variante portrait. La distance est multipliée par `max(1, refAspect/aspect)^0.8`.
- Pendant la marche, la cible suit le lapin (+0,6 en y) et la caméra garde la direction du preset de la pièce. Le passage d'une pièce à l'autre devient un travelling latéral façon maison de poupée.
- Lissage par smoothDamp critique (0,8 s). Aucun mouvement parasite.

---

## 4. Moteur d'activités

### Types du planning

```ts
type DayKey = 'lun'|'mar'|'mer'|'jeu'|'ven'|'sam'|'dim';
type ActivityId = 'reveil'|'petit_dej'|'habiller'|'ecole'|'cantine'|'gouter'|'jouer'|'jouer_dehors'|'lire'
  |'dejeuner'|'diner'|'pyjama'|'dents'|'histoire'|'dormir'|'eglise'|'temps_libre';
type HHMM = string;                                  // /^([01]\d|2[0-3]):[0-5]\d$/
interface Slot { start: HHMM; activity: ActivityId; announce?: boolean; outfit?: OutfitId; variant?: string }
interface Template { label: string; slots: Slot[] }  // fin d'un créneau = début du suivant ; le dernier va jusqu'au 1er du lendemain
interface Schedule { version: 1; week: Record<DayKey, string>; templates: Record<string, Template>;
                     overrides?: Record<string /*YYYY-MM-DD*/, string /*templateId*/> }
```

Il n'y a jamais de trou : la nuit est simplement `dormir` de 20:30 jusqu'au réveil du lendemain.

### Planning par défaut (`defaultSchedule.ts`)

Hypothèses à confirmer par le parent : réveil à 07:30 le mercredi et le samedi, 08:00 le dimanche, église de 09:30 à 11:15 trajet compris.

```json
{ "version": 1,
  "week": {"lun":"ecole","mar":"ecole","mer":"maison","jeu":"ecole","ven":"ecole","sam":"maison","dim":"dimanche"},
  "overrides": {},
  "templates": {
    "ecole": {"label":"Jour d'école","slots":[
      {"start":"07:00","activity":"reveil"},{"start":"07:15","activity":"petit_dej"},
      {"start":"07:40","activity":"habiller","outfit":"jour"},{"start":"08:10","activity":"ecole"},
      {"start":"12:00","activity":"cantine","announce":false},{"start":"13:30","activity":"ecole","announce":false},
      {"start":"16:30","activity":"gouter"},{"start":"17:00","activity":"jouer"},{"start":"18:00","activity":"lire"},
      {"start":"19:00","activity":"diner"},{"start":"19:45","activity":"pyjama"},{"start":"20:00","activity":"dents"},
      {"start":"20:15","activity":"histoire"},{"start":"20:30","activity":"dormir"}]},
    "maison": {"label":"Mercredi / samedi","slots":[
      {"start":"07:30","activity":"reveil"},{"start":"07:45","activity":"petit_dej"},
      {"start":"08:15","activity":"habiller","outfit":"jour"},{"start":"08:45","activity":"jouer"},
      {"start":"10:00","activity":"lire"},{"start":"10:45","activity":"jouer"},{"start":"12:00","activity":"dejeuner"},
      {"start":"13:00","activity":"jouer_dehors"},{"start":"16:30","activity":"gouter"},{"start":"17:00","activity":"jouer"},
      {"start":"18:00","activity":"lire"},{"start":"19:00","activity":"diner"},{"start":"19:45","activity":"pyjama"},
      {"start":"20:00","activity":"dents"},{"start":"20:15","activity":"histoire"},{"start":"20:30","activity":"dormir"}]},
    "dimanche": {"label":"Dimanche","slots":[
      {"start":"08:00","activity":"reveil"},{"start":"08:15","activity":"petit_dej"},
      {"start":"08:50","activity":"habiller","outfit":"dimanche"},{"start":"09:30","activity":"eglise"},
      {"start":"11:15","activity":"jouer"},{"start":"12:00","activity":"dejeuner","variant":"famille"},
      {"start":"13:30","activity":"jouer_dehors"},{"start":"16:30","activity":"gouter"},{"start":"17:00","activity":"jouer"},
      {"start":"18:00","activity":"lire"},{"start":"19:00","activity":"diner"},{"start":"19:45","activity":"pyjama"},
      {"start":"20:00","activity":"dents"},{"start":"20:15","activity":"histoire"},{"start":"20:30","activity":"dormir"}]}
  } }
```

**Ordre de priorité au chargement** : `localStorage['horloge.v1.schedule']`, puis `public/planning.json`, puis le planning par défaut intégré. Chaque source passe par `validateSchedule`. Si une source est invalide, on passe à la suivante et un badge s'affiche dans le panneau parent.

### Fonctions pures (`core/schedule/resolve.ts`)

```ts
interface ResolvedSlot { activity: ActivityId; start: Date; end: Date; date: string /*YYYY-MM-DD local*/;
                         index: number; slot: Slot }
interface Resolution { current: ResolvedSlot; next: ResolvedSlot; progress: number /*[0,1)*/ }
function wallTimeToDate(y: number, m: number, d: number, hhmm: HHMM): Date   // new Date(y,m,d,h,min,0,0)
function templateFor(s: Schedule, y: number, m: number, d: number): Template // overrides > week
function occurrences(s: Schedule, from: Date, days: number): ResolvedSlot[]  // veille..lendemain, triées
function resolveAt(s: Schedule, now: Date): Resolution
function slotsInWindow(s: Schedule, from: Date, to: Date): ResolvedSlot[]    // pour le cadran
function outfitAt(s: Schedule, now: Date): OutfitId    // remonte les créneaux jusqu'au dernier avec tenue explicite
function gaugeFill(r: Resolution, now: Date, windowMin = 60): number
```

- **Algorithme de `resolveAt`** :
  1. Prendre la date locale de `now`.
  2. Générer les occurrences de la veille, du jour et du lendemain avec `wallTimeToDate`. Pour changer de jour, utiliser `new Date(y, m, d±1)`, jamais ±86 400 000 ms.
  3. Trier les occurrences.
  4. `current` = dernière occurrence dont le début est ≤ now ; `next` = la suivante, avec `end = next.start`.
  5. `progress = (now − start) / (end − start)` en millisecondes absolues, ce qui est juste même pendant une nuit de changement d'heure.
- **Changement d'heure** : on compare toujours des heures murales locales converties en `Date`.
  - Passage à l'heure d'été (dernier dimanche de mars, 02:00 → 03:00) : une heure qui n'existe pas, par exemple 02:30, est décalée à 03:30 par le moteur JS. `validate` avertit si un créneau tombe entre 02:00 et 03:00.
  - Passage à l'heure d'hiver : une heure ambiguë prend la première occurrence.
  - Tous les créneaux réels sont entre 07:00 et 21:00, donc seule la durée de la nuit change (9,5 h ou 10,5 h).
- **Changement de l'horloge système** (NTP, fuseau horaire) : on refait la résolution à chaque tick (4 Hz), donc l'application est toujours juste. Le Director reçoit aussi `timeJump` si l'écart avec l'heure attendue dépasse 120 s simulées.
- **Jauge de la bulle « prochaine activité »** : `fill = 1 − min(reste, W)/W` avec `W = min(durée du créneau, 60 min)`. La jauge se remplit pendant la dernière heure (comme un sablier), ce qui est plus lisible pour un enfant que 10 h de nuit. Au-delà de 60 min, la bulle affiche « à 16:30 » ; en dessous, des points ou des minutes.
- **Cadran** : 12 h, avec une fenêtre glissante `[now − 30 min, now + 11 h 30)`. Chaque secteur est placé à son angle réel sur le cadran. La partie passée est atténuée. On évite ainsi la bascule brutale à midi.

### Registre d'activités (`core/activities/registry.ts`)

```ts
interface PropUse { prop: PropId; attach?: SocketId /*'handL'|'handR'|'backSocket'|'hatSocket'*/; at?: SpotId }
interface WeightedClip { clip: ClipId; w: number }
interface ActivityDef {
  id: ActivityId; label: string; short: string;          // short ≤ 8 caractères, sous le picto
  zone: 'maison'|'ecole'|'eglise'; room: RoomId; anchor: AnchorId;
  enter?: ClipId; once?: ClipId; loops: WeightedClip[]; exit?: ClipId;
  departure?: ClipId;                                    // joué à maison.porte si on quitte la zone
  props: PropUse[]; outfit: OutfitId | 'keep'; accessories?: AccessoryId[]; seasonalOutdoor?: boolean;
  camera?: CameraPresetId; lighting?: 'auto'|'lampes'|'nuit';
  picto: PictoId; color: string; voice: { start: string; soon?: string }; announce: boolean;
}
```

Exemple :

```ts
dents: { id:'dents', label:'Se brosser les dents', short:'Dents', zone:'maison', room:'sdb', anchor:'sdb.lavabo',
  enter:'monter_marchepied', exit:'ranger_brosse',
  loops:[{clip:'dents_brosse',w:4},{clip:'dents_rincer',w:1},{clip:'sourire_miroir',w:1}],
  props:[{prop:'brosse',attach:'handR'},{prop:'verre_dents',at:'sdb.tablette'}],
  outfit:'keep', picto:'dents', color:'#48CAE4', announce:true,
  voice:{ start:"On va se brosser les dents ! Et toi ?", soon:"Bientôt, les dents !" } }
```

Le clip `dents_brosse` (2,4 s en boucle) :
- clés : `brushPrep` → bascule vers la joue gauche avec inclinaison de la tête à 1,2 s → retour
- oscillateur : `{joint:'forearmR', ch:'r', axis:2, amp:0.25, freq:3, from:0.15, to:2.25, fade:0.1}`
- événements : `fx:mousse` à 0,1 s et à 1,3 s
- `exitAt: [0, 1.2]`

Les créneaux surchargent `outfit` et `variant` (par exemple `famille`).

| Activité | Pièce et ancre | Boucles (variantes) | Objets | Tenue | Couleur |
|---|---|---|---|---|---|
| reveil | chambre, ch.lit (assis au bord) | enter `reveil_etirement` (s'assoit, s'étire, bâille, se frotte les yeux) ; `pieds_balancent`, `coucou` | — | keep (pyjama) | #FFD166 |
| petit_dej | cuisine, cui.chaise | `manger_cuillere`×3, `boire_tasse` | bol, cuillère (main D), tasse | keep | #F6AE2D |
| habiller | chambre, ch.armoire | enter `armoire_ouvrir` ; once `habiller_pull` (dress 0→1, événement outfit) ; `chaussettes`, `miroir_tourne` | pull (main) | slot.outfit ?? jour | #C77DFF |
| ecole | école, eco.pupitre | departure `au_revoir` + cartable ; `dessiner`×3, `lever_doigt`, `regarder_tableau` | crayon, feuille ; cartable posé à l'arrivée | keep + cartable en trajet | #4EA8DE |
| cantine | école, eco.cantine | `manger_fourchette`, `boire_verre` | plateau | keep | #7FB7E6 |
| gouter | cuisine, cui.chaise | `croquer_pomme`, `boire_lait` | pomme, verre | keep | #FFB4A2 |
| jouer | salon, sal.tapis (sitFloor) | `cubes_tour` (la tour monte puis tombe, rire), `balle`, `doudou_calin` | 6 cubes, balle, doudou | keep | #80ED99 |
| jouer_dehors | jardin, jar.bac_sable ou jar.balancoire | `pelle_sable`, `balancoire` (ancre mobile), `bonhomme_neige` (saisonnier) | pelle, seau | keep + hiver si novembre–mars | #52B788 |
| lire | salon, sal.fauteuil | `lire_page` (page qui tourne toutes les ~6 s), `lire_rire` | livre | keep | #F28482 |
| dejeuner | cuisine, cui.chaise (variante famille : nappe, plats) | `manger_fourchette`, `boire_verre`, `essuyer_bouche` | assiette, fourchette, verre | keep | #F4845F |
| diner | idem, lampe allumée | idem + `bailler` rare | idem + bol de soupe | keep | #E76F51 |
| pyjama | chambre, ch.tapis | once `habiller_pyjama` ; `plier_habits`, `chaussons` | habits pliés | pyjama | #9D8DF1 |
| dents | salle de bain, sdb.lavabo (marchepied, profil miroir) | voir l'exemple ci-dessus | brosse, verre, mousse | keep | #48CAE4 |
| histoire | chambre, ch.lit (sitBed) | `histoire_page`, `bailler` (∝ progression) | livre ; lampe de chevet | keep | #B392AC |
| dormir | chambre, ch.lit (lieBack/lieSide) | `dormir_respire`, `dormir_retourne` toutes les 5–10 min ; Zzz | couverture, doudou | pyjama | #2B2D6E |
| eglise | église, egl.banc | departure `au_revoir` ; `mains_jointes`, `chanter` (bouche et balancement), `ecouter` | — | slot.outfit ?? dimanche | #CDB4DB |
| temps_libre | salon, sal.tapis | `idle_regarde`, `sautille` | — | keep | #CED4DA |

Phrases vocales (`i18n/fr.ts`), avec `{nom}` possible :

| Activité | Phrase |
|---|---|
| reveil | « Bonjour ! C'est l'heure de se réveiller. » |
| petit_dej | « C'est l'heure du petit-déjeuner ! » |
| habiller | « On s'habille ! » |
| ecole | « C'est l'heure d'aller à l'école. Bonne journée ! » |
| gouter | « C'est l'heure du goûter ! » |
| jouer | « C'est l'heure de jouer ! » |
| jouer_dehors | « On va jouer dehors ! » |
| lire | « C'est l'heure de lire ! » |
| dejeuner | « À table ! C'est l'heure du déjeuner. » |
| diner | « À table ! C'est l'heure du dîner. » |
| pyjama | « C'est l'heure de mettre son pyjama. » |
| histoire | « C'est l'heure de l'histoire du soir. » |
| dormir | « Bonne nuit, fais de beaux rêves. » (volume ×0,6) |
| eglise | « C'est l'heure d'aller à l'église. » |

Une pré-annonce optionnelle « Dans cinq minutes : {label} » peut être activée.

**Objets** : chaque objet a un emplacement de rangement (`home`). La fonction pure `propPlacement(activity, phase) → Map<PropId, 'home' | SocketId | SpotId>` donne l'état cible. Le clip `exit` remet l'objet à sa place par un événement `prop:home`. Pendant un « snap », on applique directement l'état cible.

### Machine à états (`core/director/machine.ts`, pure)

```ts
type Step =
 | { kind: 'exit'; clip: ClipId }                       // finit le geste (attend un exitAt, max 2 s) puis se lève
 | { kind: 'props'; place: Record<PropId, string> }
 | { kind: 'outfit'; outfit: OutfitId; accessories: AccessoryId[]; fx: 'puff'|'none' }
 | { kind: 'walk'; to: string }                         // nœud ou ancre ; replanifiable
 | { kind: 'clip'; clip: ClipId }                       // au_revoir, retour_maison…
 | { kind: 'iris'; toZone: ZoneId; spawnAt: string }
 | { kind: 'enter'; clip: ClipId };
type DirectorState =
 | { kind: 'boot' }
 | { kind: 'performing'; activity: ActivityId; slotKey: string; loopN: number }
 | { kind: 'transition'; to: ActivityId; slotKey: string; steps: Step[]; i: number }
 | { kind: 'locked'; activity: ActivityId };            // ?activity=… (debug)
type DirectorInput =
 | { type: 'resolve'; now: number; res: Resolution; realSecLeft: number }
 | { type: 'stepDone' } | { type: 'loopDone' } | { type: 'timeJump' } | { type: 'lock'; id: ActivityId | null };
type Effect =
 | { type: 'snap'; activity: ActivityId; outfit: OutfitId; accessories: AccessoryId[]; seed: number }
 | { type: 'runStep'; step: Step } | { type: 'abortStep' } | { type: 'playLoop'; clip: ClipId; seed: number }
 | { type: 'announce'; activity: ActivityId; kind: 'start'|'soon' } | { type: 'hud'; res: Resolution };
function directorStep(s: DirectorState, i: DirectorInput, ctx: PlannerCtx): { state: DirectorState; effects: Effect[] };
function planTransition(from: Place, to: ActivityDef, slot: ResolvedSlot, ctx: PlannerCtx): Step[];
function estimateDurationSec(steps: Step[], ctx: PlannerCtx): number;
```

**Règles** :

1. **Au démarrage** (`boot`), sur le premier `resolve` : effet `snap`. Le lapin est placé à l'ancre avec la tenue `outfitAt(now)`, les objets placés, la caméra au preset, la lumière immédiate, et la boucle démarre à une phase aléatoire seedée. **Pas de voix au démarrage.**
2. **Pendant `performing`**, si `res.current.activity` (ou `slotKey`) change, on planifie la transition : `exit` → `props` (rangement) → `outfit` (si la tenue change et que l'activité cible ne fait pas `dress` elle-même ; effet `puff`) → si la zone change : `walk maison.porte` → `clip departure` → `walk jar_portail` → `iris` → `walk` → sinon `walk ancre` → `enter` → `props` (prise). En même temps, on émet `announce` (si `announce` est vrai, que la voix est active et qu'on n'est pas en heures calmes) et `hud`.
3. **Snap au lieu de transition** si `realSecLeft < estimateDurationSec(steps) + 5`, si `timeJump`, si `?snap=1`, ou après une sortie de veille de plus de 60 s.
4. **Re-ciblage** : si l'activité change en cours de transition, on émet `abortStep`. Une étape `walk` s'interrompt immédiatement ; une étape `clip` va à son prochain `exitAt` (au plus 1 s). Puis on replanifie depuis la position courante (nœud le plus proche).
5. **Créneaux consécutifs identiques** (par exemple `ecole` puis `ecole` après la cantine) : pas de déplacement si l'ancre est la même ; sinon une transition normale sans annonce.

### Jour et nuit (`core/sky.ts` + `DayNight.ts`)

- `skyDarkness = max(darknessSoleil(now, lat, lon), darknessPlanning(activité))`.
  - La position du soleil vient d'un calcul NOAA simplifié (environ 30 lignes), avec par défaut le centre de la France (46,6 ; 2,4), réglable dans le panneau parent.
  - Composante planning : `dormir` = 1 (lune et étoiles forcées, même à 20:30 en juin) ; `pyjama`, `dents` et `histoire` = 0,6 (crépuscule).
- **Mode maison** :
  - `nuit` pendant `dormir` : hémisphère bleuté à 0,15, directionnelle « lune » faible, veilleuse émissive et la PointLight à 0,6 chaude, rideaux de la chambre fermés.
  - `lampes` quand le ciel est sombre et que le lapin est éveillé : abat-jours émissifs, teinte chaude.
  - `jour` sinon.
- Transitions lissées sur 60 s.
- **Nombre de lumières constant** (Hemisphere + Directional + 1 PointLight déplacée vers la lampe de la pièce courante, intensité 0 si inutile). Ajouter ou retirer une lumière provoque une recompilation des shaders.

---

## 5. Debug et accélération

**Paramètres d'URL** (`debug/params.ts`) :

```ts
function parseDebugParams(search: string, today: Date): DebugConfig
```

| Paramètre | Effet |
|---|---|
| `?t=07:58` | heure murale simulée |
| `?day=dim` | jour de semaine le plus proche, combinable avec `t` |
| `?at=2027-03-28T01:55` | instant précis |
| `?speed=60` | 1 s réelle = 60 s simulées |
| `?activity=dents` | état `locked`, on ignore l'horloge |
| `?snap=1` | jamais de déplacement |
| `?freeze=1&clipTime=0.5` | pose figée, sans clignement ni bruit |
| `?seed=42` | graine du hasard |
| `?voice=0` | voix coupée |
| `?fps=60` | plafond de FPS |
| `?dpr=1` | pixel ratio |
| `?quality=low\|auto\|high` | qualité |
| `?debug=1` | overlay : FPS, draw calls, triangles, géométries et textures, programmes, tas JS, état du Director, activité courante et suivante, heure simulée |
| `?test=1` | active `window.__horloge` |
| `?noOverlay=1` | pas d'écran de démarrage |
| `?camera=sdb.lavabo` | preset de caméra |
| `?dev=rig` | éditeur de poses |
| `?icon=1` | rendu de l'icône |

**`SimClock`** : `now = startMs + (performance.now() − perf0) × speed`. Toute l'application lit l'heure via `TimeSource`. Une règle de revue interdit `Date.now()` et `new Date()` hors de `core/time`.

Les animations tournent en temps réel. Avec un `speed` élevé, la règle 3 du §4 (snap si le créneau est trop court) garde un comportement cohérent.

**Raccourcis clavier**, actifs si `debug=1` :

| Touche | Action |
|---|---|
| Espace | pause de la simulation |
| ← / → | ±15 min |
| Maj + ← / → | ±1 min |
| ↑ / ↓ | vitesse ×2 / ÷2 |
| N | aller à 5 s avant la prochaine activité (pour voir une transition) |
| D | jour suivant |
| 1–9 et 0 | verrouiller une activité |
| L | déverrouiller |
| V | tester la voix |
| C | presets de caméra |
| F | overlay |
| R | revenir à l'heure réelle |

**Points d'accroche pour les tests** :

```ts
window.__horloge = { ready: Promise<void>, setTime(iso: string): void, setSpeed(n: number): void,
  lock(id: ActivityId|null): void, getState(): { director: DirectorState['kind']; activity: ActivityId;
  bunny: { zone: ZoneId; room: RoomId; anchor?: AnchorId; x: number; z: number } },
  renderOnce(): void, stats(): { calls: number; tris: number; geometries: number; textures: number; programs: number; heap?: number } }
```

---

## 6. Performance sur tablette et fonctionnement continu

### Renderer

```ts
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false,
  powerPreference: 'low-power', preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.maxDpr));   // high 1.5 / auto 1.25→1 / low 1
renderer.shadowMap.enabled = false; renderer.toneMapping = NoToneMapping;  // couleurs authorées en sRGB
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 2000); });
```

### Boucle (`Loop.ts`)

- Une seule boucle rAF qui saute des images selon un plafond dynamique :
  - 30 FPS pendant les trajets ;
  - 24 FPS pendant une activité ;
  - **10 FPS en mode veille nocturne** (`dormir`), avec l'interface atténuée à 30 %.
- `dt = min(Δ, 0.1)`. La logique (`resolve` + Director + interface) tourne à 4 Hz. Les aiguilles sont mises à jour une fois par seconde via une transformation CSS sur le SVG ; les secteurs du cadran ne sont redessinés que lorsque la fenêtre ou le planning change.
- **Qualité adaptative** : si le FPS moyen sur 10 s est inférieur à 85 % du plafond, on abaisse le DPR d'un cran (1,5 → 1,25 → 1,0). Antialias reste actif, car le changer impose de recréer le contexte.
- **`visibilitychange`** : à la mise en arrière-plan, `cancelAnimationFrame`. Au retour, nouvelle résolution, snap si l'absence dépasse 60 s, et nouvelle demande du wake lock.

### Budgets (vérifiés par les tests)

| Mesure | Plafond |
|---|---|
| Draw calls | ≤ 60 (maison environ 6 meshes fusionnés, lapin ≤ 34, objets ≤ 10, ombres blob en 1 InstancedMesh, dôme et étoiles 2, effets 2) |
| Triangles | ≤ 80 000 |
| Matériaux | ≤ 20 |
| Programmes de shader | ≤ 8 |
| Textures | ≤ 8 (toutes en DataTexture ≤ 256², générées sans DOM) |
| Lumières | 3 |
| Post-processing | aucun |
| Reflets (Reflector) | aucun : le miroir est un panneau bleu brillant |

### Mémoire et longue durée

- Tout est construit **une seule fois** au démarrage : géométries partagées, cache de matériaux, pools d'effets de taille fixe.
- Aucune création d'objet three par image ni par transition. Les variables temporaires (`Vector3`, `Quaternion`, `PoseBuffer`) sont réutilisées au niveau du module.
- Les écouteurs d'événements sont posés une seule fois.
- Les objets statiques ont `matrixAutoUpdate = false`. Les zones inactives sont en `visible = false`.
- `App.dispose()` sert uniquement au rechargement à chaud (HMR) de Vite.

### Wake Lock (`services/wakeLock.ts`)

- On demande `navigator.wakeLock.request('screen')` au toucher de démarrage.
- On le redemande à chaque `visibilitychange` visible et au premier `pointerdown` après une perte.
- S'il n'est pas disponible, un petit pictogramme le signale.
- **Il faut aussi conseiller au parent un réglage système** :
  - iPad : Réglages > Luminosité > Verrouillage auto > Jamais, plus l'Accès guidé.
  - Android : délai d'écran au maximum ou « Rester activé » en charge, plus l'épinglage d'écran.

### Voix (`services/voice.ts`)

- `prime()` est appelé au toucher de démarrage : énoncé court et `AudioContext.resume()`. C'est nécessaire sur iOS.
- `pickFrenchVoice(voices)` est une fonction pure : priorité à fr-FR, voix locales, puis noms connus de qualité.
- Réglages d'énoncé : rate 0,9, pitch 1,1, `cancel()` avant chaque `speak`.
- Un carillon WebAudio (deux sinusoïdes avec enveloppe, sans fichier) précède la voix, et la remplace si aucune voix française n'est disponible.
- Heures calmes pendant `dormir`.

### Mise à jour et rechargement

- `registration.update()` toutes les 6 h.
- Si une nouvelle version attend, on l'applique **seulement pendant `dormir` entre 02:00 et 04:00** (`updateSW(true)` recharge la page).
- Pas de rechargement quotidien systématique : il pourrait faire perdre la voix ou le wake lock sur iOS jusqu'au prochain toucher.
- Le watchdog recharge aussi la page en cas d'erreur non rattrapée en boucle, ou si le tas JS (mesurable sur Chromium) dépasse 2 fois sa valeur de référence.

### Interface

- `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`, safe-area insets.
- Décalage de l'interface de ±2 px toutes les 10 min, contre le marquage des écrans OLED.

---

## 7. Stratégie de tests

### Tests unitaires (Vitest, Node, TZ Europe/Paris)

- **`resolve.test.ts`** :
  - Bornes : 07:14:59 → `reveil`, 07:15:00 → `petit_dej`.
  - Nuit : mardi 02:00 → `dormir` (début lundi 20:30, fin mardi 07:00) ; lundi 06:59 → `dormir` commencé dimanche.
  - Changement de jour du dimanche au lundi, `overrides` par date.
  - Changement d'heure : nuit du 27 au 28/03/2027 (`progress` juste sur 10,5 h simulées contre 9,5 h réelles) et nuit du 30 au 31/10/2027.
  - Créneau à 02:30 le jour du passage à l'heure d'été.
- **`resolve.property.test.ts`** (fast-check) : pour un planning valide et un instant quelconques, `start ≤ now < end`, `next.start == current.end`, `0 ≤ progress < 1`, et `gaugeFill ∈ [0,1]` croissant.
- **`validate.test.ts`** : tri, doublons, format HH:MM, activité inconnue, modèle vide, durée minimale de 5 min, référence de modèle manquante dans `week`.
- **`storage.test.ts`** : migrations de version, ordre de priorité des sources, aller-retour export/import.
- **`machine.test.ts`** et **`planner.test.ts`** :
  - Démarrage → `snap` sans `announce`.
  - Changement → séquence exacte de `Step`.
  - Changement de zone → `departure` + `iris`.
  - Pas de `puff` si la cible fait `dress`.
  - Re-ciblage en pleine marche ; `timeJump` → snap.
  - `realSecLeft` court → snap.
  - Créneaux consécutifs identiques ; `outfitAt` le dimanche.
- **`registry.test.ts`** (intégrité) : chaque activité référence une ancre, des clips, des objets, une tenue, un picto, une couleur et une phrase qui existent ; une phrase est non vide si `announce`.
- **`nav.test.ts`** : graphe connexe (toutes les ancres sont joignables), arêtes `door` alignées sur une porte de `layout`, cap des ancres dans le cône autorisé par rapport à leur caméra.
- **`clips.test.ts`** : clés triées dans [0, duration], articulations valides, boucles bouclantes (|première − dernière| < ε, oscillateurs à fréquence × durée entière), `exitAt` dans les bornes.
- **`rig.test.ts`** (three dans Node, sans renderer) : toutes les `JointName` et les sockets sont présentes, budget de triangles et de meshes du lapin, échange de tenue sans nouvelle géométrie (`geometry.uuid` stable).
- **`scene-budget.test.ts`** : construire la scène entière, compter meshes, triangles et matériaux par zone visible.
- **`voice.test.ts`** (`pickFrenchVoice` avec des listes simulées), **`dial.test.ts`** (angles à 03:00, 07:15, 12:00), **`params.test.ts`**, **`sky.test.ts`** (lever et coucher du soleil plausibles à Paris le 21/06 et le 21/12).

### Tests de bout en bout (Playwright, sur `vite build` + `vite preview`)

- **Configuration** :
  - Projets : `tablet-landscape` 1180×820, `tablet-portrait` 820×1180, `android` 1280×800, tous en `deviceScaleFactor` 1.
  - Chromium lancé avec `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` (WebGL logiciel en mode headless).
  - Projet WebKit pour un test de fumée, à lancer sous Linux en CI.
- **`smoke.spec.ts`** : aucune erreur console, canvas non vide (variance de pixels), état `performing`.
- **`schedule-visual.spec.ts`** :
  - URL `/?test=1&noOverlay=1&snap=1&freeze=1&clipTime=0.5&seed=1&voice=0&day=…&t=…`, puis `ready`, `renderOnce()`, et :
    1. une assertion **sémantique** : `getState().bunny.room` et `activity` attendus ;
    2. `toHaveScreenshot({ maxDiffPixelRatio: 0.02 })`.
  - Jeu d'instants :
    - lundi : 06:30 (nuit), 07:05, 07:20, 07:50, 10:00 (école), 12:30 (cantine), 16:45, 17:30, 18:30, 19:15, 19:50, 20:05 (dents dans la salle de bain), 20:20, 23:00 ;
    - mercredi : 12:15, 14:30 ;
    - dimanche : 09:45 (église), 12:15 (déjeuner en famille).
  - Les baselines sont stockées par plateforme (suffixes `-linux` et `-win32` automatiques). Les baselines de référence sont générées en CI Linux.
- **`transition.spec.ts`** : `t=07:14:55`, vitesse 1, sans snap. Les états observés doivent être `performing(reveil)` → `transition` → `performing(petit_dej)` en moins de 35 s, avec le lapin à moins de 0,1 de `cui.chaise`.
- **`ui.spec.ts`** : rotation des aiguilles lue dans l'attribut `transform`, bulle avec le picto suivant, largeur de la jauge égale à `gaugeFill`, panneau parent accessible par appui long puis calcul, sauvegarde persistante après rechargement.
- **`offline.spec.ts`** : attendre `navigator.serviceWorker.ready`, puis `context.setOffline(true)`, recharger, et vérifier que le rendu fonctionne.
- **`soak.spec.ts @soak`** (hors CI rapide) : vitesse 2880 pendant 10 min, soit environ 20 jours simulés. On relève `stats()` toutes les 10 s et le tas via CDP `Performance.getMetrics`. Géométries, textures et programmes doivent rester constants ; la pente du tas doit rester sous 10 % ; aucune erreur.
- **`contact-sheet.spec.ts`** (`npm run shots`) : produit une planche PNG de tous les instants, pour relecture humaine et retours du parent.
- **Validation manuelle sur la vraie tablette** : 8 h d'endurance (température au toucher, batterie, wake lock, voix, sortie de veille le matin).

**Ordre d'implémentation conseillé** :
1. `core` et ses tests.
2. Lapin et éditeur de poses `?dev=rig`.
3. Maison, navigation et caméra.
4. Director et `Hopper`.
5. Clips : d'abord `dormir`, `dents`, `petit_dej` et `jouer`, puis les autres.
6. Interface (horloge, bulle, voix).
7. PWA, wake lock et performance, puis test d'endurance.
8. Panneau parent.

---

## 8. Risques techniques

1. **Voix sur iOS** : `speechSynthesis` exige un geste utilisateur. Après un rechargement, la voix reste muette jusqu'au prochain toucher. La qualité et la présence d'une voix fr-FR varient selon l'appareil ; sur Android, il faut parfois installer le pack « Google Text-to-Speech » français. Parades : carillon de secours, bouton « Tester la voix », pas de rechargement automatique hors mise à jour nocturne.
2. **Wake Lock** :
   - Longtemps cassé dans les apps installées sur l'écran d'accueil d'iOS ; corrigé selon WebKit en iOS 18.4. Je ne l'ai pas vérifié dans les notes de version d'Apple : à tester sur l'appareil.
   - Relâché à chaque changement de visibilité, et parfois refusé en mode économie d'énergie.
   - Parade obligatoire : le réglage système « Jamais ».
3. **Stockage effacé sur iOS** : en Safari non installé, ITP supprime le stockage après 7 jours sans interaction, ce qui ferait perdre le planning. Parades : installer l'app sur l'écran d'accueil, `public/planning.json` versionné dans le dépôt, export/import JSON.
4. **Chauffe et batterie en 24 h/24** : plafonds de FPS et veille à 10 FPS la nuit. Charge permanente : activer la limite de charge (80–85 %) si la tablette la propose, sinon risque de gonflement de la batterie au bout de plusieurs mois.
5. **Perte du contexte WebGL** (pression mémoire sur iOS, arrière-plan) : rechargement automatique, sans perte grâce à l'absence d'état temporel. Risque résiduel lié au rechargement (voir 1 et 2).
6. **Fuites mémoire sur plusieurs jours** (y compris côté navigateur, hors de notre contrôle) : construction unique, pools, test d'endurance, seuil de rechargement du watchdog. Le tas n'est pas mesurable sur Safari.
7. **Mises à jour du service worker** : une app « kiosque » ne se recharge jamais d'elle-même, donc on pourrait rester sur une vieille version. Une mise à jour appliquée la nuit peut aussi casser le wake lock jusqu'au matin. Le `base` GitHub Pages, le `scope` et le `start_url` doivent être cohérents ; iOS mémorise le manifeste au moment de l'installation.
8. **Saturation de rAF et throttling** : le mode économie d'énergie d'iOS plafonne à 30 FPS, et la gestion thermique peut réduire encore. Les animations doivent dépendre de `dt`, pas des images.
9. **Qualité « mignonne » en primitives** : c'est le risque produit principal (rendu raide ou peu expressif). Parades : éditeur de poses, planche-contact, itérations avec le parent, priorité aux oreilles, au clignement et à l'écrasement-étirement.
10. **Volume d'authoring** : environ 17 activités et 40 à 50 clips. Risque de dérive du périmètre. Parades : poses réutilisables, oscillateurs, livraison par lots.
11. **Tests visuels instables** : SwiftShader diffère des vrais GPU ; baselines par plateforme et tolérance. Les assertions sémantiques par les points d'accroche sont prioritaires sur les pixels.
12. **Outillage récent** : TypeScript 7 (compilateur natif) et vite-plugin-pwa 2.0 (nouvelle version majeure) peuvent poser des soucis. Fixer les versions exactes ; repli possible sur `typescript@6.0.3`.
13. **Contexte sécurisé obligatoire** pour Wake Lock et le service worker : tester sur tablette via des déploiements de prévisualisation, pas via `--host` en http.
14. **Manipulations par les enfants** (zoom, glisser, quitter l'app, ouvrir le panneau) : désactiver les gestes, barrière parentale, Accès guidé ou épinglage d'écran.
15. **Marquage sur écran OLED** (certaines tablettes Samsung) : décalage de l'interface, scène sombre la nuit.
16. **Lisibilité des couleurs** (enfants daltoniens) : le sens est porté par les pictos et les mots courts, pas seulement par la couleur.
17. **Contenu religieux et propriété intellectuelle** : scène d'église sobre et désactivable. Lapin original, à vérifier avec la liste de contrôle du §2 avant publication.
18. **Hypothèses de planning à confirmer** : heures de réveil le mercredi, le samedi et le dimanche, durée de l'église, brossage de dents le matin (non demandé), cantine muette.

Sources :
- [WebKit Bug 254545 – Wake Lock API does not work in Home Screen Web Apps](https://bugs.webkit.org/show_bug.cgi?id=254545)
- [WebKit Bug 303885](https://bugs.webkit.org/show_bug.cgi?id=303885)
- [Progressier – Screen Wake Lock](https://progressier.com/pwa-capabilities/screen-wake-lock)
- [Chrome Developers – Screen Wake Lock API](https://developer.chrome.com/docs/capabilities/web-apis/wake-lock?hl=en)
- [MDN – Screen Wake Lock API](https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API)
- [three.js – WebGPURenderer manual](https://threejs.org/manual/en/webgpurenderer.html)
- [three.js – WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html)
- [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)