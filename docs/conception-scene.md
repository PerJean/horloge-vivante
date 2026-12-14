# Conception : scène & mise en scène

# Spécification de la scène 3D : « Horloge vivante » (le petit lapin gris)

J'ai vérifié en lecture seule, le 14/12/2026 :
- `npm view three` renvoie **0.187.0**, la dernière version.
- `CapsuleGeometry(radius, height, capSegments, radialSegments, heightSegments)`.
- `mergeGeometries` se trouve dans `three/addons/utils/BufferGeometryUtils.js`.
- `RoundedBoxGeometry` se trouve dans `three/addons/geometries/RoundedBoxGeometry.js`.
- `MeshToonMaterial.gradientMap` existe toujours.

---

## 0. Socle technique et conventions

- **Rendu** : `WebGLRenderer({ antialias: true, powerPreference: 'low-power' })`. On n'utilise pas WebGPU : il n'apporte rien ici et il est moins éprouvé sur les tablettes moyennes.
  - `outputColorSpace = SRGBColorSpace` et `toneMapping = NoToneMapping`, pour garder les couleurs pastel telles que saisies.
  - `shadowMap.enabled = false` et aucun post-processing.
- **Repère** :
  - 1 unité correspond environ à la hauteur du héros (1,15 sans les oreilles, 1,6 avec).
  - x vers la droite, y vers le haut, z vers la caméra.
  - La façade de la maison est **ouverte côté z = +2** (vue « maison de poupée »).
- **Couleurs** : on crée chaque couleur avec `new Color(hex)`, qui est convertie en linéaire automatiquement. Les `CanvasTexture` sont en `colorSpace = SRGBColorSpace`.
- **Géométrie** : on applique les échelles directement dans la géométrie (`geometry.scale/translate/rotate`). Les `mesh.scale` restent à 1, sauf pour les animations. C'est nécessaire pour que le contour par extrusion de normales ait une épaisseur constante (voir §1.2).

---

## 1. Direction artistique

### 1.1 Palette (hex)

| Usage | Couleurs |
|---|---|
| Héros, fourrure | gris doux légèrement lavande `#A8A4AE` ; clair (ventre, museau, mèche) `#EEEAE6` ; queue `#FAF8F5` |
| Héros, détails | intérieur des oreilles et coussinets `#F4B6C2` ; nez `#E98AA0` ; joues `#F6B3C1` ; yeux `#2B2633` ; reflets `#FFFFFF` ; bouche `#5A4652` ; contour `#4A4352` |
| Vêtements | marinière `#FFFFFF`/`#4A6FB5` ; short `#E86A5A` ; pyjama `#B7D3F2` à étoiles `#FFD25A` ; bonnet de nuit `#8FB0E0` avec pompon `#FFD25A` ; cartable `#E8574B`, rabat `#C8433A`, boucle `#FFD25A` ; nœud papillon du dimanche `#C94F6D` ; chaussons `#F4A7B9` |
| Maison, extérieur | façade crème `#F6E7CF` ; tranches et boiseries `#FFF8EE` ; tuiles `#D9786A`/`#C2604F` ; cheminée `#B8675A` ; soubassement `#CFC3B0` ; porte d'entrée `#5FB3A9` avec poignée `#E8C35A` |
| Murs intérieurs (une couleur par pièce, pour que l'enfant les reconnaisse) | entrée sauge `#CFE3C3` ; cuisine beurre `#FBE3A0` ; salon pêche `#F7C9B0` ; salle de bain aqua `#BFE6E6` ; chambre lavande `#D8CCEC` à étoiles `#FFE9A8` ; grenier bois `#C9A27C` |
| Sols | parquet `#D2A274`/`#DDB085` (lames alternées) ; cuisine tomettes `#E8A98C`/`#F0BC9F` ; salle de bain damier `#FFFFFF`/`#A9D8DC` |
| Mobilier | bois `#B9825A`, bois foncé `#8C5A3C`, blanc peint `#FBF6EE` |
| Accents | rouge `#E86A5A`, moutarde `#F2B84B`, sarcelle `#5FB3A9`, bleu `#7FA7E0`, rose `#F4A7B9`, violet `#B07FD6` |
| Nature | herbe `#A6D785` (taches `#9CCF7C`/`#B1DE90`) ; feuillage `#6DBF67`/`#8FD177` ; tronc `#8C5A3C` ; carottes `#F28C38` avec fanes `#5DAE4E` ; dalles du chemin `#E8DCC8` ; terre `#7A5236` ; sable `#F1DDA6` |

**Couleurs d'accent par activité**, à partager avec l'interface (secteurs de l'horloge) pour garder la cohérence :

| Activité | Couleur | Activité | Couleur |
|---|---|---|---|
| Réveil | `#FFC94A` | Lire | `#B07FD6` |
| Petit-déjeuner | `#F2A65A` | Déjeuner | `#F2B84B` |
| S'habiller | `#5B8DD6` | Dîner | `#E8794B` |
| École | `#E8574B` | Pyjama | `#8FB0E0` |
| Cantine | `#F28C38` | Dents | `#4FC3D9` |
| Goûter | `#C98B5B` | Histoire | `#9C7FD6` |
| Jouer | `#5FB3A9` | Dormir | `#2E3A78` |
| Jouer dehors | `#7DBA62` | Église | `#D9A84E` |

### 1.2 Matériaux

- **Dégradé toon** : `DataTexture(new Uint8Array([120, 200, 255]), 3, 1, RedFormat)`, `minFilter = magFilter = NearestFilter`, `generateMipmaps = false`. Trois tons doux, adaptés au style kawaii.
- **`M_DECOR`** : `MeshToonMaterial({ vertexColors: true, gradientMap })`.
  - Il est cloné une fois par pièce. Chaque pièce peut ainsi recevoir sa propre valeur `emissive`, ce qui simule l'éclairage des lampes sans ajouter de lumières.
  - Tout le mobilier statique d'une pièce est fusionné (`mergeGeometries`) en **1 seul maillage**, coloré par sommets.
- **`M_CHAR`** : un `MeshToonMaterial({ vertexColors: true })` par personnage, avec des normales lisses.
- **Végétation, collines, rochers** : `MeshToonMaterial` avec `flatShading: true`, pour un aspect facetté.
- **Éléments non éclairés** : `MeshBasicMaterial` pour les reflets des yeux, abat-jour, flammes, vitraux, Zzz, étincelles, étoiles et la lune.
- **Aucun `MeshStandardMaterial`** : il est plus coûteux et son rendu PBR ne correspond pas au style voulu.
- **Contour** : uniquement sur la silhouette des personnages principaux (tête, corps, oreilles, bras, pieds).
  - `ShaderMaterial` en `BackSide` : `transformed = position + normal * 0.012`, couleur `#4A4352`.
  - On peut le désactiver pour les copains si le GPU est faible.
- **Ombres de contact (blob shadows)** :
  - Texture : `CanvasTexture` 64×64 à dégradé radial.
  - Matériau : `MeshBasicMaterial({ map, color: 0x3B2F45, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })`.
  - Une ombre sous chaque personnage, plus un maillage fusionné par pièce pour les ombres du mobilier.

### 1.3 Le héros : le petit lapin gris, design original

- **Nom** : configurable, « Lapinou » par défaut.
- **Silhouette** : environ 2 têtes de haut.
- **Signatures originales** :
  - une **mèche blanche sur le front** (3 petites sphères) ;
  - **l'oreille gauche pliée vers l'avant à mi-hauteur** ;
  - de gros yeux brillants posés bas et écartés ;
  - une bouche en « ω » ;
  - des **coussinets roses visibles en position assise**.
- **À éviter** pour ne ressembler à aucun personnage connu :
  - bouts d'oreilles noirs et yeux violets (Judy Hopps) ;
  - bouche en X (Miffy) ;
  - petits yeux en points et aspect floqué (Sylvanian Families) ;
  - veste bleue (Pierre Lapin) ;
  - boule blanche (Molang) ;
  - lapin noir (Bing) ;
  - ourson brun (Petit Ours Brun).

**Hiérarchie** (`root` est au sol entre les pieds ; le lapin regarde +z quand `rotY = 0`) :

```
root
├─ hips (squash/bob)
│   ├─ BODY   Sphere(0.30,18,14) scale(1,1.08,0.92) @ (0,0.34,0) + ventre Sphere(0.20) scale(1,1.2,0.45) @(0,0.32,0.20) clair
│   │         + queue pompon Icosahedron(0.10,1) + 2 bosses @ (0,0.20,-0.27)        [fusionnés = 1 mesh]
│   ├─ armL/armR pivot épaule @ (±0.25,0.50,0.02), repos rz ±0.30
│   │         Capsule(0.068,0.16,4,8) décalée (pivot en haut) + bout de patte clair ; handSocket @ (0,-0.30,0)
│   ├─ backSocket @ (0,0.38,-0.27)  (cartable)
│   └─ neck @ (0,0.60,0) → head @ (0,0.24,0)   [centre tête y≈0.84]
│        HEAD  Sphere(0.34,24,18) scale(1.1,0.93,1)  + museau Sphere(0.12) scale(1.35,0.85,0.7) @(0,-0.10,0.27) clair
│              + nez Sphere(0.035) scale(1.4,1,0.8) @(0,-0.045,0.345) + joues Sphere(0.06) scale(1.2,0.7,0.25) @(±0.20,-0.085,0.265) rotY ±0.6
│              + mèche 3 sphères r0.05/0.045/0.04 @ (0,0.30,0.12),(-0.05,0.28,0.17),(0.045,0.285,0.16)   [fusionnés]
│        EYES  Sphere(0.06,14,10) scale(0.8,1.1,0.5) @(±0.135,0.0,0.30) rotY ±0.35 + reflets r0.02 @(+0.02,+0.03,+0.04) et r0.01 @(-0.015,-0.025,0.04)
│        EYES_CLOSED Torus(0.045,0.008,6,12,π) rotZ π (forme ∪ « dodo ») ; EYES_HAPPY même tore rotZ 0 (∩ « ^^ »)
│        MOUTH_W 2×Torus(0.022,0.006,6,12,π) rotZ π @(±0.022,-0.115,0.335) ; MOUTH_OPEN Sphere(0.05) scale(1,0.8,0.4) #6B3A48 @(0,-0.13,0.33)
│        TEETH 2×Box(0.03,0.04,0.01) blanc @(±0.016,-0.115,0.345) (dents de lapin : brossage, sourire)
│        earL/earR base @ (±0.14,0.27,-0.05) rotZ ∓0.15 rotX -0.10
│              seg1 Capsule(0.075,0.22,4,10) scale z 0.55 (pivot en bas) + intérieur rose Capsule(0.045,0.20) scale z 0.3 offset z+0.03
│              seg2 (pointe) @ y 0.30 : Capsule(0.07,0.18) idem ; repos : earL.tip rotX +1.0 (PLIÉE), earR.tip rotX 0.1
│        hatSocket @ (-0.02,0.29,0.10)
└─ footL/footR pivot @ (±0.12,0.10,0) : Sphere(0.10) scale(0.85,0.5,1.45) @(0,-0.05,0.07) + coussinets roses (1 ovale + 3 points) dessous/avant
```

**Nombre de draw calls** : environ 22 par lapin, plus environ 8 pour le contour.

**Tenues** : ce sont des maillages enfants légèrement plus grands que le corps (r = 0,315). On les affiche ou on les cache, et on les « enfile » en animant leur échelle.

| Tenue | Construction |
|---|---|
| Marinière | sphère tronquée (θ 0,55 → 2,0) à 6 bandes colorées par sommets `#FFFFFF`/`#4A6FB5`, plus des manches courtes rayées |
| Short | bande θ 1,9 → 2,6, `#E86A5A` |
| Pyjama | corps et manches longues `#B7D3F2` avec une `CanvasTexture` 128×64 à étoiles |
| Bonnet de nuit | deux cônes (`Cone(0.16,0.42,12)` coudé de 0,6 rad) plus un pompon ; posé incliné de 0,35 rad du côté de l'oreille pliée |
| Cartable | `RoundedBox(0.34,0.38,0.16,3,0.05)`, plus rabat, boucle et bretelles (tores) |
| Hiver | écharpe `Torus(0.2,0.05)` moutarde rayée et bonnet `#E86A5A` |
| Été | chapeau de paille `#E8C48C` |
| Doudou carotte | `Cone(0.06,0.28,8)` plus 3 feuilles |

**Accessoires surdimensionnés** : tous les accessoires tenus en main sont à l'échelle **×1,5 à ×1,8** pour rester lisibles à 2–3 m de la tablette.

**Autres personnages**, tous produits par la même fabrique `createCritter(params)` (types d'oreilles `long|round|triangle`, types de queue `pompon|thin|fox`, couleurs, échelle, accessoires) :

| Personnage | Description |
|---|---|
| Maman | lapine, échelle 1,3, `#C9C4CC`, robe ou tablier `#E86A5A` à pois |
| Papa | lapin, échelle 1,35, `#8A8594`, pull `#4E8F6E`, lunettes rondes (2 tores `#3E3A48`) |
| Copine | souris crème `#F0DCC0`, oreilles rondes, nœud `#E8574B` |
| Copain | renardeau `#E8894A` (museau `#FFF3E6`), oreilles triangulaires, écharpe `#7FA7E0` |
| Maîtresse (facultative) | lapine rousse `#D8B48C`, échelle 1,3, gilet `#B07FD6`, lunettes |

### 1.4 Vocabulaire d'animation (procédural, sans squelette)

- **Pose** : un objet de canaux (`hips.y/rx/sy`, `head.rx/ry/rz`, `arm{L,R}.rx/rz`, `ear{L,R}.base.rx/rz`, `ear.tip.rx`, `foot{L,R}.y/rx`, `face.eyes`, `face.mouth`).
- **Clip** : `[{t, pose, ease}]`, joué en boucle avec `easeInOutSine`.
- **Superpositions permanentes** :
  - respiration : `hips.sy = 1 + 0.02·sin(2πt/3)` ;
  - clignement : toutes les 2,5 à 5,5 s (aléatoire), yeux à `scale.y` 0,1 pendant 120 ms ;
  - nez qui frétille : toutes les 4 à 8 s, `nose.scale.y` oscille de 1 à 0,8 à 10 Hz pendant 0,5 s ;
  - oreille qui frémit : toutes les 6 à 15 s, la pointe gagne +0,3 rad pendant 150 ms, deux fois ;
  - ressort amorti sur `ear.rx`, piloté par l'accélération de la tête.
- **Déplacement par petits bonds** :
  - vitesse 1,1 u/s, période 0,42 s, hauteur 0,10 ;
  - écrasement (`sy` 0,9 et `xz` 1,06) au départ et à l'atterrissage ;
  - les oreilles suivent avec retard, la queue sautille.
- **Pose assise** : `root` à hauteur d'assise, `hips.rx = -0.1`, pieds à `rx -1.3` et décalés de +0,12 en z, pour que les **coussinets soient tournés vers la caméra**.
- **Geste d'annonce** à chaque changement d'activité : le lapin regarde la caméra et fait coucou pendant 1,2 s, synchronisé avec la voix de l'interface, avant de partir.

---

## 2. Plan de la maison et du monde

### 2.1 Structure (maison de poupée en coupe, 2 étages et un grenier triangulaire)

```
 y 8.6              /\  faîtage (pignon face caméra, toit 2 pans gauche/droite, débord 0.4)
 y 5.6  ──────── [ GRENIER : oculus r0.4 @(0,7.0), malle, cartons, cheval à bascule ]
 y 5.4  ┌───────────────┬──────────────────────────────────┐
        │ SALLE DE BAIN │            CHAMBRE                │
 y 2.8  ├───────────────┴──┬────────────────────┬──────────┤   (dalles 2.6–2.8 et 5.4–5.6, tranches #FFF8EE)
        │ ENTRÉE │  CUISINE / SALLE À MANGER  │  SALON    │
 y 0.0  └────────┴────────────────────────────┴───────────┘
       x -6     -3.6                          1.6         6        façade ouverte z=+2, mur du fond z=-1.95 (int.)
```

- **Murs** :
  - fond : z de −2,15 à −1,95 ;
  - côtés : x = ±5,95 à ±6,15 ;
  - cloisons de 0,1 d'épaisseur : RDC à x = −3,6 et 1,6 ; étage à x = −2,2.
- **Soubassement** : x de −6,3 à 6,3, y de −0,35 à 0.
- **Cheminée** : en (3,6, 6,8 → 8,6, −0,8), 0,55 × 0,55, avec chapeau.
- **Liaisons entre pièces** :
  - portes de cloison : entrée↔cuisine (x −3,6, z −0,6 à 0,3) ; cuisine↔salon (arche, x 1,6, z −0,45 à 0,45) ; salle de bain↔chambre (x −2,2, z −0,3 à 0,6) ;
  - **portes de « coulisse »** dans le mur du fond pour changer d'étage, à la manière d'un escalier caché : cuisine (0,7, 0, −2), chambre (1,0, 2,8, −2). L'arrière est un plan sombre `#3A3442`.
- **Fenêtres** : ce sont de vraies ouvertures dans le mur du fond, avec croisillons `#FFF8EE` et rideaux.
  - Derrière, à z = −3,0, on place **2 bandeaux de décor** (RDC : x de −6 à 6, y de 0 à 2,6 ; étage : y de 2,8 à 5,4), plus un disque derrière l'oculus.
  - Ces bandeaux utilisent un `ShaderMaterial` : dégradé de ciel, silhouette de colline `y < 0.25 + 0.05·sin(6x)`, étoiles par hachage quand `uNight > 0`.
  - Les uniformes sont partagés avec le ciel (§6).
  - Ce décor est indispensable : la caméra plonge, donc sans lui on verrait l'herbe à travers les fenêtres au lieu du ciel et de la lune.

### 2.2 Mobilier par pièce (coordonnées monde ; taille l × h × p)

**ENTRÉE** (x de −5,95 à −3,65)

| Élément | Position et détails |
|---|---|
| Porte d'entrée | mur gauche x = −6, centrée z −0,3, 0,9 × 1,7, haut arrondi, hublot, s'ouvre en rotation y de 1,6 rad |
| Paillasson | (−5,55, 0,01, −0,3), 0,6 × 0,9, `#C98B5B` |
| Portemanteau | planche (−4,8, 1,45, −1,9), 1,2 de large, 3 patères : cartable / imperméable `#FFD25A` / écharpe |
| Banc à chaussures | (−4,8, 0, −1,75), 1,2 × 0,4 × 0,4, avec bottes jaunes et chaussures rouges |
| Horloge à coucou | (−3,95, 2,05, −1,93), boîte 0,4 × 0,45, balancier et 2 pommes de pin |
| Fougère en pot | (−4,0, 0, 1,2) |
| Marque `door_in` | (−5,5, 0, −0,3), le lapin regarde −x |
| Marque `hooks` | (−4,8, 0, −1,35) |

**CUISINE / SALLE À MANGER** (x de −3,55 à 1,55)

| Élément | Position et détails |
|---|---|
| Frigo | x de −3,5 à −2,9, z de −1,95 à −1,35, h 1,6, `#BFE3D4`, aimants et dessin d'enfant |
| Comptoir et évier | x de −2,9 à −1,5, h 0,9 ; évier centré à −2,2 ; fenêtre au-dessus en (−2,2, 1,55), 1,0 × 0,9, rideau bonne-femme en vichy et géranium |
| Cuisinière | x de −1,5 à −0,8, `#FBF6EE`, hublot du four (émissif orange quand on cuisine), casserole `#E86A5A` qui fume |
| Étagère à bocaux | y 1,9, x de −1,4 à −0,6 |
| Ustensiles | barre à y 1,45 |
| Table ronde | centre (−0,2, 0, −0,35), r 0,75, plateau à y 0,72, pied central, nappe (jaune en semaine, vichy rouge le dimanche) |
| Chaise du lapin | (−0,2, 0, −1,35), tournée vers +z (**face à la caméra, la table entre elle et la caméra**), assise à 0,55, dossier cœur, coussin rose |
| Chaises des parents | (−1,2, 0, −0,45) en rotY +1,2 et (0,8, 0, −0,45) en rotY −1,2 ; aucune chaise côté caméra |
| Suspension | (−0,2, 2,2, −0,35), abat-jour conique `#F2B84B` |
| Horloge murale **à l'heure réelle** | (0,7, 2,15, −1,96), r 0,25, au-dessus de la porte de coulisse ; cadran `#FFF8EE`, bord `#E86A5A`, aiguilles `#3E3A48` |

**SALON / COIN JEUX / BIBLIOTHÈQUE** (x de 1,65 à 5,95)

| Élément | Position et détails |
|---|---|
| Bibliothèque | x de 1,8 à 3,2, z −1,78, h 2,0 ; environ 40 livres en `InstancedMesh` avec `instanceColor` (1 draw call), globe et avion jouet dessus |
| Fenêtre | (4,0, 1,5, −2), 1,0 × 1,0 |
| Console et bocal | console dessous, bocal à poisson rouge en (4,0, 0,95, −1,78) |
| Fauteuil de lecture | (4,7, 0, −1,15), rotY −0,45, `#5FB3A9`, plaid moutarde, petit guéridon avec une tasse |
| Lampadaire | (5,55, 0, −1,75) |
| Porte-fenêtre vers le jardin | mur droit x = 6, z de −1,15 à −0,05, h 1,9, deux battants |
| Tapis de jeu rond | (3,2, 0,01, 0,35), r 1,0, anneaux `#F4A7B9` / `#F2B84B` / `#7FA7E0` / `#9ED07F` |
| Coffre à jouets | (2,15, 0, 1,0), 0,8 × 0,5 × 0,45, `#E86A5A` avec étoile, couvercle à pivot arrière |
| Sapin de Noël (saisonnier) | (5,4, 0, 1,2) |
| Marque `tapis` | (3,2, 0, 0,15), assis face caméra |
| Marque `fauteuil` | (4,7, 0,42, −1,1), rotY −0,45 |

**SALLE DE BAIN** (étage, x de −5,95 à −2,25)

| Élément | Position et détails |
|---|---|
| Lavabo sur pied **contre le mur gauche** | (−5,65, 2,8, −0,9), vasque en `LatheGeometry` r 0,32, bord à y 3,5 |
| Miroir ovale | (−5,93, 4,15, −0,9), 0,55 × 0,7, verre `#CFE9F2` avec 2 bandes de reflet blanches |
| Tablette | (−5,86, 3,72, −0,9), 0,7 de long en z : gobelet `#7FD0C8` et brosse (z −1,15), tube (z −0,65), **sablier de 2 min** (−5,8, 3,74, −0,45) |
| Marchepied | (−5,2, 2,8, −0,9), h 0,25, `#F2B84B` |
| Marque `lavabo` | (−5,2, 3,05, −0,9), **rotY −0,7** : tourné vers le lavabo mais de ¾ vers la caméra |
| Baignoire | x de −4,3 à −2,8, z de −1,95 à −1,2, bord à y 3,4, canard jaune qui flotte |
| Hublot | (−3,55, 4,35, −2), r 0,32 |
| Serviette rose | crochet en (−5,0, 4,0, −1,93) |
| Tapis de bain | (−4,8, 2,81, −0,5) |

**CHAMBRE** (étage, x de −2,15 à 5,95)

| Élément | Position et détails |
|---|---|
| Armoire | x de −1,75 à −0,65, z de −1,95 à −1,4, h 1,9 ; 2 portes à charnières (x −1,75 et −0,65) qui s'ouvrent de ±1,9 rad ; vêtements sur cintres, étagère |
| Miroir sur pied | (0,05, 2,8, −1,55), rotY +0,6 (tourné vers la caméra) |
| Porte de coulisse | x de 0,6 à 1,4 |
| Panier à linge | (1,85, 2,8, −1,6), r 0,25, osier `#D9B27C` |
| Table de chevet | (3,25, 2,8, −1,7), 0,5 × 0,55 × 0,4, avec **veilleuse champignon** (chapeau `#F4A7B9` à pois, émissif) et réveil à cloches `#E86A5A` |
| **Lit perpendiculaire au mur du fond** | x de 3,7 à 4,9, z de −1,95 à −0,05, matelas à y 3,35 ; tête de lit en nuage (3 cylindres fusionnés, sommet y 4,15) ; pied bas (y 3,6) ; oreiller incliné de 25°, z de −1,9 à −1,45 ; couette `#A9C8F0` à étoiles |
| Fenêtre au-dessus du lit | (4,3, 4,65, −2), 1,0 × 0,8 ; rideaux roses à pois retenus ; **lune et étoiles placées devant le bandeau de décor** |
| Fauteuil bas du parent | (5,4, 2,8, −1,0), rotY −1,2 |
| Mobile d'étoiles | (4,3, 5,25, −0,9) |
| Guirlande lumineuse | sur la tête de lit, 8 sphères émissives instanciées |
| Tapis ovale | (2,2, 2,81, 0), 1,6 × 1,0 |
| Étagère à peluches | (2,3, 4,2, −1,92) |
| Papier peint | environ 30 étoiles plates instanciées |
| Marque `dodo` | **centre de la tête en (4,3, 3,68, −1,55)**, `root.rotX = -1.0` ; on calcule la position de `root` à partir de la tête |
| Marque `assis_lit` | `root` (4,3, 3,36, −1,4), rotX −0,15 |
| Marque `armoire` | (−1,2, 2,8, −1,0) |
| Marque `miroir` | (−0,1, 2,8, −0,9), rotY 2,3 |
| Marque `cachette` | (−0,75, 2,8, −1,4), derrière la porte ouverte |

### 2.3 Jardin, île et décor lointain

- **Jardin** (x de 6,3 à 14,2, z de −4 à 3,5) :
  - clôture blanche à piquets instanciés, avec un portillon sur le côté droit (x 14,2, z de 0 à 1) ;
  - terrasse en bois devant la porte-fenêtre en (6,8, 0,05, −0,5) ;
  - **portique avec balançoire** : pivot en (9,0, 2,0, −1,6), cordes de 1,55, assise à y 0,45 ;
  - bac à sable : (8,2, 0, 1,4), 1,2 × 1,2, seau et pelle ;
  - **potager** : (12,3, 0, 0,8), 2,0 × 1,2, 3 rangs de 4 carottes à moitié enterrées et 2 salades ;
  - arrosoir `#5FB3A9`, ballon, pommier (tronc (10,8, 0, −2,4) h 2,4, houppier de 3 icosaèdres r 1,3) avec un nichoir ;
  - boîte aux lettres `#F2B84B` en (−7,3, 0, 1,6).
- **Île** :
  - sol : disque r 140 `#A6D785` avec taches colorées par sommets ;
  - collines : 5 sphères aplaties (y × 0,35, r 15 à 25) à z −50 / −70 ;
  - arbres : `InstancedMesh` (troncs et houppiers, environ 25) ;
  - fleurs : instanciées (environ 60) ;
  - **aucun arbre dans le couloir caméra** (x de −8 à 8, z de 2,2 à 20).
- **Chemins** : dalles heptagonales instanciées (r 0,35, une tous les 0,8 avec léger décalage aléatoire), le long de splines Catmull-Rom :
  - `P_ECOLE` : (−6,4, 0, −0,3) → (−8,2, 0, 1,0) → (−12, 0, 1,8) → (−16, 0, 0,6) → (−19,5, 0, −1,1), qui est le portail de l'école. Environ 14 u.
  - `P_EGLISE` : départ par la porte-fenêtre et le jardin : (6,6, 0, −0,6) → portillon (14,2, 0, 0,5) → (18, 0, −1) → (23, 0, −4) → (28,2, 0, −6,6), qui est le parvis. Environ 23 u.
- **Positions** : école à (−25, 0, −6), rotY +0,35. Église à (24, 0, −8), rotY −0,35. L'école est **à gauche**, l'église **à droite**, ce qui aide l'enfant à les repérer.

### 2.4 École (repère local ; façade ouverte vers +z)

- **Bâtiment** :
  - 9 × 4, murs de 2,8, pignon fermé face caméra avec pictogramme crayon et pomme, horloge et petite cloche ;
  - murs extérieurs `#F3D9A4`, toit ardoise bleutée `#7E8FB3`, différent de la maison.
- **Classe** (x de −4,4 à 0,3) :
  - murs `#D9EDC8`, lambris `#A8CFA0` ;
  - **tableau sur le mur gauche** en (−4,38, 1,5, −0,6), 1,8 × 0,9, `#2F5D50`, contenu en `CanvasTexture` 512×256 ;
  - pupitres moutarde avec chaises rouges et bleues : copine (−2,5, 0, −1,5), **lapin (−2,5, 0, −0,5)**, renardeau (−1,2, 0, −1,0) ;
  - les élèves regardent vers −x, rotY −1,07, donc de ¾ vers la caméra ;
  - guirlande alphabet, dessins aux murs, porte-manteaux à cartables.
- **Cantine** (x de 0,4 à 4,4) :
  - murs `#FFD9B5` ;
  - longue table x de 1,0 à 3,8 en z −0,9, plateau à 0,65 ; banc à z −1,5, **les élèves font face à la caméra** ;
  - plateaux `#F28C38`, comptoir avec marmite fumante en (4,0, 0, −1,7), horloge à l'heure réelle.
- **Cour** (z de 2,3 à 8) :
  - sol clair `#E3D9C6` ;
  - **marelle** de 8 cases colorées (−2, 0,01, 4,5) ;
  - **toboggan** (2,5, 0, 4,2), rouge et jaune ;
  - arbre et banc (−4,2, 0, 6,5), ballon ;
  - portail en (3,5, 0, 6,5), ce qui donne (−19,5, 0, −1,1) en coordonnées monde.

### 2.5 Église (repère local ; nef selon x, façade longue ouverte vers +z)

- **Extérieur** :
  - nef x de −3,5 à 3,5, z de −2,2 à 1,9, murs de 3,4, pierre claire `#EDE4D3`, toit `#6E7A99` ;
  - porte en bois `#8C5A3C` sur le mur droit (x 3,5, z −0,1, 1,0 × 2,0, arc) avec 2 marches ;
  - **clocher** à l'arrière droit (x de 3,5 à 5,1, z de −2,6 à −1,0, h 5,5), flèche à 4 pans de 2,2 et petite croix dorée `#E8C35A` ;
  - **cloche** en `LatheGeometry` bronze `#D9A84E` à y 5,0, visible par les abat-sons.
- **Intérieur** :
  - murs `#F6EFE2`, dallage `#D9CCB8`/`#CFC1AB` ;
  - **autel à gauche** (−2,9, sur une marche de 0,2, −0,6) avec nappe blanche à liseré or, 2 cierges dont la flamme vacille, fleurs ;
  - croix en bois (−3,45, 1,9, −0,6) et **rosace** au-dessus (−3,45, 2,85), r 0,45, 8 secteurs émissifs (`#E8574B`, `#F2B84B`, `#5FB3A9`, `#7FA7E0`, `#B07FD6`…) ;
  - 3 baies hautes sur le mur du fond (x −1,5, 0,5 et 2,5) avec **taches de lumière colorées** au sol : plans additifs, opacité 0,18, pulsation lente de 8 s ;
  - **bancs de face vers −x** en x = −1,5, −0,3 et 0,9, z de −2,0 à −0,2 ;
  - allée centrale à tapis rouge `#B8434E` côté avant (z de −0,1 à 1,9) ;
  - **porte-cierges** près de l'entrée (2,9, 0, 1,0) : 8 lumignons instanciés, dont 3 allumés.
- **Placement de la famille** : sur le banc x −0,3 : Papa (z −1,6), lapin sur un coussin rouge (z −1,05), Maman (z −0,5).
- **Ton** : sobre et respectueux. Pas de figure de prêtre ni de rite représenté ; seulement des gestes universels (écouter, chanter, prier, allumer un lumignon).

---

## 3. Caméra

- `PerspectiveCamera(35°, aspect, 0.1, 400)`. Une focale longue donne un rendu « diorama » peu déformé.
- **Un plan** se définit par `{centre, w, h, yaw, pitch}`. On n'utilise jamais de position fixe, ce qui garantit un bon cadrage en paysage comme en portrait :
  - `d = 1.08 · max((h/2)/tan(17.5°), (w/2)/(tan(17.5°)·aspectLibre))` ;
  - `pos = centre + d·(sin yaw·cos pitch, sin pitch, cos yaw·cos pitch)`.
  - yaw positif signifie que la caméra est décalée vers +x.
- **Zone réservée à l'interface** : l'horloge et la bulle occupent par exemple 30 % de la largeur à droite en paysage.
  - On calcule `aspectLibre` sur la zone libre.
  - Puis `camera.setViewOffset(W, H, uiWidth/2, 0, W, H)`, pour que le sujet soit centré dans la partie visible.
  - En portrait, on fait le décalage vertical équivalent.

| Plan | centre | w × h | yaw | pitch |
|---|---|---|---|---|
| WIDE_ILE (intro au chargement) | (1,5, 3, −4) | 66 × 24 | 0 | 18 |
| MAISON | (0, 4,2, 0) | 14 × 9,6 | 0 | 8 |
| ENTREE | (−4,8, 1,25, −0,4) | 3,0 × 2,7 | +12 | 8 |
| CUISINE | (−1,0, 1,25, −0,5) | 5,2 × 2,9 | 0 | 10 |
| CUISINE_TABLE | (−0,2, 1,1, −0,6) | 3,0 × 2,2 | 0 | 16 |
| SALON | (3,8, 1,25, −0,5) | 4,4 × 2,9 | −6 | 10 |
| SALON_TAPIS | (3,2, 0,7, 0,2) | 2,6 × 1,8 | 0 | 22 |
| SALON_FAUTEUIL | (4,6, 0,95, −0,95) | 2,4 × 1,7 | −10 | 12 |
| SDB | (−4,1, 4,05, −0,5) | 3,9 × 2,7 | +14 | 10 |
| SDB_LAVABO | (−5,25, 3,85, −0,9) | 1,9 × 1,45 | +30 | 8 |
| CHAMBRE | (1,9, 4,1, −0,4) | 8,2 × 2,9 | 0 | 10 |
| CHAMBRE_ARMOIRE | (−0,7, 3,95, −0,9) | 3,6 × 2,6 | +6 | 10 |
| CHAMBRE_LIT | (4,2, 3,95, −1,0) | 3,2 × 2,3 | 0 | 18 |
| NUIT | (4,25, 4,1, −1,2) | 2,7 × 2,1 | 0 | 20 |
| JARDIN | (10,3, 1,3, 0) | 8,5 × 4,6 | −12 | 10 |
| JARDIN_BALANCOIRE | (9,0, 1,2, −1,4) | 3,0 × 2,4 | −8 | 6 |
| ECOLE_COUR (local école) | (0, 1,2, 4,0) | 10 × 5 | 0 | 14 |
| ECOLE_CLASSE (local) | (−2,2, 1,3, −0,5) | 4,8 × 2,8 | −20 | 10 |
| ECOLE_CANTINE (local) | (2,4, 1,1, −0,8) | 4,0 × 2,4 | 0 | 14 |
| EGLISE_EXT (local) | (2,5, 2,8, 0,5) | 11 × 7 | +25 | 10 |
| EGLISE_INT (local) | (−0,4, 1,5, −0,6) | 7,2 × 3,4 | −22 | 8 |
| EGLISE_BANC (local) | (−0,3, 1,1, −1,05) | 2,6 × 1,8 | −30 | 6 |

- **Transitions de plan** :
  - durée `T = clamp(1.6 + 0.12·dist, 2.0, 4.5)` s, `easeInOutCubic` ;
  - trajectoire de Bézier quadratique, avec un point de contrôle `(P0+P2)/2 + (0, 0.5, max(2, 0.35·dist))` : on recule vers l'avant, donc on ne traverse jamais un mur ;
  - la cible est interpolée avec la même courbe d'accélération.
- **« Respiration » de la caméra** :
  - position + (0,10·sin(2πt/23), 0,05·sin(2πt/17), 0,07·sin(2πt/29)) ;
  - cible + (0,03·sin(2πt/19), 0,02·sin(2πt/31), 0) ;
  - amplitude ×0,5 la nuit.
- **Suivi pendant les trajets** :
  - position désirée = lapin + tangente·2,5 + côté avant·4,5 + haut·2,0 : la caméra précède le lapin et le voit de ¾ face ;
  - lissage `pos += (desired − pos)·(1 − e^(−2·dt))` ;
  - cible = lapin + (0, 0,7, 0).
- **Recentrage doux** : ressort sur x, λ = 1,2, quand le lapin se déplace dans une pièce.
- **Chargement à froid** : WIDE_ILE, puis le plan de l'activité en 4 s. Pas de cinématique de trajet.
- **Brouillard adaptatif** : `Fog(couleurHorizon, dCam + 15, dCam + 100)`, pour que le sujet ne soit jamais embrumé.

---

## 4. Mise en scène de chaque activité

**Principes communs** :
- Chaque activité déclare : lieu et plan, tenue, accessoires visibles, clip en boucle, éléments liés à la progression `p ∈ [0,1]` de la phase.
- Les variantes (jeux, sous-phases d'école) sont choisies de façon **déterministe** par un hachage de la date et d'une tranche horaire. Un rechargement de la page montre donc la même chose.
- Les accessoires sont tous construits au démarrage puis simplement affichés ou cachés.

### A. Réveil (CHAMBRE_LIT ; pyjama et bonnet)

**Séquence d'ouverture (environ 14 s)** :
1. Le réveil vibre 2,5 s (rotation z ±0,12 à 18 Hz, avec deux petits traits « ! »).
2. Les rideaux s'ouvrent (±0,35 en x, 1,5 s).
3. **Un rayon de soleil** apparaît : plan additif chaud dont l'opacité passe de 0 à 0,16, avec 24 grains de poussière (`Points`) qui flottent.
4. Les yeux s'ouvrent : fermés, mi-clos, fermés, puis deux clignements.
5. Le lapin s'assied : `rotX` de −1,0 à −0,15 en 1,2 s, `easeOutBack`.
6. **Grand étirement** : bras à rz ±2,7, `hips.sy` 1,08, yeux en ∩, oreilles droites.
7. **Bâillement** : bouche ouverte ×1,6, tête à rx −0,25, 1,4 s.
8. Il secoue la tête et ses oreilles ballottent.
9. Il repousse la couette, saute du lit côté gauche jusqu'à (3,4, 2,8, −0,5), puis **fait « bonjour » à la caméra**.

**Boucle (22 s)** :
- **Fait son lit** : la couette revient et s'aplatit (sy 0,7), l'oreiller est tapoté (échelle 1,15, deux fois), le doudou est posé dessus.
- Se frotte les yeux.
- S'étire.
- Regarde par la fenêtre.

Le rouge-gorge se pose sur le rebord extérieur.

### B. Petit-déjeuner (CUISINE_TABLE ; pyjama sans bonnet ; Maman au comptoir, facultative)

**Accessoires** :
- bol (Lathe r 0,13 `#5FB3A9`, surface chocolat `#8B5A3C`) avec **vapeur** : 3 bouffées réutilisées (r de 0,03 à 0,09, montée de 0,35 en 2,2 s, ondulation, fondu, une toutes les 0,7 s) ;
- cuillère dans `handSocketR` ;
- tartine (`RoundedBox` 0,18 × 0,03 × 0,12, confiture `#D94B5A`, **4 états de morsure**) ;
- verre de jus orange, assiette, serviette rose, panier à pain, pot de confiture.

**Boucle (24 s)** :

| Temps | Action |
|---|---|
| 0 → 8 s | 2 cuillerées : la cuillère plonge (bras R rx −0,9), monte à la bouche (rx −1,6, bouche ouverte), puis il mâche (museau sy ±0,08 à 5 Hz, joues 1,1) |
| 8 → 13 s | Croque la tartine de la patte gauche, 4 miettes tombent, yeux ∩ |
| 13 → 16 s | Boit au bol à deux pattes, tête à rx −0,35 |
| 16 → 18 s | **Moustache de chocolat** (tore brun sous le nez), il regarde la caméra et pouffe (épaules ×3) |
| 18 → 20 s | S'essuie avec la serviette, la moustache disparaît |
| 20 → 24 s | Balance les pieds sous la table |

Quand la tartine est finie, il en prend une nouvelle dans le panier.

### C. S'habiller (CHAMBRE_ARMOIRE ; du pyjama à la marinière et au short)

**Boucle de 60 s** :

| Temps | Action |
|---|---|
| 0 → 2 s | Bondit jusqu'à l'armoire (de dos), les portes s'ouvrent (`easeOutBack`) |
| 2 → 4 s | Prend la marinière et se retourne vers la caméra pour la montrer fièrement |
| 4 → 6,5 s | **« Pouf »** : 8 sphères blanches (0,6 s), le pyjama s'efface ; il le plie (boîte pyjama dans la patte) et le range sur l'étagère du bas |
| 6,5 → 9 s | Enfile la marinière : elle descend du dessus de la tête, bras levés ; **les oreilles se pincent (sx 0,8) puis rebondissent** |
| 9 → 11,5 s | Enfile le short en sautant sur un pied (hanches rz ±0,15) |
| 11,5 → 14 s | Assis, met les chaussettes une à une (bande moutarde qui apparaît d'un coup) |
| 14 → 20 s | Devant le miroir (rotY 2,3) : se tourne de ±0,4, lisse la marinière, **pirouette de 360° en un bond**, 3 étincelles ✦, bras ouverts « ta-da », clin d'œil |
| 20 → 52 s | Finitions : se brosse les oreilles avec une brosse (3 passages par oreille, l'oreille plie sous la brosse) ; certains jours d'école, vérifie son cartable |
| 52 → 60 s | **Remise à zéro cachée** : il va derrière la porte ouverte (marque `cachette`, masquée par la porte) ; on remet le pyjama hors champ ; il ressort et tout recommence |

On ne recommence que s'il reste plus de 60 s dans la phase. Sinon il reste habillé et les portes se referment.

### D. École (de 08:10 à 16:30 ; trajet puis sous-phases, voir §5)

**Sous-phases** (heures par défaut, bornées à l'intérieur du créneau école) :

| Horaire | Sous-phase |
|---|---|
| Début → 08:30 | Arrivée dans la cour, coucou aux copains |
| 08:30 → 10:00 | Classe |
| 10:00 → 10:20 | Récré |
| 10:20 → 11:45 | Classe |
| 11:45 → 13:00 | **Cantine** |
| 13:00 → 13:30 | Récré |
| 13:30 → 15:00 | Classe |
| 15:00 → 15:15 | Récré |
| 15:15 → fin − 15 min | Classe |
| 15 dernières minutes | **Sortie** au portail, cartable au dos, coucou aux copains, regard vers la maison |

- **Classe** (ECOLE_CLASSE). La variante change toutes les 5 min :
  - **écrire** : crayon qui bouge, regards vers le tableau, lettres « A B C » qui s'écrivent progressivement sur le canvas ;
  - **lever la main** : bras R à rz −2,8, la patte s'agite ; une étoile dorée apparaît au-dessus de sa tête ;
  - **peinture** : chevalet ; le canvas 256² reçoit une tache de couleur toutes les 2 s, et un soleil puis un arc-en-ciel apparaissent ;
  - **compter** : le tableau affiche 1-2-3 avec des pommes, le lapin sautille.
  - La maîtresse, facultative, montre le tableau avec une règle.
- **Cantine** :
  - plateau avec purée, carottes en rondelles et petits pois ;
  - la fourchette va à la bouche, il mâche, boit son verre d'eau ;
  - **yaourt** pendant les 15 dernières minutes ;
  - les copains mangent en face de la caméra ;
  - la marmite fume.
- **Récré** (ECOLE_COUR), une variante par jour :
  - **marelle** : bonds de case en case de 1 à 8, demi-tour, retour ;
  - **toboggan** : il grimpe l'échelle, glisse oreilles au vent avec des traits de vitesse ;
  - **ballon** : le ballon fait des arcs entre trois personnages.

### E. Goûter (CUISINE_TABLE ; marinière ; cartable posé contre la chaise)

- Pain au chocolat (`RoundedBox` `#E3A857` avec 2 bandes de chocolat, 3 états de morsure, miettes).
- Verre de lait, puis **moustache de lait blanche**, essuyée.
- Compote : 2 cuillères, puis il montre fièrement le pot vide.
- 2 dernières minutes : il va **mettre son verre dans l'évier**.

### F. Jouer à l'intérieur (SALON_TAPIS ; marinière). Le jeu change toutes les 10 min.

- **Tour de cubes** (boucle d'environ 30 s) :
  - 6 `RoundedBox` de 0,16 (`#E8574B`, `#F2B84B`, `#5FB3A9`, `#7FA7E0`, `#B07FD6`, `#9ED07F`) ;
  - il en attrape un (tronc ry −0,4), le pose avec un petit rebond, réfléchit tête penchée ;
  - au 6ᵉ : **3 applaudissements** ;
  - la tour vacille (±0,05 de plus en plus fort) puis **s'écroule** selon des arcs précalculés, au ralenti ;
  - il est surpris (yeux ×1,2, oreilles en arrière), puis **rit en roulant sur le dos** ;
  - il rassemble les cubes.
- **Petit train** : locomotive et 2 wagons sur un rail circulaire r 0,75 autour de lui, à 0,35 u/s. Sa tête suit le train (±0,9) ; un panache de fumée sort de temps en temps.
- **Xylophone** : 5 lames colorées, deux baguettes qui alternent, des notes de musique qui montent.
- **3 dernières minutes : « on range »**. Le coffre s'ouvre, chaque jouet y saute en arc, le couvercle se ferme, il s'époussette les pattes.

### F′. Jouer dehors (JARDIN ; chapeau en été, bonnet et écharpe en hiver). Le jeu change toutes les 10 min.

- **Balançoire** :
  - `θ = 0.55·sin(2πt/2.6)` autour de l'axe x (il se balance vers la caméra) ;
  - **les jambes poussent** : pieds rx ±0,5, en déphasage ;
  - les oreilles flottent avec retard ;
  - un « youpi » (yeux ∩, bouche ouverte) en haut de la course toutes les 12 s.
- **Arroser le potager** :
  - 12 gouttes `#8FD3F4` avec gravité et petits anneaux d'éclaboussure ;
  - les fanes rebondissent (sy 1,15) ;
  - à la fin, **il arrache une carotte** (« pop », particules de terre) et la montre fièrement.
- **Bulles de savon** : 6 bulles (`MeshBasic` `#E8F6FF`, opacité 0,35, avec reflet) qui montent avec le vent ; il les poursuit et les fait éclater d'une patte.
- **Variante hiver** (module saisons) : bonhomme de neige ; la boule grossit en roulant, les boules s'empilent, et il donne **sa carotte comme nez**.

### G. Lire (SALON_FAUTEUIL ; marinière ; lampadaire allumé le soir ; 20 fps)

- **Livre** :
  - 2 couvertures (0,24 × 0,3) ouvertes en V ;
  - **pages illustrées en `CanvasTexture`**, 4 doubles pages (soleil et maison, poisson et vagues, lune et étoiles, carotte et lapin) ;
  - le livre est **incliné de rx −0,6 pour que l'enfant voie les images**.
- **Boucle (16 s)** :
  - la tête suit les lignes (ry de +0,12 à −0,12 en 2,5 s, deux fois), les yeux aussi ;
  - une réaction qui change à chaque page : sourire et oreilles dressées / bouche en « o » / petit rire / il montre l'image du doigt ;
  - tourne la page à 12 s : plan qui pivote autour de la reliure de 0 à π en 0,7 s, compression x de 1 à 0,8 à 1, texture échangée à mi-course.
- Toutes les 6 pages, il ferme le livre, le serre contre lui et en prend un autre dans la pile.

### H. Déjeuner à la maison (mercredi, samedi, dimanche ; CUISINE_TABLE)

- **Tenue et présence** : le dimanche, nœud papillon et Papa et Maman à table. Le mercredi et le samedi, Maman.
- **Accessoires** :
  - assiette avec purée (dôme `#F5E2A8`), petits pois instanciés, rondelles de carotte ;
  - fourchette, verre d'eau opaque `#CFE9F2` avec reflet, carafe ;
  - **le dimanche** : nappe vichy rouge, bouquet, gratin doré, puis **tarte aux fraises** apportée par Maman pendant les 10 dernières minutes.
- **Boucle (26 s)** :
  - fourchette, il mâche, trois fois ;
  - il boit ;
  - il tourne la tête vers un parent, qui hoche la tête et rit ;
  - le pain passe de main en main ;
  - **tous les 3 tours, un petit pois tombe et roule ; il le ramasse et le mange**.
- **L'assiette se vide selon `p`** (le dôme passe de 1 à 0,2, les petits pois disparaissent un à un) : « il finit son assiette ».

### I. Dîner (CUISINE_TABLE ; marinière ; toute la famille ; soir)

- **Ambiance** : suspension allumée (abat-jour émissif et lumière ponctuelle chaude), fenêtre bleu nuit avec les premières étoiles.
- **Soupe orange** `#F2A65A` avec croûtons et vapeur plus dense. **Il souffle sur la cuillère** : joues ×1,2, 3 petites bouffées, la vapeur se couche.
- Pain ; yaourt pendant les 25 % finaux.
- 2 dernières minutes : **il apporte son bol à l'évier**, Papa essuie la table.

### J. Pyjama (CHAMBRE_ARMOIRE ; de la marinière au pyjama ; plafonnier allumé)

Même mécanique que C, dans l'autre sens, sur une boucle de 60 s avec remise à zéro cachée :
- il prend le pyjama plié ;
- « pouf », la marinière **part dans le panier à linge** en arc, le couvercle rebondit (« le linge sale va au panier ») ;
- même chose pour le short ;
- haut du pyjama (les oreilles ressortent d'un coup), puis pantalon en sautant à cloche-pied ;
- **bonnet de nuit** dont le pompon ballotte, chaussons roses ;
- bâillement, il prend le doudou carotte, sourire endormi dans le miroir.

### K. Se brosser les dents (SDB_LAVABO ; pyjama et bonnet). Brossage en temps réel : 2 minutes.

**Accessoires** (échelle ×1,6) :
- brosse : manche `#E86A5A`, poils blancs à pointes `#7FD0C8` ;
- tube blanc à bande sarcelle avec bouchon ;
- gobelet ;
- **sablier** : sable du haut (cône dont l'échelle diminue), filet, sable du bas (cône qui grandit), montants en bois ;
- **mousse** : 10 sphères blanches ou `#E3F4FF` autour de la bouche, qui grossissent ;
- 4 bulles transparentes qui montent.

**Boucle d'environ 2 min 30** :

| Temps | Action |
|---|---|
| 0 → 10 s | Monte sur le marchepied ; prend la brosse et le tube ; **presse le tube** (sx 0,8) et le dentifrice rayé apparaît ; grand sourire qui **montre les incisives** ; il retourne le sablier (0,5 s) |
| 10 → 130 s | **Brossage pendant 120 s, sablier visible** : 4 zones de 30 s (devant / gauche / droite / bas). Va-et-vient de ±0,045 à 4,5 Hz, la tête compense légèrement, la mousse grossit, une bulle monte toutes les 7 s, les oreilles battent la mesure (amorties), la queue frétille |
| 130 → 140 s | Rinçage : gobelet, **joues gonflées (×1,4)**, gargarisme (tête rz ±0,1), penché sur la vasque, il **recrache** (6 gouttes en arc) ; la mousse disparaît |
| 140 → 145 s | S'essuie avec la serviette rose |
| 145 → 150 s | **Grand sourire à la caméra** avec **étincelle ✦** sur les dents (échelle 0 → 1,3 → 0, un tour sur elle-même), yeux ∩ |

Un enfant peut se brosser les dents en même temps que le lapin, au rythme du sablier.

### L. Histoire et coucher (CHAMBRE_LIT ; pyjama ; Maman ou Papa selon la parité du jour, sur le fauteuil bas)

- **Le lapin** est assis contre les oreillers (marque `assis_lit`), le doudou dans les bras, la couette à la taille.
- **Le parent** lit un grand livre illustré (0,42 × 0,32 ; lune, bateau, forêt, moutons). Sa bouche bouge, il tourne une page toutes les 20 s et **montre l'image** au lapin et à la caméra.
- Le mobile d'étoiles tourne (0,1 rad/s).
- **La somnolence suit `p`** :
  - ouverture des yeux `1 − 0.6p` ;
  - intervalle de clignement de 4 s à 1,5 s, avec des clignements plus longs ;
  - bâillements de plus en plus fréquents ;
  - le corps glisse dans le lit (`rotX` de −0,15 à −0,7) ;
  - les pointes d'oreilles tombent.
- **90 dernières secondes** :
  - le parent ferme le livre et **borde le lapin** (la couette monte jusqu'au menton) ;
  - **bisou sur le front** : un cœur rose `#FF8FAB` monte et s'efface ;
  - le plafonnier s'éteint en fondu, la **veilleuse s'allume** (2 s) ;
  - le parent fait coucou et sort par la porte de coulisse ;
  - le lapin s'allonge et ferme les yeux. On enchaîne sans coupure sur « dormir ».

### M. Dormir (plan NUIT ; 12 fps)

- **Pose** :
  - allongé sur le dos, tête sur l'oreiller incliné, **visage tourné vers la caméra à environ 35°** ;
  - yeux ∪, petite bouche en ω ;
  - **oreilles étalées sur l'oreiller** (base rx −0,9, rz ±0,6) ;
  - pattes sur la couette, doudou sous le menton.
- **Respiration** : couette sy 1 → 1,05 (période 4,2 s), tête ±0,02.
- **Zzz** :
  - 3 « Z » réutilisés (`ShapeGeometry` en zigzag, `MeshBasic` blanc), un toutes les 2,4 s depuis (4,45, 3,9, −1,25) ;
  - montée de 0,7 en 3,6 s, dérive x de +0,25 avec ondulation de 0,05, échelle de 0,6 à 1,2, opacité 0 → 0,9 → 0.
- **Événements nocturnes** (un toutes les 4 à 8 min, aléatoire avec graine par nuit, sans flash) :
  - il se tourne sur le côté pour 2 à 4 min ;
  - **bulle de rêve** (3 petites sphères, puis un nuage avec une carotte, une étoile ou une balançoire, 6 s) ;
  - **étoile filante** dans la fenêtre (0,8 s) ;
  - frémissement d'oreille.
- **Ciel de fenêtre** : la lune (`CanvasTexture`, croissant avec un visage endormi) dérive de +0,3 en x sur la nuit, 5 étoiles scintillent lentement.
- **Avant l'aube** (réveil − 45 min) : le ciel rosit dans la fenêtre ; le rouge-gorge se pose à réveil − 10 min ; les oreilles frémissent plus souvent.

### N. Église (dimanche ; marinière et nœud papillon ; en famille)

- **Arrivée** (EGLISE_EXT, environ 2 min) : **la cloche se balance** (rz ±0,5, période 1,6 s, amortie sur 60 s). Le lapin lève les yeux vers elle, ses oreilles sursautent à chaque « dong ». La famille entre.
- **Pendant l'office** (EGLISE_INT / EGLISE_BANC), les états tournent par tranches :

| Durée | État | Détails |
|---|---|---|
| 4 min | Écouter | assis sur le coussin, pieds qui se balancent doucement (±0,2 à 0,5 Hz) ; Maman pose parfois une patte sur son épaule |
| 3 min | **Chanter** | debout, petit livre en main, bouche en « O » à 1,2 Hz, balancement ±0,06 ; 6 notes ♪ colorées montent |
| 4 min | Écouter | comme ci-dessus |
| 2 min | **Prier** | pattes jointes devant la poitrine, tête inclinée de 0,25, yeux ∪, oreilles basses, immobile sauf la respiration |

- **À fin − 6 min** : **allumer un lumignon**. Il va au porte-cierges avec Maman ; une nouvelle flamme naît (échelle 0 → 1, anneau lumineux) ; il la regarde, apaisé, puis revient.
- **2 dernières minutes** : sortie, la cloche sonne à nouveau.
- La lumière des vitraux pulse doucement et les cierges vacillent.

### O. Trajets et déplacements

- **Dans la maison** : par une porte de cloison si les pièces sont voisines, sinon par les portes de coulisse. Durée 3 à 5 s ; la caméra glisse pendant que le lapin bondit. Les points de passage contournent la table (par exemple (0,9, 0, 0,6)).
- **Maison → école** (environ 22 s, seulement lors d'une transition en direct) :
  1. Dans l'entrée : il prend le cartable sur la patère et le met au dos, met ses chaussures, en hiver son écharpe et son bonnet ; il fait **« au revoir » à la caméra**.
  2. La porte s'ouvre et il suit `P_ECOLE` à 1,2 u/s, caméra en suivi.
  3. En chemin : papillons, feuilles qui tombent ou neige selon la saison.
  4. Au portail, les copains font coucou, puis on passe au plan ECOLE_COUR.
- **École → maison** (au début du goûter) : trajet inverse, puis **il raccroche le cartable à la patère** et retire ses chaussures.
- **Salon ↔ jardin** : par la porte-fenêtre, environ 4 s.
- **Maison → église** (environ 20 s) : la famille traverse le jardin et le portillon, le lapin entre ses parents, **main dans la main**. La cloche se met à sonner à l'approche.
- **Objets persistants** : le cartable est sur la patère quand le lapin est à la maison et sur son dos à l'école ; le doudou reste sur le lit le jour. L'histoire reste cohérente.
- **Activité inconnue ou trou dans le planning** : il flâne au salon (regarde par la fenêtre, arrose la plante).

---

## 5. École et église : solution retenue

**Choix : un « village sur l'île », en 3D continue.** L'école et l'église sont de vrais petits bâtiments en coupe, sur la même île : l'école à gauche, l'église à droite. On les aperçoit dans le plan d'introduction WIDE_ILE. Le lapin s'y rend à pied, la caméra le suit, et toute la journée d'école se déroule sur place.

**Pourquoi ce choix** :
- Le parent veut voir le lapin faire l'action dans son environnement 3D. Une vignette 2D trahirait cette demande.
- Une maison vide pendant 8 heures serait déroutante pour l'enfant.
- Le trajet visible fait comprendre « il part / il revient ».
- Les lieux fixes (école à gauche, église à droite) se mémorisent facilement.

**Coût maîtrisé** :
- Les deux bâtiments font chacun 3 à 5 maillages fusionnés, soit environ 5 000 triangles.
- `visible = false` sur tout ce qui n'est pas dans le champ (maison quand on est à l'école, et inversement).
- Les copains et la maîtresse n'existent que dans ces scènes.

**Ce qu'on voit pendant les 8 heures** : l'emploi du temps de la section D (classe avec 4 variantes, récré avec 3 variantes, cantine, sortie). L'image change environ toutes les 5 à 20 minutes, ce qui reste vivant sans être agité.

---

## 6. Cycle jour/nuit

**Horloge « scénique » ancrée sur le planning**. C'est le choix par défaut : il garantit qu'il fait nuit au coucher, même en juin.

Notations : W = réveil, D = dîner, B = dormir.

| Moment | Quand (par défaut) | Ciel haut | Horizon | Lumière principale (couleur / intensité) | Hémisphère ciel / sol / intensité | Lampes | Étoiles |
|---|---|---|---|---|---|---|---|
| Nuit | B + 15 → W − 45 (20:45 → 06:15) | `#0E1433` | `#283062` | `#9DB4FF` / 0,6 | `#3B4A80` / `#1A1A2E` / 0,35 | 0 (veilleuse seule) | 1 |
| Aube | W − 45 → W − 10 | `#2E3470` | `#F0A7A6` | `#FFB8A0` / 1,0 | `#6A6FA8` / `#3A3040` / 0,6 | 0,4 | 0,4 |
| Lever | W − 10 → W + 30 | `#8EC5F0` | `#FFD6AE` | `#FFE2BE` / 1,8 | `#BFD9F2` / `#C8B79C` / 1,1 | 0,2 (hiver 0,5) | 0 |
| Jour | W + 30 → 15:30 | `#6FB7F2` | `#D2ECFB` | `#FFF6E6` / 2,4 | `#DDF0FF` / `#CBB89A` / 1,5 | 0 | 0 |
| Après-midi doré | 15:30 → D − 45 | `#78B6EC` | `#FFE3B3` | `#FFE1A8` / 2,1 | `#E8EEFF` / `#D2B88F` / 1,35 | 0 | 0 |
| Coucher de soleil | D − 45 → D + 15 | `#5B5FA8` | `#FF9E7A` | `#FF9A6B` / 1,4 | `#A89AD0` / `#8F6A60` / 0,9 | 0 → 1 | 0 → 0,3 |
| Soirée | D + 15 → B + 15 | `#1E2556` | `#5B4886` | `#A8B4FF` / 0,7 | `#4B5590` / `#2A2438` / 0,5 | 1 | 0,3 → 1 |

Les intensités sont pour three ≥ r155 (lumières physiquement correctes). Elles sont **à ajuster visuellement**.

- **Interpolation** : `smoothstep` entre les étapes, en couleur linéaire.
- **Lumière principale** : une seule `DirectionalLight`, **orientée depuis l'avant-haut-droite (5, 8, 6)** quelle que soit l'heure. Elle ne projette pas d'ombre ; elle doit seulement bien éclairer l'intérieur ouvert. Le soleil et la lune visibles dans le ciel sont purement décoratifs.
- **Ciel** :
  - dôme `Sphere(180, 24, 12)` en `BackSide`, `ShaderMaterial` dégradé, `fog: false`, `depthWrite: false`, **centré sur la caméra à chaque frame** ;
  - 200 étoiles (`Points`, `sizeAttenuation: false`, opacité = facteur nuit) ;
  - disques soleil et lune en billboard avec halo additif ;
  - 6 nuages (amas d'icosaèdres fusionnés) qui dérivent à 0,15 u/s et se teintent `#5A6290` la nuit.
  - Les bandeaux de décor derrière les fenêtres reçoivent les mêmes uniformes.
- **Lampes** :
  - abat-jour et plafonniers émissifs `#FFE3A3` × `lampFactor` ;
  - `M_DECOR` de chaque pièce : `emissive` `#3A2A18` × 0,5 × `lampFactor`, ce qui donne un remplissage chaud sans coût de lumière ;
  - **une seule `PointLight`** `#FFC27A` qui se déplace vers la pièce active (environ 6 cd × `lampFactor`, distance 6, decay 2) ;
  - plus une **`PointLight` de veilleuse** `#FFB870` (environ 2,5 cd, distance 3,5) en (3,25, 3,55, −1,65).
  - La nuit, toutes les autres pièces sont à `emissive` 0 : la maison est bleu sombre et la chambre baigne dans une lueur chaude.
  - Fourrure des personnages : `emissive` `#1C1A26` la nuit, pour que la silhouette reste lisible.
- **Option** (plus tard) : « ciel astronomique » à partir de la latitude de la France, borné pour qu'il fasse toujours nuit à B.
- **Saisons** (facultatif, selon le mois) :

| Saison | Détails |
|---|---|
| Printemps | fleurs roses `#F7C6D9` sur le pommier, papillons |
| Été | pommes, lucioles le soir (`Points` 12), chapeau |
| Automne | feuillage `#E8944A`/`#F2C14E`, 12 feuilles qui tombent, citrouille en octobre |
| Hiver | couches de neige sur le toit, la clôture et le sol (`#EEF3F7`), flocons (`Points` 150 qui bouclent autour de la cible), fumée de cheminée, écharpe |
| Noël (1ᵉʳ décembre → 6 janvier) | sapin au salon (3 cônes `#4E8F6E`, 12 boules instanciées, étoile émissive, guirlande qui change de couleur à **0,5 Hz au plus**), couronne sur la porte, cadeaux |

---

## 7. Petits détails vivants (budget environ 15 draw calls)

1. **Horloge de la cuisine et horloges de l'école à l'heure réelle** : relie la scène à l'horloge de l'interface.
2. **Coucou de l'entrée** : à chaque heure pleine, entre W et B, l'oiseau sort (0,6 s). Il reste muet la nuit.
3. **Rouge-gorge** (brun `#9C6B4E`, poitrail `#F08A4B`, 5 maillages) :
   - de jour, toutes les 6 à 12 min, sur le rebord de la fenêtre de la pièce active ou sur la clôture du jardin ;
   - il arrive en arc, sautille, picore trois fois, penche la tête, puis repart au bout de 20 à 40 s.
4. **Poisson rouge** : tourne dans le bocal, une bulle de temps en temps.
5. **Escargot** sur la clôture du jardin : avance de 1 cm/s et met environ 10 min pour traverser. Les enfants adorent le chercher.
6. **Petits mouvements permanents** :
   - les plantes ondulent (±0,03 rad) ;
   - le mobile tourne ;
   - le canard flotte dans le bain ;
   - les rideaux bougent en été.
7. **Fumée de cheminée** (4 bouffées réutilisées), en hiver ou le soir.
8. **Papillons et lucioles** au jardin.
9. **Ombres de contact** sous tous les personnages et le mobilier : elles donnent du volume sans ombres temps réel.

---

## 8. Budget de performance et découpage du code

- **Résolution** : `setPixelRatio(min(devicePixelRatio, 1.5))`. On baisse dynamiquement à 1,25 puis 1,0 si la moyenne des frames dépasse 30 ms.
- **Images par seconde**, régulées dans `setAnimationLoop` en sautant des frames :

| Situation | fps |
|---|---|
| Actions | 30 |
| Lecture, histoire, église | 20 |
| Nuit | 12 |
| Onglet caché | 0 |

- **Objectifs par plan** : au plus environ 120 draw calls et environ 150 000 triangles.
  - Personnages : sphères de 16 à 24 segments, tête 24×18.
  - Décor : une fusion par pièce ; tous les objets répétés en `InstancedMesh`.
- **Mémoire** :
  - tout est construit au démarrage ;
  - les particules viennent de réserves fixes (environ 40) ;
  - les vecteurs temporaires sont réutilisés ;
  - les canvas sont réutilisés avec `needsUpdate` (jamais recréés) ;
  - aucune allocation à chaque frame.
- **Modules suggérés** :
  - `palette`, `materials` (dégradé, matériaux partagés) ;
  - `characters/createCritter` ;
  - `world/house`, qui renvoie `{rooms: {id: {mesh, material, marks, plans, lightAnchor}}, doors, lamps}` ;
  - `world/island`, `world/school`, `world/church` ;
  - `sky/SkySystem` ;
  - `fx/ParticlePool` ;
  - `anim/{Pose, Clip}` ;
  - `camera/CameraRig` ;
  - `Director`, qui transforme `(maintenant, planning)` en `{activité, p, sous-phase, lieu}` et gère tenues, accessoires, clips et transitions.
- **Débogage** : un paramètre d'URL `?t=20:03&jour=dim&vitesse=60` pour prévisualiser chaque scène.

---

## 9. Risques visuels et parades

1. **Personnages de dos** au lavabo, en classe ou à l'église.
   *Parade* : lavabo sur le mur latéral avec le lapin de ¾ ; tableau et autel sur les côtés avec caméra en yaw ±20 à 30° ; tables avec les personnages derrière, face caméra ; lit perpendiculaire au mur. À vérifier scène par scène.
2. **Accessoires illisibles à 2–3 m** (brosse, cuillère, petit pois).
   *Parade* : échelle ×1,5 à ×1,8, couleurs contrastées sur le fond de la pièce, plans serrés, gestes amples et lents.
3. **Bandes du rendu toon ou aspect plat sans ombres.**
   *Parade* : dégradé à 3 tons doux, contours sur les silhouettes, ombres de contact, remplissage hémisphérique suffisant.
4. **Z-fighting** des décalcomanies (tapis, marelle, joues, ombres).
   *Parade* : décalage de 0,005 et `polygonOffset` ; near = 0,1 et far = 400.
5. **Tri des objets transparents** (bocal, vapeur, bulles, taches de vitrail).
   *Parade* : très peu de transparents ; `depthWrite: false` et `renderOrder` ; préférer l'opaque (verre d'eau peint).
6. **Ciel « vu à travers le sol »** : la caméra plonge et verrait l'herbe par les fenêtres.
   *Parade* : bandeaux de décor de fenêtre ; lune posée devant le bandeau de la chambre.
7. **Caméra qui traverse un mur ou une dalle** pendant une transition.
   *Parade* : Bézier qui recule vers l'avant ; tranches des dalles peintes en blanc, dans le style maison de poupée assumé.
8. **Interpénétrations** (cuillère dans le museau, vêtements pendant les écrasements).
   *Parade* : vêtements attachés aux mêmes nœuds que le corps ; réglage fin des clips ; on tolère les petits défauts.
9. **Nuit trop sombre sur une tablette, ou écran trop lumineux dans le salon la nuit.**
   *Parade* : émission minimale sur la fourrure ; voile DOM noir de 40 à 50 % la nuit, géré par l'interface.
10. **Décalage avec le ciel réel** (il fait jour dans la maison à 17:30 en hiver).
    *Parade* : choix assumé de l'horloge scénique ; option astronomique plus tard.
11. **Ressemblance involontaire** avec un personnage connu.
    *Parade* : respecter la liste d'interdits du §1.3 et garder les signatures (mèche, oreille pliée, marinière).
12. **Représentation religieuse**.
    *Parade* : gestes universels et sobres, pas de clergé ni de rite ; activité modifiable dans l'écran parent.
13. **Surstimulation et inconfort visuel**.
    *Parade* : mouvements de caméra lents, aucun clignotement au-dessus de 1 Hz, soirées et nuit très calmes.
14. **Fonctionnement sur plusieurs jours** (contexte WebGL perdu, onglet en veille, sauts d'heure, changement d'heure).
    *Parade* :
    - recalculer l'état depuis `Date` à chaque tick, sans minuteur cumulé ;
    - `webglcontextlost` déclenche un rechargement ;
    - au retour de visibilité, se placer directement sur l'état courant, sans cinématique si l'absence dépasse 10 s ;
    - **rechargement automatique à 03:00** pendant le sommeil (la page est en cache hors-ligne).
15. **Tablettes Android d'entrée de gamme**.
    *Parade* : pixel ratio 1,0, contour désactivé pour les personnages secondaires, 20 fps maximum ; mesure au démarrage via la durée des frames.
16. **Texte dans la scène** (ÉCOLE, tableau) **et polices hors-ligne**.
    *Parade* : privilégier les pictogrammes ; pile de polices système pour les canvas.