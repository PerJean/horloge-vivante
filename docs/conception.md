# Horloge vivante : plan d'implémentation unifié

## 0. Contexte

Une page web tourne jour et nuit sur une tablette du salon (iPad ou Android, modèle inconnu), branchée sur secteur et installée en PWA plein écran. Elle doit fonctionner hors-ligne et garder l'écran allumé.

- **Le cœur, c'est la scène 3D.** Un petit lapin gris original vit dans une maison de poupée en coupe. À l'heure réelle de la tablette, on le voit dans la bonne pièce faire l'activité que les enfants doivent faire.
- **Autour, une interface 2D légère** : horloge à aiguilles avec secteurs colorés, bulle « ensuite » avec une jauge, badge « maintenant », annonce vocale douce en français.
- **Pour des enfants qui ne lisent pas encore** : des pictogrammes et des mots très courts.
- **Écran parent** pour modifier le planning.

**Principes**
- Aucun état temporel : tout se déduit de `(horloge, planning)`. On peut recharger à n'importe quel moment.
- Tout est construit en code. Aucun modèle 3D téléchargé, aucun appel réseau pendant l'exécution, aucune télémétrie.
- Sur la machine du parent, seuls `npm` et `git` servent. Le parent fait lui-même la création du compte GitHub et la mise en ligne (§14).

**Faits vérifiés le 14/12/2026**
- Versions npm (tableau §2) et tags des GitHub Actions.
- Node 26 « Lithium » est la LTS. **Le Node 25.5 installé sur le poste est en fin de vie** : il fonctionne avec Vite 8 (`>=22.12`), mais il est conseillé d'installer Node 26 LTS. La CI utilise Node 26.

## 1. Arbitrages entre les trois conceptions

| Sujet | Retenu | Pourquoi |
|---|---|---|
| Plan de la maison | Maison de poupée sur 2 niveaux + grenier (conception scène). Le graphe de navigation est réécrit dessus. | Mobilier, coordonnées et plans caméra sont déjà calibrés, et le cadrage reste compact. Le plain-pied du concepteur moteur n'était qu'un brouillon. |
| École et église | Village sur l'île, trajet visible à pied, caméra qui suit. Pas d'« iris » (fondu en cercle). | Le parent veut voir le lapin agir en 3D, et le trajet fait comprendre « il part / il revient ». Les reprises passent par le placement instantané (« snap »). |
| Taille du lapin | 1,15 sans les oreilles, articulations du concepteur moteur (`chest`, avant-bras, cuisses) mises à cette échelle | Le mobilier (assise 0,55, lavabo 0,7) est calibré sur 1,15, et le coude permet le brossage et le coucou. |
| Oreille pliée | La **gauche** | Le bonnet de nuit est déjà posé en fonction d'elle. |
| Look | Fourrure `#A8A4AE`, marinière + short rouge, nœud papillon le dimanche (direction artistique scène), avec la mécanique de « coques » du concepteur moteur | La scène porte la direction artistique, et le moteur offre un changement de tenue sans nouvelle géométrie. |
| Couleurs d'activité | **Un seul jeu**, celui de la scène, rangé dans `registry.ts` et partagé par l'interface et la 3D | Il existait trois jeux incohérents. |
| Nom par défaut | « Lapinou » (modifiable) | Deux concepteurs sur trois ; nom générique. |
| Identifiants | `jouer_dehors` (pas `dehors`), plus `temps_libre` en repli | Plus lisible dans le code. |
| Modèle de planning | Modèles de journée + affectation par jour + **exceptions par plage de dates**, dans l'enveloppe `Config` de l'interface | Moins de doublons, et cela gère les vacances. L'éditeur modifie des modèles. |
| Cantine | Créneau à part 12:00–13:30, sans annonce. Classe, récré et sortie restent des sous-phases internes de l'école. | Le repas est ainsi visible sur le cadran. |
| Jauge | Progression du **créneau entier**, pleine à 100 % à l'heure suivante | C'est la demande (« se remplit jusqu'à l'heure »), et la nuit elle sert de veilleuse « pas encore l'heure ». |
| Fenêtre du cadran | [maintenant − 1 h, maintenant + 11 h], partie passée atténuée | Proposition de la conception interface. |
| Jour et nuit | Horloge « scénique » ancrée sur le planning, plus une teinte hivernale au lever | Nuit garantie au coucher, captures reproductibles. Le ciel réel est repoussé en V2. |
| Lumières | 3 constantes : hémisphère, directionnelle, 1 `PointLight` mobile qui devient la veilleuse la nuit | Pas de recompilation des shaders, coût fixe. |
| Images par seconde | Trajets 30, activité 24, activités calmes (lire, histoire, église) 20, nuit 10, onglet caché 0. Déclaré par activité. | Compromis entre les deux propositions. |
| Budget de rendu | ≤ 90 draw calls et ≤ 100 k triangles par plan ; ≤ 130 et ≤ 140 k avec famille ou copains | 60 draw calls est impossible avec 3 personnages à environ 30 draw calls chacun. |
| Textures | `CanvasTexture` autorisées, créées une seule fois (livre en atlas, tableau, lune), via une fabrique injectable pour Node ; ≤ 16 | Il faut des pages illustrées. |
| `base` Vite | `BASE_PATH` absolu fixé dans le workflow (`/horloge-vivante/`), `/` en local et sur Netlify | Portée et `start_url` du service worker sans ambiguïté. |
| Manifeste | `display: standalone` + `display_override [fullscreen, standalone]`, fond crème `#F6EEE3` | iOS se replie sur standalone, Android passe en vrai plein écran. |
| Mises à jour et rechargements | **Jamais de rechargement automatique** pendant que l'app tourne. Mise à jour au démarrage à froid ou par un bouton parent. Redémarrage doux dans la page à 03:00. | Après un rechargement, la voix exige un toucher (Chrome et Safari). |
| Perte du contexte WebGL | Redémarrage doux du monde 3D ; rechargement seulement en dernier recours | Même raison. |
| Son | Carillon pré-rendu en WAV et joué par un élément `<audio>`, plus `speechSynthesis` | Contourne le bug WebKit 291892 (son muet en PWA sur iPad). |
| Accès parent | Appui long de 3 s dans le coin haut droit (invisible) | L'horloge, elle, doit rester touchable par l'enfant et lui dire l'heure. |
| Icônes | `icon-source.svg` + `@vite-pwa/assets-generator`, lancé une fois en local, PNG commités | Pas de rendu 3D ni de binaire natif en CI. |
| Caméra | Plans `{centre, w, h, yaw, pitch}` dont la distance est calculée automatiquement, + `setViewOffset` sur la zone laissée libre par l'interface | Cadrage garanti en portrait comme en paysage. |
| Locomotion | Bonds de 1,0 u/s dans la maison et 1,2 u/s dehors, durée d'un bond 0,42 s | Compromis entre les deux propositions. |
| Rythme logique | 1 Hz, calé sur la seconde. Aiguilles mises à jour toutes les 10 s. | 4 Hz n'apporte rien. |
| Source des annonces | Événement `activity:change` émis par le ticker. La voix et le Director s'y abonnent séparément. | Découplage : la voix marche même avant la 3D. |
| Heures non précisées | Réveil 07:30 le mercredi et le samedi, 08:00 le dimanche ; s'habiller le dimanche à 08:45 ; retour de l'église à 11:15 | Hypothèses, modifiables par le parent. |

## 2. Pile technique (versions exactes, `npm view` du 14/12/2026)

| Rôle | Paquet et version |
|---|---|
| Moteur 3D | `three` 0.187.0, `@types/three` 0.187.0. `WebGLRenderer` (WebGL2) ; WebGPU écarté car moins éprouvé sur tablettes moyennes. |
| Build | `vite` 8.4.3, `vite-plugin-pwa` 2.0.0, `workbox-window` 7.4.1 |
| Types | `typescript` 7.0.2, uniquement pour `tsc --noEmit` ; repli sur 6.0.3 en cas de souci d'outillage |
| Tests | `vitest` 5.1.2, `fast-check` 4.11.0, `@playwright/test` 1.66.0 |
| Police | `@fontsource/fredoka` 5.3.1 (latin 500 et 600 seulement, embarquée dans le build) |
| Outils de dev | `@vite-pwa/assets-generator` 2.0.0, `lil-gui` 0.21.0 (éditeur de poses, chargé à la demande) |

- Pas de framework d'interface : TypeScript « vanilla », HUD en DOM et SVG.
- `build.target: 'safari16'`. Cible : iPadOS ≥ 16.4 et Chrome Android récent.
- **Scripts npm** :

| Script | Commande |
|---|---|
| `dev` | `vite --host` |
| `build` | `tsc --noEmit && vite build` |
| `preview` | — |
| `test` | `vitest run` |
| `e2e` | `playwright test` |
| `shots` | planche-contact |
| `soak` | `playwright test --grep @soak` |
| `icons` | `pwa-assets-generator` |

- `"engines": {"node": ">=20.19"}`.
- `tsconfig` : `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `moduleResolution: bundler`.
- `vitest.config.ts` commence par `process.env.TZ = 'Europe/Paris'`, avec une assertion de garde : `new Date(2027,2,28,2,30).getHours() === 3`.
- Playwright : `timezoneId: 'Europe/Paris'`.

## 3. Arborescence

```
horloge-vivante/
├─ index.html            canvas#scene, div#hud, métas iOS (apple-touch-icon, status-bar black-translucent), viewport-fit=cover, CSP
├─ package.json  tsconfig.json  vite.config.ts  vitest.config.ts  playwright.config.ts  pwa-assets.config.ts
├─ .github/workflows/deploy.yml (test+build+Pages)  e2e.yml (manuel : baselines Linux, soak)
├─ public/  icon-source.svg  favicon.svg  pwa-192x192.png  pwa-512x512.png  maskable-icon-512x512.png
│           apple-touch-icon-180x180.png  planning.json (optionnel, « config as code »)
├─ src/
│  ├─ main.ts   app/{App, Loop, EffectRunner, SoftRestart}.ts
│  ├─ core/     (100 % pur, sans DOM ni three → testé sous Node)
│  │  time/{TimeSource (seul endroit qui lit Date), civil}.ts
│  │  schedule/{types, defaults, resolve, schoolDay, validate, storage, migrate}.ts
│  │  activities/{types, registry}.ts   director/{machine, planner}.ts   nav/{layout, pathfind}.ts
│  │  sky.ts  dial.ts  sayTime.ts  rng.ts (mulberry32)  events.ts  log.ts (200 entrées)
│  ├─ scene/    World.ts (API)  createRenderer  textures  materials  MeshBuilder  CameraRig
│  │  house/{House, rooms/entree|cuisine|salon|sdb|chambre|grenier}.ts   village/{island, paths, school, church}.ts
│  │  env/{SkyDome, DayNight, WindowBackdrops, Seasons}.ts   props/{PropLibrary, propAnimators}.ts
│  │  fx/{ParticlePool, Puff, Zzz, Foam, Steam, Sparkle}.ts   ambient/{robin, fish, snail, cuckoo}.ts
│  ├─ characters/{rig (createCritter), parts, outfits, palette}.ts
│  ├─ anim/{types, easing, poses, compile, PoseBuffer, Animator, Hopper}.ts  layers/*  clips/*.ts (une famille par fichier)
│  ├─ ui/{Hud, ClockFace, NextBubble, NowBadge, icons, StartOverlay, NightDim, Toast}.ts  parent/{Gate, Panel, tabs/*}.ts  styles.css
│  ├─ audio/{chime, voice, announcer, phrases.fr}.ts
│  ├─ system/{wakelock, pwa, watchdog}.ts
│  └─ debug/{params, keys, DebugOverlay, RigEditor, testHooks}.ts
└─ tests/unit/*  tests/e2e/*
```

**Contrat entre l'interface et la 3D**

```ts
createWorld(canvas, {quality}) → { update(state, now, dt), setLayout(freeRect, focus), setQuality(q),
                                   pause(), resume(), dispose(), stats() }
```

Le HUD fournit `getLayout()` et émet `ui:layout` à chaque redimensionnement ou rotation.

## 4. Direction artistique et maison

**Palette**

| Usage | Couleurs |
|---|---|
| Fourrure | `#A8A4AE` ; clair `#EEEAE6` ; queue `#FAF8F5` |
| Détails du lapin | intérieur des oreilles `#F4B6C2` ; nez `#E98AA0` ; yeux `#2B2633` ; contour `#4A4352` |
| Murs par pièce | entrée sauge `#CFE3C3` ; cuisine beurre `#FBE3A0` ; salon pêche `#F7C9B0` ; salle de bain aqua `#BFE6E6` ; chambre lavande `#D8CCEC` à étoiles ; façade crème `#F6E7CF` ; tuiles `#D9786A` |

**Matériaux**
- `MeshToonMaterial` coloré par sommets. Dégradé `DataTexture [120, 200, 255]` en `NearestFilter`.
- Un matériau cloné par pièce, ce qui permet de simuler les lampes par `emissive`.
- Tout le mobilier statique d'une pièce est fusionné en **1 maillage**.
- `MeshBasicMaterial` pour reflets, abat-jour, flammes et Zzz.
- Contour par coque inversée (0,012) **sur le héros seulement** ; désactivé en qualité « Économie ».
- Ombres de contact : disques radiaux.
- Ni `MeshStandardMaterial`, ni ombres temps réel, ni post-processing. `NoToneMapping`, sortie en sRGB.

**Plan de la maison** (repère : 1 u ≈ hauteur du lapin ; façade ouverte côté z = +2 ; mur du fond intérieur à z = −1,95)

```
 y 8,6                      /\   toit 2 pans, cheminée (3,6 ; 6,8→8,6 ; −0,8)
 y 5,6   [ GRENIER décoratif : oculus r0,4 @(0;7), malle, cheval à bascule ]
 y 2,8  ┌ SALLE DE BAIN x −5,95→−2,25 ┬ CHAMBRE x −2,15→5,95 ───────────────────────┐
 y 0    ├ ENTRÉE −5,95→−3,65 ┬ CUISINE −3,55→1,55 ┬ SALON 1,65→5,95 ┤ porte-fenêtre → JARDIN x 6,3→14,2
```

- **Liaisons entre pièces** :
  - portes de cloison : entrée ↔ cuisine (x −3,6) ; cuisine ↔ salon (arche, x 1,6) ; salle de bain ↔ chambre (x −2,2) ;
  - **portes de « coulisse »** dans le mur du fond pour changer d'étage : cuisine (0,7 ; 0 ; −2) et chambre (1,0 ; 2,8 ; −2). Le lapin entre, la porte se ferme, il ressort à l'autre étage en 1,5 s.
- **Fenêtres** : vraies ouvertures. Derrière, à z = −3, des **bandeaux de décor** (dégradé de ciel, colline, étoiles) reçoivent les mêmes uniformes que le dôme du ciel. Sans eux, la caméra plongeante verrait l'herbe au lieu du ciel.
- **Mobilier clé**, par pièce (coordonnées monde) :

| Pièce | Éléments |
|---|---|
| Entrée | porte (x −6, z −0,3) ; patère à cartable (−4,8 ; 1,45 ; −1,9) ; banc à chaussures ; horloge à coucou (−3,95 ; 2,05 ; −1,93) |
| Cuisine | frigo ; évier (−2,2) sous la fenêtre ; cuisinière avec casserole qui fume ; **table ronde** (−0,2 ; −0,35) r 0,75 à y 0,72 ; **chaise du lapin (−0,2 ; 0 ; −1,35) face caméra**, la table entre elle et la caméra ; chaises des parents à (−1,2 ; −0,45) et (0,8 ; −0,45) ; **horloge murale à l'heure réelle** (0,7 ; 2,15 ; −1,96) |
| Salon | bibliothèque instanciée ; bocal à poisson (4,0 ; 0,95 ; −1,78) ; fauteuil de lecture (4,7 ; −1,15) ; lampadaire ; tapis rond (3,2 ; 0,35) ; coffre à jouets (2,15 ; 1,0) ; sapin saisonnier (5,4 ; 1,2) |
| Salle de bain | **lavabo sur le mur gauche** (−5,65 ; 2,8 ; −0,9), miroir ovale, marchepied, tablette avec **sablier de 2 min** ; baignoire x −4,3→−2,8 avec canard |
| Chambre | armoire à 2 portes x −1,75→−0,65 ; miroir sur pied (0,05 ; −1,55) ; panier à linge (1,85 ; −1,6) ; chevet avec **veilleuse champignon** (3,25 ; 3,55 ; −1,65) ; **lit perpendiculaire au mur** x 3,7→4,9, z −1,95→−0,05 ; fenêtre au-dessus du lit (4,3 ; 4,65) ; fauteuil bas du parent (5,4 ; −1,0) ; mobile d'étoiles |
| Jardin | portique avec balançoire (pivot 9,0 ; 2,0 ; −1,6) ; bac à sable (8,2 ; 1,4) ; potager (12,3 ; 0,8) ; pommier (10,8 ; −2,4) ; portillon (14,2 ; 0,5) |

- **Ancres** (position de `root`, cap `rotY`, posture de base). Règle testée : le lapin est face caméra à ±60°, ou de profil vers un miroir ou un tableau.

| Ancre | Position et posture | Ancre | Position et posture |
|---|---|---|---|
| `ch.dodo` | tête (4,3 ; 3,68 ; −1,55), rotX −1,0, `lieBack` | `cui.chaise` | (−0,2 ; 0 ; −1,35), 0, `sit` 0,55 |
| `ch.lit_assis` | (4,3 ; 3,36 ; −1,4), `sitBed` | `cui.evier` | (−1,8 ; 0 ; −1,0), −2,4, ¾ dos ≤ 5 s, tête vers la caméra |
| `ch.bord_lit` | (3,4 ; 2,8 ; −0,5), 0 | `sal.tapis` | (3,2 ; 0 ; 0,15), 0, `sitFloor` |
| `ch.armoire` | (−1,2 ; 2,8 ; −1,0) | `sal.fauteuil` | (4,7 ; 0,42 ; −1,1), −0,45, `sit` |
| `ch.miroir` | (−0,1 ; 2,8 ; −0,9), 2,3 | `ent.patere` / `ent.porte` | (−4,8 ; 0 ; −1,35) / (−5,5 ; 0 ; −0,3) |
| `ch.cachette` | (−0,75 ; 2,8 ; −1,4) | `jar.balancoire` | assise y 0,45 sous le pivot |
| `sdb.lavabo` | (−5,2 ; 3,05 ; −0,9), **−0,7**, `stool` | `jar.potager` | (12,3 ; 0 ; −0,1), 0, derrière les rangs |
| `sdb.bain` | dans la baignoire (−3,55 ; −1,55) | `jar.bac_sable` | (8,2 ; 0 ; 1,4), 0 |

- **Graphe de navigation** (`core/nav/layout.ts`, Dijkstra sur au plus 40 nœuds, lissé) :
  - un nœud central par pièce ; des nœuds de porte ;
  - un nœud de contournement de table (0,9 ; 0 ; 0,6) ;
  - types d'arêtes `walk` / `door` / `coulisse` / `chemin` ;
  - un test vérifie que le graphe est connexe et que chaque ancre est joignable.
- **Plans de caméra** :
  - FOV 35° ; distance auto-ajustée : `d = 1,08·max((h/2)/tan17,5°, (w/2)/(tan17,5°·aspectLibre))` ;
  - transitions en Bézier qui recule vers l'avant (jamais à travers un mur), durée 2 à 4,5 s, `easeInOutCubic` ;
  - « respiration » de quelques centimètres, réduite de moitié la nuit ;
  - suivi pendant les trajets (lissage exponentiel) ; brouillard adaptatif.

```
MAISON (0;4,2;0) 14×9,6 y0 p8    ENTREE (−4,8;1,25;−0,4) 3,0×2,7 +12/8   CUISINE_TABLE (−0,2;1,1;−0,6) 3,0×2,2 0/16
SALON_TAPIS (3,2;0,7;0,2) 2,6×1,8 0/22   SALON_FAUTEUIL (4,6;0,95;−0,95) 2,4×1,7 −10/12   SDB_LAVABO (−5,25;3,85;−0,9) 1,9×1,45 +30/8
SDB (−4,1;4,05;−0,5) 3,9×2,7 +14/10   CHAMBRE_ARMOIRE (−0,7;3,95;−0,9) 3,6×2,6 +6/10   CHAMBRE_LIT (4,2;3,95;−1,0) 3,2×2,3 0/18
NUIT (4,25;4,1;−1,2) 2,7×2,1 0/20   JARDIN (10,3;1,3;0) 8,5×4,6 −12/10   JARDIN_BALANCOIRE (9;1,2;−1,4) 3,0×2,4 −8/6   WIDE_ILE (1,5;3;−4) 66×24 0/18
```

## 5. Le lapin (`characters/rig.ts`, sans squelette déformant)

Hiérarchie de `Group` (l'origine de chaque groupe est le pivot). La géométrie de chaque articulation est fusionnée et colorée par sommets (attribut `uv` retiré avant `mergeGeometries`).

```
root (au sol ; regarde +z)
└ hips (0;0,30;0)       canaux p/r/s : bond, assis, couché, écrasement
  ├ body    Sphere(0,30) éch.(1;1,08;0,92) + ventre clair + queue pompon Icosa(0,10;1) @(0;−0,10;−0,27)
  ├ legL/R  (±0,12;−0,12;0,02) cuisse Sphere(0,11) → footL/R : Sphere(0,10) éch.(0,85;0,5;1,45) + coussinets roses
  ├ backSocket (0;0,08;−0,27)  cartable
  └ chest (0;0,18;0)    flexion ≤ 25°
     ├ armL/R  épaule (±0,25;0,02;0,02), repos rz ±0,30, Capsule(0,068;0,10) → forearm (0;−0,15;0) + patte ; handSocket
     └ neck (0;0,12;0) → head (0;0,24;0)   centre de la tête ≈ y 0,84
        Sphere(0,34;24×18) éch.(1,1;0,93;1) + museau + nez + joues + MÈCHE blanche (3 sphères)   [1 mesh]
        eyeL/R (±0,135;0;0,30) rotY ±0,35 : œil ovale + 2 reflets (Basic) ; arcs ∪ (dodo) / ∩ (heureux) masqués
        bouche : ω (2 demi-tores) | ouverte | o | mâche | sourire avec 2 incisives — visibilité commutée
        earL1/R1 (±0,14;0,27;−0,05) Capsule(0,075;0,22) éch.z 0,55 + intérieur rose → earL2/R2 (0;0,30;0)
        repos earL2 rx +1,0 = OREILLE GAUCHE PLIÉE (signature) ; hatSocket (−0,02;0,29;0,10)
```

- **Coût** : environ 20 draw calls visibles, plus 8 pour le contour, plus 3 à 5 pour les tenues. Test : < 8 000 triangles et < 36 meshes.
- **Signatures originales** : mèche blanche, oreille gauche pliée, gros yeux bas et écartés, bouche en ω, coussinets roses visibles en position assise, marinière.
- **Liste d'interdits**, vérifiée avant publication :
  - bouche en X (Miffy) ;
  - bouts d'oreilles noirs et yeux violets (Judy Hopps) ;
  - veste bleue (Pierre Lapin) ;
  - boule blanche (Molang) ;
  - lapin noir (Bing) ;
  - aspect floqué (Sylvanian Families).
- **Tenues** : coques partagées (`topHips`, `topChest`, manches, `bottomHips`). Changer de tenue = échanger le matériau et basculer `visible`. Aucune nouvelle géométrie ; un test vérifie que `geometry.uuid` reste stable.

| Tenue | Composition |
|---|---|
| `pyjama` | bleu ciel à étoiles jaunes + bonnet de nuit à pompon (posé du côté de l'oreille pliée) + chaussons roses |
| `jour` | marinière blanche et bleue `#4A6FB5` + short `#E86A5A` |
| `dimanche` | `jour` + nœud papillon `#C94F6D` |

- **Accessoires** : cartable `#E8574B` ; tenue d'hiver (écharpe moutarde et bonnet) automatique dehors de novembre à mars ; chapeau de paille de juin à août ; doudou carotte.
- **Objets tenus en main** : à l'échelle ×1,5 à ×1,8 pour rester lisibles à 2–3 m.
- **Autres personnages**, tous issus de `createCritter(params)` (même squelette, paramètres d'oreilles, de queue, de couleurs et d'échelle ; sans contour) :
  - Maman, lapine `#C9C4CC`, ×1,3, tablier rouge à pois ;
  - Papa, lapin `#8A8594`, ×1,35, pull vert, lunettes rondes ;
  - copine souris `#F0DCC0` ;
  - copain renardeau `#E8894A` ;
  - maîtresse, lapine rousse, facultative.

## 6. Animation (`anim/`)

- **Types** :
  - `Pose` : par articulation `{r, p, s}`, plus `face {eyes, mouth}` et `dress ∈ [0,1]` ;
  - `ClipDef {duration, mode, base, keys[], osc[], events[], exitAt[], layers}` ;
  - compilé en `Float32Array` ; `sampleClip`, `blendPose` et `applyPose` sans aucune allocation ;
  - fondu enchaîné de 0,35 s ;
  - `face` change à l'instant de la clé, sans interpolation.
- **Couches additives** :

| Couche | Effet |
|---|---|
| Respiration | 3,2 s éveillé, 4,2 s endormi |
| Clignement | toutes les 2,5 à 6 s, 120 ms, double clignement dans 15 % des cas |
| Ressort des oreilles | k = 90, c = 9, piloté par la tête et les hanches ; la pointe a 1,5 fois l'amplitude (effet de fouet) |
| Frémissements | nez et oreille, de temps en temps |
| Regard | `lookAt` : 30 % cou, 70 % tête, borne ±35° |
| Balancement | `idleNoise`, ±1° |
| Queue | frétille sur un événement de joie |

- **Variantes** :
  - `loops: {clip, w}[]`, tirées avec la graine `hash(activité, date, n° de boucle)` : déterministe, donc un rechargement montre la même chose ;
  - une « pause » (regard caméra, étirement) toutes les 20 à 40 s ;
  - certains clips lisent `p` (progression du créneau).
- **`Hopper`** :
  - écrasement au départ et à l'atterrissage, hauteur de bond 0,10 à 0,13 ;
  - cap limité à 6 rad/s ; au-delà de 60°, saut tournant sur place ;
  - anticipation de 0,2 s au départ, stabilisation de 0,25 s à l'arrivée.
- **Geste d'annonce** : à chaque changement d'activité, le lapin regarde la caméra et fait coucou pendant 1,2 s, synchronisé avec le carillon (même si la voix est coupée).
- **Éditeur `?dev=rig`** : curseurs lil-gui par articulation, bouton « copier en TS », réglage de la position dans le clip.

## 7. Activités : registre unique (`core/activities/registry.ts`)

Chaque entrée déclare : zone, pièce, ancre, plan, `enter`/`loops`/`exit`, `props`, tenue, `fps`, picto, couleur, phrases, `announce`.

**Objets et tenues entre deux activités** :
- `propPlacement(activité, phase)` donne l'état cible de chaque objet. Le cartable est sur la patère quand le lapin est à la maison et sur son dos à l'école ; le doudou est sur le lit le jour.
- `outfitAt(now)` remonte les créneaux jusqu'au dernier qui fixe une tenue. Si l'activité cible ne fait pas `dress` elle-même, la tenue change avec un « pouf ».

| id | Lieu · ancre · plan | Tenue | Mise en scène (boucle) | Picto | Couleur |
|---|---|---|---|---|---|
| reveil | chambre · `ch.lit_assis`→`ch.bord_lit` · CHAMBRE_LIT | pyjama + bonnet | Ouverture en 14 s : le réveil vibre, les rideaux s'ouvrent, rayon de soleil avec poussière, yeux, il s'assoit, s'étire, bâille, saute du lit, fait coucou. Boucle 22 s : fait son lit, se frotte les yeux, regarde par la fenêtre (rouge-gorge). | soleil levant | `#FFC94A` |
| petit_dej | cuisine · `cui.chaise` · CUISINE_TABLE | pyjama sans bonnet | Boucle 24 s : 2 cuillerées dans le bol de chocolat fumant, tartine en 4 morsures, boit au bol, moustache de chocolat → pouffe → s'essuie, pieds qui se balancent. | bol + vapeur | `#F2A65A` |
| habiller | chambre · `ch.armoire`→`ch.miroir` · CHAMBRE_ARMOIRE | `slot.tenue ?? jour` | Boucle 60 s : ouvre l'armoire, montre la marinière, « pouf », l'enfile (les oreilles se pincent), short à cloche-pied, chaussettes, pirouette « ta-da » au miroir. Remise à zéro cachée (`ch.cachette`) s'il reste plus de 60 s. | tee-shirt | `#5B8DD6` |
| ecole | école (§8) | jour + cartable | Sous-phases : arrivée, classe (4 variantes, 5 min chacune), récré, sortie. | cartable | `#E8574B` |
| cantine | école · ECOLE_CANTINE | jour | Plateau (purée, carottes, petits pois) : fourchette, mâche, boit ; yaourt les 15 dernières minutes ; copains face caméra. Récré dans la cour pendant les 40 dernières minutes. | plateau | `#F28C38` |
| gouter | `cui.evier` (lavage des mains, 4 s) → `cui.chaise` | keep | Pain au chocolat en 3 morsures, moustache de lait essuyée, compote dont il montre le pot vide ; 2 dernières minutes : verre à l'évier. | pomme + biscuit | `#C98B5B` |
| jouer | salon · `sal.tapis` · SALON_TAPIS | keep | Un jeu toutes les 10 min (avec graine) : tour de cubes qui s'écroule puis rire en roulant sur le dos / petit train / xylophone. 3 dernières minutes : « on range » dans le coffre. | ballon + cube | `#5FB3A9` |
| jouer_dehors | jardin · balançoire, potager ou bac · JARDIN* | keep + saison | Un jeu toutes les 10 min : balançoire (« youpi »), arroser puis **arracher une carotte**, bulles de savon, bac à sable ; en hiver, bonhomme de neige. Retour : 3 dernières minutes. | arbre + soleil | `#7DBA62` |
| lire | salon · `sal.fauteuil`, lampadaire allumé le soir | keep | Boucle 16 s : suit les lignes, réagit, tourne la page à 12 s (atlas de 4 doubles pages illustrées), livre incliné vers l'enfant. Change de livre toutes les 6 pages. 20 fps. | livre ouvert | `#B07FD6` |
| dejeuner | cuisine · `cui.chaise` | keep (+ nœud papillon le dimanche) | Boucle 26 s : mange 3 fois, boit, se tourne vers le parent ; un petit pois roule un tour sur 3 ; l'assiette se vide avec `p`. Maman les mercredis et samedis. Le dimanche : Papa et Maman, nappe vichy, tarte aux fraises pendant les 10 dernières minutes. | assiette + soleil | `#F2B84B` |
| diner | évier (mains) → `cui.chaise`, suspension allumée | keep | Souffle sur la soupe orange, pain, yaourt sur les 25 % finaux ; 2 dernières minutes : bol à l'évier. Toute la famille. | assiette + lune | `#E8794B` |
| pyjama | chambre · armoire→miroir | jour → pyjama | L'inverse d'habiller (60 s) : marinière et short « au panier à linge » en arc, pyjama, bonnet, chaussons, bâille, prend le doudou. | haut à étoiles | `#8FB0E0` |
| dents | salle de bain · `sdb.lavabo` (¾ face) · SDB_LAVABO | keep | Préparation 10 s : presse le tube, montre ses incisives, retourne le sablier. **Brossage 120 s en temps réel** avec le sablier, en 4 zones ; la mousse grossit. Rince, recrache, s'essuie, sourire avec étincelle. Recommence si le créneau dure. | brosse + dent | `#4FC3D9` |
| histoire | chambre · `ch.lit_assis` + parent sur le fauteuil bas | pyjama | Le parent (Maman ou Papa selon la parité du jour) lit et montre les images ; la somnolence suit `p`. 90 dernières secondes : il borde, bisou (cœur), plafonnier → veilleuse, le parent sort. 20 fps. | livre + lune | `#9C7FD6` |
| dormir | chambre · `ch.dodo` · NUIT | pyjama | Respiration, Zzz ; toutes les 4 à 8 min : il se tourne, bulle de rêve, étoile filante ; lune avec visage endormi. Aube rose à réveil − 45 min, rouge-gorge à réveil − 10 min. 10 fps. | lune + z | `#2E3A78` |
| eglise | église (§8) | dimanche | Cloche, puis écouter / chanter / écouter / prier ; allume un lumignon à fin − 6 min ; sortie. 20 fps. | chapelle | `#D9A84E` |
| temps_libre | salon · `sal.tapis` | keep | Repli quand une activité est inconnue : flâne, regarde par la fenêtre, arrose la plante. | lapin assis | `#C9C2B8` |
| bain (option) | salle de bain · `sdb.bain` · SDB | → pyjama à la fin | Mousse, canard qui flotte, bulles ; sort enveloppé dans la serviette rose. | baignoire | `#F4A7B9` |
| sieste (option) | chambre · `ch.dodo`, rideaux tirés, jour | keep | Comme dormir, mais sans nuit dans la maison. 10 fps. | nuage + z | `#6F7FC0` |

**Phrases** (`audio/phrases.fr.ts` ; `{nom}` = Lapinou par défaut ; rappel à −5 min sous la forme « Dans cinq minutes, … »)

| id | Annonce | Rappel −5 min |
|---|---|---|
| reveil | Bonjour ! C'est l'heure de se réveiller. | — |
| petit_dej | C'est l'heure du petit-déjeuner. Bon appétit ! | on prend le petit-déjeuner |
| habiller | C'est l'heure de s'habiller, comme {nom} ! | on s'habille |
| ecole | C'est l'heure de partir à l'école. Le cartable… et un gros bisou ! | on part à l'école |
| cantine | (muette) C'est l'heure de la cantine. | — |
| gouter | C'est l'heure du goûter ! On se lave les mains d'abord. | c'est le goûter |
| jouer | C'est l'heure de jouer ! | on joue |
| jouer_dehors | On va jouer dehors ! | on va dehors |
| lire | C'est l'heure de lire. {nom} a choisi un livre. Et toi ? | c'est l'heure de lire |
| dejeuner | À table ! C'est l'heure du déjeuner. | on passe à table |
| diner | À table ! C'est l'heure du dîner. | on passe à table |
| pyjama | C'est l'heure de mettre son pyjama. | on met son pyjama |
| dents | C'est l'heure de se brosser les dents. En haut, en bas, partout ! | on se brosse les dents |
| histoire | C'est l'heure de l'histoire. On se glisse sous la couette. | c'est l'histoire |
| dormir | Bonne nuit ! {nom} fait dodo. Fais de beaux rêves. (volume ×0,6) | au lit ! |
| eglise | C'est l'heure d'aller à l'église. On met ses belles chaussures. | on part à l'église |
| bain | C'est l'heure du bain ! | c'est le bain |
| sieste | C'est l'heure de la sieste. Chut… | c'est la sieste |

Si l'activité en cours est `jouer` ou `jouer_dehors`, le rappel commence par « On commence à ranger les jouets. »

## 8. École et église (village sur la même île)

**École** à (−25 ; 0 ; −6), rotY +0,35, **à gauche** de la maison. **Église** à (24 ; 0 ; −8), rotY −0,35, **à droite**. Ces repères fixes aident l'enfant à s'orienter.

**Chemins** : dalles instanciées le long de splines Catmull-Rom.
- `P_ECOLE` : porte d'entrée (−6,4 ; −0,3) → (−19,5 ; −1,1), environ 14 u.
- `P_EGLISE` : porte-fenêtre → portillon (14,2 ; 0,5) → parvis (28,2 ; −6,6), environ 23 u.
- Aucun arbre dans le couloir de la caméra.

**Aller à l'école** (environ 22 s, seulement lors d'une transition en direct) :
1. À la patère : cartable, chaussures, tenue d'hiver si besoin ; « au revoir » à la caméra.
2. La porte s'ouvre ; caméra en suivi ; papillons, feuilles ou neige selon la saison.
3. Coucou des copains au portail.

Le retour suit le chemin inverse : il raccroche le cartable et enlève ses chaussures.

**École** (façade ouverte, toit d'ardoise bleutée) :
- **Classe** : tableau sur le **mur gauche** (canvas 512×256), élèves de ¾ vers la caméra (rotY −1,07). Variantes : écrire « A B C », lever la main (étoile dorée), peinture, compter avec des pommes.
- **Cantine** : élèves derrière la table, face caméra.
- **Cour** : marelle, toboggan, ballon.
- **Horloges à l'heure réelle.**
- **Sous-phases** (`core/schedule/schoolDay.ts`, pur, bornées au créneau) :
  - arrivée : 15 premières minutes, seulement si l'on vient d'une autre zone ;
  - récrés aux heures fixes 10:00–10:20 et 15:00–15:15, si elles tombent dans le créneau ;
  - sortie : 15 dernières minutes, si l'activité suivante est hors de l'école ;
  - sinon classe.
- Si le parent change les horaires, le calcul s'adapte tout seul.

**Église** (pierre claire, clocher avec cloche) :
- Autel à gauche, rosace, taches de vitrail à pulsation lente (8 s), bancs face à −x, porte-cierges.
- Famille sur le banc x −0,3 : Papa, le lapin sur un coussin, Maman.
- Ton sobre : pas de clergé ni de rite ; seulement écouter, chanter, prier, allumer un lumignon.
- Activité retirable dans l'écran parent.

**Coût et visibilité** : environ 5 k triangles par bâtiment. Tout ce qui est hors champ est en `visible = false` (la maison quand on est à l'école, et inversement). Copains et maîtresse n'existent que dans ces scènes.

## 9. Cycle jour et nuit (horloge scénique, `core/sky.ts` + `env/DayNight.ts`)

**Repères** :
- W = premier `reveil` du jour (ou première activité).
- D = `diner` (sinon B − 90 min).
- B = `dormir` (sinon 20:30).
- Interpolation `smoothstep` en couleurs linéaires.

```
Phase      Quand            Ciel haut / horizon   Directionnelle   Hémisphère  Lampes   Étoiles
Nuit       B+15 → W−45      #0E1433 / #283062     #9DB4FF 0,6      0,35        veilleuse 1
Aube       W−45 → W−10      #2E3470 / #F0A7A6     #FFB8A0 1,0      0,6         0,4      0,4
Lever      W−10 → W+30      #8EC5F0 / #FFD6AE     #FFE2BE 1,8      1,1         0,2 (nov.–fév. 0,5)  0
Jour       W+30 → 15:30     #6FB7F2 / #D2ECFB     #FFF6E6 2,4      1,5         0        0
Doré       15:30 → D−45     #78B6EC / #FFE3B3     #FFE1A8 2,1      1,35        0        0
Couchant   D−45 → D+15      #5B5FA8 / #FF9E7A     #FF9A6B 1,4      0,9         0→1      0→0,3
Soirée     D+15 → B+15      #1E2556 / #5B4886     #A8B4FF 0,7      0,5         1        0,3→1
```

- **Directionnelle** : toujours orientée depuis (5, 8, 6), sans ombres.
- **Dôme du ciel** : `Sphere(180)` en `BackSide`, centré sur la caméra à chaque image ; 200 étoiles ; soleil et lune en billboard ; 6 nuages qui dérivent.
- **Lampes** : émission `#FFE3A3` × facteur lampes ; `emissive` du matériau de la pièce active ; `PointLight` mobile `#FFC27A` qui suit la pièce active. La nuit, elle se place sur la veilleuse (`#FFB870`, environ 2,5) et toutes les autres pièces passent à `emissive` 0.
- **Fourrure la nuit** : `emissive` `#1C1A26`, pour que la silhouette reste lisible.
- **Saisons** (`Seasons.ts`, selon le mois) : fleurs et papillons ; pommes et lucioles ; feuilles qui tombent et citrouille en octobre ; neige, flocons et fumée de cheminée ; **Noël du 1/12 au 6/1** (sapin, guirlande à 0,5 Hz au plus).

## 10. Moteur de planning

**Modèle de données**

```ts
type DayKey='lun'|'mar'|'mer'|'jeu'|'ven'|'sam'|'dim';
interface Slot { t: HHMM /*^([01]\d|2[0-3]):[0-5]\d$*/; a: ActivityId; annonce?: boolean; rappel?: boolean; tenue?: OutfitId; variante?: string }
interface Template { label: string; slots: Slot[] }      // fin d'un créneau = début du suivant ; le dernier → 1er du lendemain
interface Planning { week: Record<DayKey,string>; templates: Record<string,Template>;
                     exceptions: { from: string /*YYYY-MM-DD*/; to: string; template: string; label?: string }[] }
interface Config { schema: 1; bunnyName: string; planning: Planning;
  voice: { enabled; volume; voiceURI: string|null; rate; reminder5min; announceWake };
  display: { nightDim; showDigital; showMinuteNumbers; quality: 'auto'|'eco'|'belle' }; update: { nightly: false }; updatedAt: string }
```

**Planning par défaut complet** (`core/schedule/defaults.ts`). Le soir est identique tous les jours : 19:00 dîner, 19:45 pyjama, 20:00 dents, 20:15 histoire, 20:30 dormir.

```json
{"week":{"lun":"ecole","mar":"ecole","mer":"maison","jeu":"ecole","ven":"ecole","sam":"maison","dim":"dimanche"},
 "exceptions":[],
 "templates":{
  "ecole":{"label":"Jour d'école","slots":[{"t":"07:00","a":"reveil"},{"t":"07:15","a":"petit_dej"},
   {"t":"07:40","a":"habiller","tenue":"jour"},{"t":"08:10","a":"ecole"},{"t":"12:00","a":"cantine","annonce":false},
   {"t":"13:30","a":"ecole","annonce":false},{"t":"16:30","a":"gouter"},{"t":"17:00","a":"jouer"},{"t":"18:00","a":"lire"},
   {"t":"19:00","a":"diner"},{"t":"19:45","a":"pyjama"},{"t":"20:00","a":"dents"},{"t":"20:15","a":"histoire"},{"t":"20:30","a":"dormir"}]},
  "maison":{"label":"Mercredi / samedi","slots":[{"t":"07:30","a":"reveil"},{"t":"07:45","a":"petit_dej"},
   {"t":"08:15","a":"habiller","tenue":"jour"},{"t":"08:45","a":"jouer"},{"t":"10:00","a":"lire"},{"t":"10:45","a":"jouer"},
   {"t":"12:00","a":"dejeuner"},{"t":"13:00","a":"jouer_dehors"},{"t":"16:30","a":"gouter"},{"t":"17:00","a":"jouer"},
   {"t":"18:00","a":"lire"},"…soirée"]},
  "dimanche":{"label":"Dimanche","slots":[{"t":"08:00","a":"reveil"},{"t":"08:15","a":"petit_dej"},
   {"t":"08:45","a":"habiller","tenue":"dimanche"},{"t":"09:30","a":"eglise"},{"t":"11:15","a":"jouer"},
   {"t":"12:00","a":"dejeuner","variante":"famille"},{"t":"13:30","a":"jouer_dehors"},{"t":"16:30","a":"gouter"},
   {"t":"17:00","a":"jouer"},{"t":"18:00","a":"lire"},"…soirée"]},
  "vacances":{"label":"Vacances","slots":"copie de « maison », modifiable séparément"}}}
```

**Ordre de chargement** : `localStorage['horloge-vivante:config']`, puis `planning.json` (précaché), puis le défaut intégré. Chaque source passe par `validate` ; une source invalide fait passer à la suivante et affiche un badge dans l'écran parent.

**Fonctions pures** (`resolve.ts`) :
- `templateFor(date)` : exceptions, sinon semaine.
- `occurrences(veille, jour, lendemain)` : construites avec `new Date(y, m, d, h, min)`. Pour changer de jour, `new Date(y, m, d±1)`, jamais ±86 400 000 ms.
- `resolveAt(now) → {current, next, progress}` : `progress` calculé en millisecondes absolues, donc juste la nuit d'un changement d'heure (28/03/2027 et 31/10/2027, tous deux pendant `dormir`).
- Également : `slotsInWindow`, `outfitAt`, `gaugeFill`, `schoolPhase`, `phaseCiel`.

**Ticker** :
- `setTimeout` calé sur la seconde suivante ; relit toujours `TimeSource`, rien ne s'accumule.
- Émet `activity:change {prev, current, next, reason: tick|resume|preview|config}` et `activity:reminder`.
- Un écart de plus de 5 s signale un saut d'horloge.

**Director** (`director/machine.ts`, pur : `directorStep(state, input) → {state, effects}`) :

| Situation | Comportement |
|---|---|
| Démarrage | Placement instantané : ancre, tenue `outfitAt`, objets placés, caméra, lumière, boucle à une phase aléatoire avec graine. Plan large d'intro WIDE_ILE pendant 4 s. **Aucune voix.** |
| Changement d'activité | Séquence d'étapes : `exit` (attend un `exitAt`, 2 s au plus) → coucou d'annonce → rangement des objets → tenue (« pouf » si la cible ne fait pas `dress`) → si changement de zone : entrée, puis `departure`, puis `chemin` → marche vers l'ancre (portes et coulisse) → `enter` → prise des objets. |
| Placement instantané au lieu d'une transition | Si `secondesRestantes < estimation + 5`, si saut d'horloge, après plus de 60 s en arrière-plan, ou avec `?snap=1`. |
| Re-ciblage | Une marche s'interrompt aussitôt ; un clip va à son prochain `exitAt` ; puis on replanifie depuis le nœud le plus proche. |
| Créneaux identiques consécutifs | Pas de déplacement (par exemple école → cantine → école reste dans la zone école). |

## 11. Interface enfants (DOM et SVG, `ui/`)

**Calques** : canvas → `.hud` (`pointer-events: none` sauf sur les widgets) → `.night-dim` → `.start-overlay` → écran parent.
- Interdits par-dessus le WebGL : `backdrop-filter`, `filter: blur`, ombres animées.
- Animations limitées à `transform` et `opacity`.
- Fredoka 500/600 attendue avant l'affichage.

**Positions** :
- Paysage : horloge en bas à gauche (`--clock: clamp(200px, 40vmin, 380px)`), bulle en bas à droite, badge en haut au centre, zone parent invisible de 96×96 en haut à droite.
- Portrait : horloge et bulle partagent la bande du bas.
- Marges safe-area : `--top: max(24px, env(safe-area-inset-top))`, à cause du bug de barre d'état d'iOS 26.1+.

**Horloge** (SVG `viewBox 0 0 200 200`) :

| Élément | Détail |
|---|---|
| Lunette | r 98 |
| Anneau d'activités | couronne r 74–96, un secteur par activité sur la fenêtre [−1 h, +11 h] ; partie passée à 35 % ; activités consécutives fusionnées ; balayage plafonné à 358° |
| Pictos sur l'anneau | seulement pour les secteurs d'au moins 30 min |
| Face | chiffres 1–12 à r 56 ; repère « maintenant » |
| Aiguilles | heures 40×7 ; minutes 62×4,5 avec bout « carotte » `#FF8A3D` ; cache central en pompon ; mises à jour toutes les 10 s sans transition CSS |
| Heure numérique | option, activée par défaut |
| Minutes pour apprendre | option, désactivée par défaut |

**Bulle « Ensuite »** :
- Picto (30 % de la largeur) et mot `clamp(24px, 4,6vmin, 42px)`, plus « dans 20 min » en petit (pour les parents).
- Jauge `scaleX(progress)` à la couleur de l'activité suivante, avec une tête de lapin qui avance. Mise à jour toutes les 10 s ; pulsation douce pendant les 5 dernières minutes.
- La nuit, la bulle affiche le réveil et la jauge mesure la nuit.

**Badge « Maintenant »** : picto et mot de l'activité, bordure à sa couleur, petit rebond au changement.

**Mode nuit** (de `dormir` au réveil) :
- Surfaces `#1E2547`, HUD à 60 %, voile `.night-dim` à 40 % (réglable de 0 à 80 %).
- Un toucher rallume le HUD pendant 10 s.

**Toucher** (une fois toutes les 4 s au maximum ; 50 % du volume la nuit) :

| Zone | Réaction |
|---|---|
| Horloge | « Il est sept heures et quart. » (`sayTime` : 12 h, midi et minuit, « et quart », « et demie », « moins le quart ») |
| Bulle | « Ensuite : le dîner, dans vingt minutes. » |
| Badge | répète la phrase de l'activité en cours |
| Lapin | rayon sur la sphère englobante → il rit et ses oreilles bougent |
| Horloge, la nuit | « Chut… {nom} dort. Le réveil, c'est à sept heures. » |

**Anti-gestes** : `user-select: none`, `touch-callout: none`, `touch-action: manipulation`, `overscroll-behavior: none` ; `preventDefault` sur `gesturestart`, `dblclick` et `contextmenu`.

**Pictogrammes** :
- 16 SVG maison + bain et sieste, `viewBox 64`, contour de 3,5 arrondi, sans texte, lisibles à 24 px.
- **Pas d'emoji** : rendu variable selon les appareils, glyphes absents des vieux Android.
- Le sens repose sur picto + mot, pas seulement sur la couleur (enfants daltoniens).

**Voix et son** (`audio/`) :
- **Démarrage non bloquant** : la scène tourne sous l'écran « Touchez pour commencer ». Dans le gestionnaire du toucher, de façon **synchrone** : jouer le carillon, `speak` de bienvenue, `wakeLock.request`, `requestFullscreen` (onglet), `storage.persist()`. Chaque toucher suivant relance ce qui a été perdu (Wake Lock, voix bloquée).
- **Carillon** : rendu par `OfflineAudioContext` en WAV 22 kHz, puis URL `blob:` jouée par un seul `<audio>`.
  - Annonce : Mi5 puis Do5 (1,8 s) ; rappel : La5.
  - Le volume est intégré au WAV, qu'on regénère quand le curseur bouge (iOS ignore `volume`).
  - On ne règle pas `audioSession`.
- **Choix de la voix** : `/^fr([-_]|$)/i`. Score : +100 fr-FR, +50 locale, +30 premium/enhanced, +20 noms connus, −40 voix « fantaisie » Eloquence.
  - Si aucune voix française n'est trouvée au bout de 3 s : **carillon seul** (jamais de voix anglaise), avec les étapes d'installation dans le Diagnostic.
  - Le parent peut forcer une voix.
- **File d'attente** : une phrase à la fois, `cancel()` puis 50 ms ; on garde la référence à l'énoncé ; délai maximal de 15 s ; `not-allowed` → badge « touchez-moi ».
- **Règles d'annonce** :
  - carillon, puis la phrase 250 ms après sa fin ;
  - rappel à −5 min seulement si le créneau dure au moins 30 min ;
  - silence de `dormir` + 1 min jusqu'au réveil, pour les créneaux `annonce: false`, et pendant que l'écran parent est ouvert ;
  - un changement découvert en retard n'est annoncé que s'il date de moins de 2 min.

## 12. Écran parent

**Accès** :
- Appui long de 3 s dans le coin haut droit (anneau de progression), puis une multiplication de 6 à 9 sur un pavé numérique à l'écran.
- Deux essais, puis 30 s de pause. Fermeture automatique au bout de 5 min.
- **La 3D est en pause** pendant que l'écran est ouvert.

**Onglets** :

| Onglet | Contenu |
|---|---|
| **Planning** | Modèles de journée (liste triée : heure par pas de 5 min, activité avec picto, annonce, rappel, supprimer ; « + Ajouter » ; « Copier vers… ») ; affectation de chaque jour à un modèle ; **exceptions / vacances** par plage de dates (calendrier) ; « Aujourd'hui pas d'école ». Validation : heures uniques, au moins 5 min d'écart, 1 à 30 entrées ; avertissement si le modèle ne finit pas par `dormir` ou si un créneau tombe entre 02:00 et 03:00 (changement d'heure). |
| **Voix et son** | Voix on/off, volume, choix de la voix + « Tester », vitesse de 0,8 à 1,1, rappel −5 min, annonce du réveil |
| **Lapin** | Nom (12 caractères maximum) + « Écouter » |
| **Écran** | Assombrissement de nuit, heure numérique, minutes pour apprendre, qualité Auto / Économie / Belle, version + « Redémarrer avec la nouvelle version » |
| **Tester une heure** | Jour et heure, puis « Voir » : bandeau « APERÇU — mer. 12:00 — Revenir », retour automatique au bout de 2 min ; option accélérée ×60 |
| **Sauvegarde** | Export JSON (`navigator.share` avec fichier, sinon `a[download]`, sinon texte à copier) ; import avec aperçu ; réinitialisation avec annulation possible (`:config:prev`) |
| **Diagnostic** | Mode autonome, Wake Lock, voix françaises, « Prêt hors-ligne », version du service worker, stockage persistant, fuseau horaire, images par seconde, `renderer.info`, mémoire (Chrome), temps de fonctionnement, journal des 200 derniers événements, boutons de test |

Le Diagnostic est indispensable : un iPad ne se débogue pas depuis Windows sans Mac.

**Stockage** : clés préfixées `horloge-vivante:` (l'origine `github.io` est partagée entre tous les sites du compte), migrations par numéro de `schema`, messages d'erreur en français.

## 13. PWA et écran allumé

**Manifeste** :
- `id: "horloge-vivante"`, nom « Horloge vivante », `short_name` « Horloge », `lang: fr-FR`, `start_url` et `scope` `./`.
- `display: standalone` et `display_override: [fullscreen, standalone]`, `orientation: any`, `launch_handler: focus-existing`.
- Couleurs `#F6EEE3`. Icônes 192, 512 et maskable ; apple-touch-icon 180 dans `index.html`.

**`vite.config.ts`** :
- `base: process.env.BASE_PATH ?? '/'`, `assetsInlineLimit: 0`.
- `VitePWA({registerType: 'prompt', injectRegister: false, workbox: {globPatterns: ['**/*.{js,css,html,woff2,png,svg,json,webmanifest}'], navigateFallback: 'index.html', cleanupOutdatedCaches: true, maximumFileSizeToCacheInBytes: 4 Mo}})`.
- `__APP_VERSION__` = version du paquet + SHA du commit.
- CSP stricte `'self'` (avec `blob:` pour les médias).
- Pas de chargement paresseux, sauf l'éditeur de debug (lui aussi précaché).

**Mises à jour** :
- `registration.update()` au démarrage, puis toutes les 6 h si en ligne.
- `onNeedRefresh` : rechargement immédiat seulement si personne n'a encore touché l'écran de démarrage ; sinon, une pastille dans l'écran parent.

**Garder l'écran allumé** :
- `wakeLock.request('screen')` au toucher, à chaque `visibilitychange` visible, toutes les 60 s, et au toucher suivant en cas d'échec (bug WebKit 255363).
- Pas d'astuce « vidéo muette en boucle ».
- **La vraie garantie, ce sont les réglages de la tablette**. La liste ci-dessous est affichée dans le Diagnostic et dans le README :

| Tablette | Réglages à faire |
|---|---|
| iPad | Verrouillage automatique « Jamais » ; Accès guidé (code, verrouillage « Jamais ») ; Concentration ; mises à jour iPadOS sans installation automatique |
| Android | Options développeur > « Rester activé » ; épinglage d'application ; Ne pas déranger ; limite de charge 80–85 % ; voix Google française installée hors-ligne ; son autorisé pour le site |

## 14. Déploiement sur GitHub Pages

```yaml
name: Déployer
on: { push: { branches: [main] }, workflow_dispatch: {} }
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 26, cache: npm }
      - run: npm ci && npm test
      - run: npm run build
        env: { BASE_PATH: /horloge-vivante/ }
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with: { path: dist }
  deploy: { needs: build, runs-on: ubuntu-latest, environment: { name: github-pages },
            steps: [ { uses: actions/deploy-pages@v5 } ] }
```

**Étapes que le parent fait lui-même** :
1. Créer un compte GitHub et un dépôt **public** `horloge-vivante`.
2. `git remote add origin …` puis `git push -u origin main`.
3. Settings > Pages > Source : **GitHub Actions**.
4. Adresse : `https://<compte>.github.io/horloge-vivante/`.

**Netlify en alternative** : `BASE_PATH=/`, fichier `netlify.toml` avec `sw.js` en `no-cache` et `assets/*` en `immutable`.

**Installation sur la tablette** :
- iPad : Safari > Partager > Sur l'écran d'accueil.
- Android : Chrome > Installer.
- Puis : toucher « Commencer », vérifier « Prêt hors-ligne », faire un test en mode avion.

**Test sur la tablette avant publication** : en http sur le réseau local, le Wake Lock et le service worker ne fonctionnent pas. On ne vérifie donc que le rendu avec `npm run dev`. La PWA se teste sur l'URL Pages ; Android se débogue avec `chrome://inspect`.

## 15. Performance et robustesse

**Rendu** :
- `WebGLRenderer({antialias: true, powerPreference: 'low-power', alpha: false, stencil: false})`.
- Pixel ratio `min(dpr, 1,5)`, abaissé à 1,25 puis 1,0 si la moyenne des images reste sous 85 % du plafond pendant 10 s.
- Mesure au démarrage pour choisir la qualité « Auto ».

**Boucle** :
- Un seul `requestAnimationFrame` qui saute des images selon le plafond de l'activité. `dt = min(Δ, 0,1)` : les animations dépendent du temps, pas du nombre d'images.
- Pause en arrière-plan.
- Le HUD fait moins d'une modification du DOM par seconde et n'a pas de boucle `requestAnimationFrame`.

**Budgets** (vérifiés par les tests) :

| Mesure | Plafond |
|---|---|
| Draw calls | ≤ 90 (≤ 130 avec famille ou copains) |
| Triangles | ≤ 100 k (≤ 140 k) |
| Matériaux | ≤ 24 |
| Programmes de shader | ≤ 10 |
| Textures | ≤ 16 |
| Lumières | 3 |
| Contour | héros seulement |
| Miroirs | panneau brillant, pas de `Reflector` |

**Mémoire** :
- Tout est construit au démarrage. Réserves de particules fixes (environ 40). Vecteurs temporaires réutilisés.
- Canvas réutilisés avec `needsUpdate`. `matrixAutoUpdate = false` sur le statique. Zones inactives en `visible = false`.
- **Aucune allocation à chaque image.**

**Redémarrage doux** :
- À 03:00 (+ 0 à 10 min aléatoires), pendant `dormir`, hors aperçu, si le monde tourne depuis plus de 20 h.
- Étapes : `world.dispose()`, `forceContextLoss()`, 2 s d'attente, `createWorld()`, placement instantané.
- Le HUD, l'audio et la voix ne sont pas touchés. `renderer.info` avant et après va au journal.

**Surveillance** :
- `webglcontextlost` (avec `preventDefault`) : redémarrage doux si le contexte n'est pas restauré en 15 s.
- Plus de 20 erreurs en 10 min : redémarrage doux.
- Rechargement complet seulement si le redémarrage doux échoue ; il est signalé par le badge « touchez-moi ».

**Anti-marquage** : le HUD se décale de ±4 px toutes les 5 min (motif de 9 points), la caméra dérive de ±1° sur 20 min, et l'assombrissement de nuit monte à au moins 50 % sur écran OLED.

**Debug** :
- Paramètres d'URL : `?t=HH:MM`, `?day=lun..dim`, `?at=ISO`, `?speed=n`, `?activity=id`, `?snap=1`, `?freeze=1&clipTime=s`, `?seed=`, `?voice=0`, `?fps=`, `?dpr=`, `?quality=`, `?debug=1` (overlay), `?test=1` (`window.__horloge`), `?noOverlay=1`, `?camera=PLAN`, `?dev=rig`, `?parent=1`.
- Touches en mode debug : ←/→ ±15 min, N (aller à 5 s avant la prochaine activité), D (jour suivant), 1–9 (verrouiller une activité).
- `window.__horloge` expose `ready`, `setTime`, `setSpeed`, `lock`, `getState`, `renderOnce`, `stats`.

## 16. Jalons (chacun livrable et testable seul)

| # | Jalon | Livrable | Comment le tester |
|---|---|---|---|
| 1 | Socle et mise en ligne | Vite + TypeScript, CI, Pages, page « version » | URL ouverte sur la tablette ; `npm test` vert |
| 2 | Temps et planning | `core/time`, `schedule/*`, `schoolDay`, `sayTime`, paramètres de debug, SimClock | Tests unitaires et de propriétés, y compris changements d'heure |
| 3 | Horloge 2D | HUD (cadran, bulle, badge, pictos, nuit, mises en page) sur un fond dégradé | `ui.spec` ; captures portrait et paysage |
| 4 | Son, PWA et tablette | Écran de démarrage, carillon, voix, annonces, Wake Lock, hors-ligne, Diagnostic minimal | **Premier test sur la tablette (protocole J0)** : l'horloge parlante est déjà utilisable |
| 5 | Écran parent | Barrière d'accès, modèles, semaine, exceptions, import/export, « Tester une heure » | `ui.spec` sur l'éditeur ; persistance après rechargement |
| 6 | Le lapin | Squelette, tenues, couches vivantes, éditeur `?dev=rig`, `createCritter` | `rig.test` (budget) ; **planche-contact soumise au parent pour valider le look** |
| 7 | Maison et lumière | Pièces, mobilier, bandeaux de fenêtre, ciel, jour/nuit, plans de caméra ; le lapin placé à l'ancre de chaque activité, boucle d'attente | `scene-budget.test` ; captures à heures simulées |
| 8 | Director et déplacements | Graphe de navigation, `Hopper`, portes et coulisse, objets, tenues avec « pouf », geste d'annonce | `machine.test`, `planner.test` ; `transition.spec` |
| 9 | Clips, lot A | dormir, réveil, dents, petit-déjeuner, histoire | Captures figées (`freeze`) + relecture de la planche |
| 10 | Clips, lot B | habiller, pyjama, jouer, lire, goûter, déjeuner, dîner, temps libre | idem |
| 11 | Village et extérieur | Île, chemins, école (sous-phases), église, famille et copains, jardin | Captures lundi 10:00 et 12:30, dimanche 09:45 |
| 12 | Robustesse | Qualité adaptative, redémarrage doux, surveillance, anti-marquage, test d'endurance | `soak.spec` ; J1 et J7 sur la tablette |
| 13 | Finitions | Saisons, Noël, rouge-gorge, poisson, escargot, coucou ; options bain et sieste | Captures datées (juillet, décembre) |

## 17. Vérification de bout en bout

**Tests unitaires** (Vitest sous Node, fuseau Europe/Paris) :

| Fichier | Ce qu'il vérifie |
|---|---|
| `resolve` | 07:14:59 → réveil, 07:15:00 → petit-déjeuner ; mardi 02:00 → dormir commencé lundi 20:30 ; passage de dimanche à lundi ; exceptions par plage ; nuits du 27–28/03 et du 30–31/10/2027 ; créneau à 02:30 |
| Propriétés (fast-check) | `start ≤ now < end`, `next.start == current.end`, `0 ≤ progress < 1` |
| `schoolDay` | récrés bornées, sortie seulement si l'activité suivante est hors de l'école |
| `validate`, `storage`, `migrate` | — |
| `registry` | chaque activité a ancre, clips, objets, tenue, picto, couleur et phrase |
| `nav` | graphe connexe ; caps des ancres dans le cône autorisé face à leur caméra |
| `clips` | clés triées ; boucles qui bouclent ; `exitAt` dans les bornes |
| `rig` | articulations et sockets présentes ; budget ; échange de tenue sans nouvelle géométrie |
| `scene-budget` | meshes, triangles et matériaux par zone visible |
| `machine`, `planner` | démarrage → placement sans annonce ; séquences d'étapes ; zone → `departure` + `chemin` ; re-ciblage ; saut d'horloge ; créneau court → placement instantané |
| Divers | `voice.pickFrenchVoice`, `sayTime` (00:00, 12:30, 07:45, 13:05), `dial`, `params`, `sky` (phases W, D, B) |

**Tests Playwright** (sur `build` + `preview`) :
- Projets : 1180×820, 820×1180, 1280×800, avec Chromium SwiftShader. Un test WebKit de fumée.
- Baselines par plateforme ; celles de référence sont générées sous Linux en CI (workflow manuel).
- Tests :
  - `smoke` : aucune erreur console, canvas non vide.
  - `schedule-visual` : URL `?test=1&noOverlay=1&snap=1&freeze=1&clipTime=0.5&seed=1&voice=0&day=…&t=…`. D'abord une assertion **sémantique** (`getState()` : activité, pièce, ancre), puis `toHaveScreenshot({maxDiffPixelRatio: 0.02})`.
    - Lundi : 06:30, 07:05, 07:20, 07:50, 10:00, 10:10 (récré), 12:30, 16:45, 17:30, 18:30, 19:15, 19:50, **20:05 (lapin dans la salle de bain qui se brosse les dents)**, 20:20, 23:00.
    - Mercredi : 12:15, 14:30. Dimanche : 09:45, 12:15. 15 juillet : 14:30 (jardin en été).
  - `transition` : de 07:14:55 jusqu'au lapin assis sur `cui.chaise` en moins de 35 s.
  - `ui` : angles des aiguilles, picto suivant, jauge = `gaugeFill`, accès parent, persistance.
  - `offline` : service worker prêt → `setOffline(true)` → rechargement → rendu correct.
  - `soak @soak` : vitesse 2880 pendant 10 min (environ 20 jours simulés) ; géométries, textures et programmes constants ; pente du tas < 10 %.
  - `shots` : planche-contact PNG pour le parent.
- **Protocole sur la vraie tablette** :

| Étape | Vérifications |
|---|---|
| J0 | Installation, mode avion, « Tester une heure » sur chaque jour, accéléré ×60, voix et carillon, barre d'état, lisibilité à 3 m |
| J1 | 24 h sans toucher : annonces du matin et du soir, nuit silencieuse, Wake Lock, température après 2 h et la nuit |
| J7 | Relecture du journal (erreurs, Wake Lock, mémoire, redémarrages doux), app toujours vivante le matin, voix active |

## 18. Critique de complétude (corrections déjà intégrées)

1. **Vacances et jours fériés** : sans cela, le lapin partait à l'école en vacances. Ajout de `exceptions` par plage, d'un modèle « Vacances » et du bouton « Aujourd'hui pas d'école » (§10, §12).
2. **Activités sans mise en scène** : la cantine (créneau sans scène dans une conception) a sa scène (§7) ; `temps_libre` sert de repli pour un identifiant inconnu ; le « … » de la demande est couvert par bain et sieste en option, puisque la baignoire existe déjà.
3. **« On se lave les mains »** était annoncé sans être montré : passage à l'évier avant goûter et dîner, ¾ dos toléré au plus 5 s avec la tête vers la caméra (§4, §7).
4. **Modèle sans `dormir` ou sans `dîner`** : repères de nuit de repli (B = 20:30, D = B − 90 min) et avertissement dans l'éditeur (§9, §12).
5. **Horaires d'école modifiés** : les sous-phases sont calculées dans les bornes du créneau, plus de table figée (§8).
6. **Tenue incohérente** quand le parent réordonne les créneaux (dents avant pyjama, s'habiller supprimé) : `outfitAt` + « pouf » ; `propPlacement` pour le cartable et le doudou (§7, §10).
7. **Enfant réveillé la nuit** : HUD rallumé 10 s, voix à 50 %, « Chut… », jauge-veilleuse ; le lapin continue de dormir (§11).
8. **Rechargement silencieux d'iOS** (mise à jour système, app tuée) : badge « touchez-moi », installation automatique d'iPadOS désactivée, jamais de rechargement automatique ; à vérifier en J1/J7 (§11, §13).
9. **Trois jeux de couleurs et trois noms** : un seul registre, un seul nom par défaut (§1, §7).
10. **Budget de 60 draw calls irréaliste** avec la famille : budgets par type de scène et test (§15).
11. **Validation du look avant le gros travail d'animation** (risque produit n° 1) : planche-contact au jalon 6.
12. **Fuseau horaire et horloge de la tablette** faux : fuseau, heure et décalage affichés dans le Diagnostic ; changement de décalage noté au journal (§12).
13. **Node 25 en fin de vie** : Node 26 LTS conseillé en local et utilisé en CI (§0, §14).
14. **Captures dépendantes du jour réel** (saisons, Noël) : date injectée via `?at=` dans tous les tests visuels (§17).
15. **Contexte sécurisé** : impossible de tester la PWA en http sur le réseau local ; test sur l'URL Pages (§14).
16. **Vie privée** : dépôt public, mais aucune donnée familiale dedans. Nom et planning restent en `localStorage` et dans l'export ; `planning.json` est optionnel (§10).

## 19. Risques restants

| Risque | Parade |
|---|---|
| **Rendu « mignon » en primitives** (raide, peu expressif) | Éditeur de poses, planche-contact, priorité aux oreilles, au clignement et à l'écrasement, itérations avec le parent |
| **Volume d'animation** (environ 19 activités, 45 clips) | Livraison par lots (jalons 9–13), poses réutilisables, oscillateurs |
| **Son et voix sur iPad** (bug WebKit 291892, voix exposées au web variables, `volume` ignoré) | Carillon de secours, Diagnostic, test J0/J1 ; repli sur un onglet Safari + Accès guidé |
| **Wake Lock en app installée** (iOS ≥ 18.4 selon firt.dev, non officiel ; réacquisition qui peut exiger un toucher) | Réglage système « Jamais » obligatoire |
| **Chauffe et batterie en 24 h/24** | Plafonds d'images, 10 fps la nuit, pixel ratio adaptatif, qualité Économie ; limite de charge ; surveiller un gonflement deux fois par an |
| **Fuites sur plusieurs jours, y compris côté navigateur** | Construction unique, test d'endurance, redémarrage doux ; tas non mesurable sur Safari → `renderer.info` |
| **Outillage très récent** (TypeScript 7 natif, vite-plugin-pwa 2.0, Vite 8 / Rolldown) | Versions exactes figées ; repli `typescript@6.0.3` |
| **Tests visuels instables** (SwiftShader ≠ GPU réel) | Assertion sémantique d'abord, tolérance de 2 %, baselines Linux |
| **Contenu religieux et propriété intellectuelle** | Scène sobre et retirable ; liste d'interdits vérifiée avant publication |
| **Enfants qui manipulent la tablette** | Accès guidé / épinglage, barrière parentale, gestes désactivés |
| **Hypothèses à confirmer par le parent** | Réveil mercredi, samedi et dimanche ; retour de l'église ; cantine muette ; brossage du matin non demandé ; tenue d'école ; prénom du lapin |