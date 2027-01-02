# AGENTS.md : travailler sur l'Horloge vivante

Guide pour un agent qui arrive sans contexte. Le [README](README.md) décrit l'usage et les paramètres d'URL, ce fichier dit comment modifier le projet sans le casser. En cas de désaccord entre un document et le code, le code a raison : corrige le document.

## Le projet en bref

Une page web affichée jour et nuit sur une tablette du salon, pour de jeunes enfants qui ne savent pas forcément lire. Lapinou, un petit lapin gris, vit dans une maison en 3D et **fait, dans la bonne pièce et à l'heure réelle, ce que les enfants doivent faire** : à 20:00 il se brosse les dents devant son lavabo, la nuit il dort et la maison est dans le noir.

Le critère de réussite est visuel : on doit *voir* l'action, avec les bons objets, et la comprendre sans texte. Un clip qui passe les tests mais qu'on ne reconnaît pas à l'image n'est pas terminé.

Pile : TypeScript strict, Three.js, Vite, PWA hors-ligne, Vitest et Playwright. Pas de framework d'interface, pas de serveur. Site : https://perjean.github.io/horloge-vivante/

## Règles à ne pas enfreindre

1. **Aucune donnée familiale dans le dépôt**, qui est public. Le nom choisi pour le lapin et le planning réel restent dans le `localStorage` de la tablette (clés `horloge-vivante:`). Cela vaut aussi pour les exemples, les tests et les messages de commit. Un horaire propre à la famille se règle donc dans l'écran parent, pas dans `schedule/defaults.ts`, qui ne contient qu'un planning type. Si une demande mélange les deux (« ajoute telle activité le mercredi à 18:30 »), code l'activité et demande où mettre l'horaire.
2. **Pousser sur `main` met en ligne**, sur la tablette des enfants. Ne pousse que si l'utilisateur le demande.
3. **Aucun état caché.** Ce qu'on voit se déduit de (heure, planning, avances enregistrées) par `targetAt`. Recharger la page à n'importe quelle minute doit redonner la bonne scène.
4. **Jamais de rechargement automatique une fois l'horloge démarrée** : après un rechargement, le navigateur exige un toucher pour rendre la voix. Seule exception, voulue : une mise à jour trouvée avant le premier toucher (`src/system/pwa.ts`). Le redémarrage de 03:00 reconstruit la 3D sans recharger.
5. **Aucune allocation par image** dans les `update` (pas de `new`, de tableau ni de fermeture) : la page tourne des semaines.
6. **Tout est fait en code** : pas de modèle 3D, d'image ou de son téléchargé. Le lapin est un personnage original, il ne doit ressembler à aucun lapin connu (Miffy, Judy Hopps, Pierre Lapin…).
7. **`src/core/` est pur** : ni three, ni DOM. Les dates se calculent en civil (`new Date(y, m, d, h, min)`, `addDays`), jamais avec ± 86 400 000 ms, à cause des changements d'heure.
8. **Français partout** : interface, commentaires, documentation, noms des tests, messages de commit. Les identifiants mêlent français et anglais, suis le fichier où tu es.

## Commandes

```
npm install
npx playwright install chromium   # une fois : tests e2e et scripts de capture
npm run dev                       # http://localhost:5173
npm run typecheck
npm test                          # Vitest, fuseau Europe/Paris
npm run build                     # types + dist/
npm run e2e                       # construit, sert sur le port 4173, puis teste paysage et portrait
npm run shots                     # planche des scènes clés ; exige le serveur de dev
```

- `npm run e2e` réutilise un serveur déjà ouvert sur 4173 (`reuseExistingServer`). S'il en reste un, tu testes l'ancienne version : arrête-le d'abord.
- `npm run typecheck`, `npm test` et `npm run shots` sont indépendants, lance-les en parallèle. L'e2e est le plus long (environ 2 min avec 4 workers), en rendu logiciel gourmand : lance-le seul.
- La CI (`.github/workflows/deploy.yml`) lance les tests unitaires et la construction, **pas l'e2e**. Lance-le toi-même avant une mise en ligne.

## Le chemin de l'heure jusqu'au geste

```
TimeSource → Ticker (1 Hz) → resolveAt(planning, now) → targetAt() → Director → Stage → clips
             app/Ticker      core/schedule/resolve     scene/staging  scene/Director  scene/stages  anim/clips
```

| Besoin | Où |
|---|---|
| Assemblage, touchers, boucle, redémarrage de 03:00 | `src/app/App.ts` |
| Déclaration d'une activité (mot, couleur, ancre, plan, tenue, phrase) | `src/core/activities/registry.ts`, identifiants dans `types.ts` |
| Planning par défaut, modèles et exceptions | `src/core/schedule/` |
| Où est le lapin à un instant donné | `src/scene/staging.ts` (`targetAt`) |
| Phases de la journée d'école (arrivée, classe, récré, sortie, cantine) | `src/core/schedule/schoolDay.ts`, puis la table `SCHOOL` de `staging.ts` |
| Sorties datées (voiture et pancarte) : dessins, mots, phrases | `src/core/activities/sorties.ts` ; insertion dans la journée : `timeline` dans `schedule/resolve.ts` ; décor : `src/scene/route/` |
| Passer à l'activité suivante (appui long sur la bulle, retour par le badge) | `src/core/schedule/avance.ts` (quand, annulation, stockage), `avecAvances` dans `resolve.ts` (effet sur la journée), `src/ui/AppuiLong.ts` (geste et anneau) |
| Calendrier Home Assistant | `src/core/schedule/calendrier.ts` (événement → sortie), `src/system/homeAssistant.ts` (réseau), `src/app/Calendrier.ts` (lecture toutes les 15 min, cache) |
| Étapes d'une transition (finir, coucou, ranger, marcher) | `src/core/director/machine.ts` décide, `src/scene/Director.ts` exécute |
| Programme, objets, particules, autres personnages | `src/scene/stages/<groupe>.ts`, voir le tableau suivant |
| Gestes | `src/anim/clips/<groupe>.ts`, plus `dents`, `repas` et `generic` |
| Tenues | `src/characters/outfits.ts` (dessin), `outfitAt` dans `schedule/resolve.ts` (choix), `src/core/season.ts` (bonnet et écharpe de novembre à mars) |
| Ancres et plan de la maison | `src/core/nav/layout.ts` ; école et église : `src/scene/village/layout.ts` |
| Plans de caméra | `src/scene/house/shots.ts` ; école et église : `src/scene/village/` |
| Décor et objets | `src/scene/house/rooms/`, `house/garden.ts`, `src/scene/props/` |
| Lumières, lampe du soir | `src/scene/World.ts` (`KEY_LAMP_ROOMS`), `src/scene/env/`, `src/core/sky.ts` |
| Interface enfants, écran parent | `src/ui/`, `src/ui/parent/` |
| Voix et carillon | `src/audio/announcer.ts` (quand, et à quel volume), `phrases.fr.ts` et `registry.ts` (textes), `voice.ts`, `chime.ts` |

Les noms des groupes sont trompeurs, voici ce qu'ils contiennent :

| Groupe | Activités |
|---|---|
| `chambre` | réveil, habiller, pyjama, histoire, dormir, sieste |
| `bain` | bain |
| `cuisine` | petit-déj, goûter, déjeuner, dîner, **et les dents** (clips dans `clips/dents.ts`) |
| `jeux` | jouer, lire, temps libre, **et jouer dehors** (tout le jardin) |
| `dehors` | école, cantine, église. **Pas le jardin** |
| `sortie` | la voiture : au volant, arrêt, nuit |

Repère : y vers le haut, façade ouverte vers +z (côté caméra), 1 unité ≈ la hauteur du lapin. Étage à y = 2,8.

À lire selon la tâche : [docs/api-animation.md](docs/api-animation.md) avant tout travail sur un geste ou une scène (signes des rotations, format d'un clip) ; [docs/tablette.md](docs/tablette.md) pour l'installation. Les quatre `docs/conception*.md` (environ 3 000 lignes) sont les plans **d'origine** : cherche dedans avec grep, ne les lis pas en entier, et vérifie dans le code que ce qu'ils décrivent existe.

## Voir ce qu'on fait

C'est l'étape la plus importante de ce projet. Serveur de dev lancé :

```
# une image
node scripts/shot.mjs "http://localhost:5173/?test=1&snap=1&at=2027-01-11T20:05" shots/dents.png

# un geste entier : 12 images, une toutes les 2 s, cadrées sur le lapin, sur une seule planche légendée
node scripts/film.mjs "http://localhost:5173/?test=1&snap=1&at=2027-01-11T19:10" shots/film/diner.png 12 2000 1

# le même en portrait, image entière
node scripts/film.mjs "<url>" shots/film/diner-p.png 12 2000 0 820x1180

# toucher le lapin au bout de 5 s (bash ; en PowerShell : $env:TOUCHE=5000 avant)
TOUCHE=5000 node scripts/film.mjs "<url>" shots/film/touche.png 12 1000 1
```

Puis **ouvre l'image et regarde-la**. `shots/` est ignoré par git.

- Dates repères : lundi 2027-01-11 (école), mercredi 2027-01-13 (maison), dimanche 2027-01-17 (église, repas en famille).
- `&stageFrom=<nom de clip>` commence les repas, les dents et les jeux par ce geste (serveur de dev seulement).
- **`&snap=1` supprime les trajets** : parfait pour une scène, trompeur pour une transition. Pour voir le lapin finir, faire coucou et marcher, retire-le et pars quelques secondes avant l'heure : `?test=1&at=2027-01-11T07:14:57`.
- **Juge un geste sur un film, pas sur une image** : avec `snap=1`, le programme part du début, et une capture prise trop tôt ne montre que la préparation (pour les dents, le brossage commence vers 12 s).
- **Suivre tout un créneau** (assiette qui se vide, tour du jardin) : ajoute `&speed=60`, soit une minute par seconde. Seule l'horloge accélère, pas les gestes : un geste de fin de créneau est donc coupé. Pour le rangement des jouets (30 s, à partir de 95 % du créneau), reste à vitesse normale et pars juste avant : `&at=2027-01-11T17:56:55`. `&freeze=1` arrête l'heure, l'animation continue.
- `&sortie=<genre>,<départ>,<retour>[,<mot>]` simule une sortie, par exemple `&sortie=docteur,2027-01-11T14:00,2027-01-11T16:00`. Les genres sont dans `GENRES_SORTIE`. `&activity=sortie` seul n'a ni genre ni dates.
- `parent-dev.html?tab=planning&view=sorties&exc=1&cal=1` montre la vue « Sorties » avec des données factices.
- `&activity=<id>` force une activité, mais le badge et la bulle suivent toujours l'heure.
- `?dev=rig&view=front&winter=1` montre le lapin seul. Sans `view`, `pose`, `clip`, `outfit`, `who` ou `eyes`, on obtient la planche-contact (options en tête de `src/debug/RigShowcase.ts`).
- `window.__horloge.getState()` donne l'activité, l'ancre, la pièce, le clip et le nombre de triangles et de draw calls.
- Trois films à la fois au maximum : le rendu est logiciel. Ses avertissements WebGL « GPU stall » sont sans conséquence.

À vérifier sur l'image : le geste se reconnaît, l'objet est bien dans la patte, rien ne traverse rien, le lapin n'est caché ni par l'horloge (bas gauche) ni par la bulle (bas droite), et **le portrait comme le paysage** sont bien cadrés.

**Sur la vraie tablette** : l'horloge y tourne depuis plusieurs semaines et tout y fonctionne très bien à l'usage (retour de l'utilisateur, 2027-01-01). Aucune mesure chiffrée n'existe (images par seconde, température), et le bain, la sieste et le bonnet d'hiver, mis en ligne ce jour-là, n'ont pas encore ce recul. Les captures viennent d'un rendu logiciel sur PC et ne prouvent rien sur la performance : après un ajout lourd en 3D, demande un essai sur la tablette.

## Recettes

**Modifier un geste** : le clip est dans `src/anim/clips/<groupe>.ts`, son enchaînement dans `src/scene/stages/<groupe>.ts`. Film avant, modification, film après.

**Ajouter une activité** :
1. l'identifiant dans `ACTIVITY_IDS` (`core/activities/types.ts`). Il est enregistré sur la tablette : ne renomme jamais un identifiant existant ;
2. sa fiche dans `registry.ts` ;
3. son picto dans `src/ui/icons.ts`, un dessin unique (testé) ;
4. au besoin une ancre dans `nav/layout.ts` et un plan dans `house/shots.ts` (le nom de l'ancre n'est pas vérifié, voir les pièges) ;
5. ses clips, puis sa mise en scène dans la table `STAGES_*` du groupe. Sans mise en scène, il joue le repos de la posture de l'ancre (debout, assis, endormi), sans erreur ;
6. si elle figure dans le planning par défaut, un cas dans `CASES` de `tests/e2e/horloge.spec.ts` et un horaire dans `scripts/shots.mjs`. Sinon, un cas dans `OPTIONS` du même fichier, et filme-la avec `&activity=<id>` : ne l'ajoute pas à `defaults.ts` juste pour la tester.

**Ajouter un genre de sortie** : `GENRES_SORTIE` et `FICHES` (`core/activities/sorties.ts`), le picto `sortie_<genre>` (`ui/icons.ts`), et au besoin des mots-clés dans `REGLES` (`core/schedule/calendrier.ts`). Rien à faire en 3D : la pancarte reprend le picto. Le genre est enregistré sur la tablette, ne le renomme jamais.

**Faire autre chose pendant une partie d'un créneau** (une phase d'école, un coin du jardin, les cierges) : ce n'est pas une nouvelle activité. Choisis la phase selon l'heure, dans `schoolDay.ts` pour l'école ou dans `targetAt` ailleurs, donne-lui une **ancre différente** (voir `Target.key` dans les pièges), puis choisis sa mise en scène dans la table `STAGES_*`. Complète `MOMENTS` dans le test du groupe.

**Ajouter un objet**, dans la maison ou le jardin : son modèle dans `props/models.ts`, son entrée dans `BUILDERS` **et** dans `PROP_HOMES` (`props/PropLibrary.ts`). La prise en main dépend du groupe :
- chambre : `props: [{ name, socket }]` dans le clip ;
- repas et dents : la classe `Carry` de `stages/cuisine.ts`. Un test interdit `props` dans les clips de `clips/cuisine.ts` ;
- jeux et jardin : `rt.props.attach` dans `stages/jeux.ts` ;
- école et église : pas dans cette bibliothèque. Les objets y sont fabriqués dans `stages/dehors.ts` (modèle à suivre : `makePencil`). Les autres personnages n'ont pas non plus accès aux objets de la maison.

**Changer ou ajouter une tenue** : `SLOT_OUTFIT_IDS` (`core/activities/types.ts`) et `looksFor` (`characters/outfits.ts`). `outfitAt` garde la dernière tenue fixée par un créneau ou une activité : `keep` ne veut pas dire « tenue de base ». Une tenue qui ne dure que son propre créneau, comme `bain` (sans habits), va seulement dans `OUTFIT_IDS` et demande une exception dans `outfitAt`, et une autre dans `targetAt` pour `&activity=`.

Un accessoire qui dépend de l'heure ou du mois suit le chemin du cartable (`backpack`) et du bonnet d'hiver (`winter`) : `Target` (`staging.ts`), puis les trois `setOutfit` du lapin dans le Director (`snapTo`, `enter`, `stepOutfit`). Dans `enter`, ajoute-le **aussi à la condition `if`** qui précède l'appel, sinon il n'apparaît qu'en placement direct. Pour qu'il soit mis avant le trajet et non à l'arrivée, ajoute-le à `Situation` et aux étapes de `planTransition` dans `director/machine.ts`. `setOutfit` remet à zéro tout accessoire non cité : une mise en scène qui rhabille un autre personnage doit donc lui repasser son `winter` (voir `courStage`).

**Recadrer un plan** : dans `house/shots.ts`, `w × h` est le rectangle qui doit tenir dans la zone laissée libre par l'interface. En portrait c'est presque toujours `w` qui limite : quelqu'un de coupé sur les côtés demande un `w` plus grand. Vérifie qui d'autre utilise ce plan.

**Ajouter un réglage parent** : `Config` (`schedule/types.ts`), `defaultConfig` (`defaults.ts`), l'onglet (`ui/parent/tabs/settingsTabs.ts`) **et `parseConfig` (`validate.ts`)**, qui recopie les champs un à un : un champ oublié là disparaît au rechargement, sans message.

**Changer un volume ou une annonce** : `announcer.ts` calcule le volume à trois endroits, `decide()` (annonces et rappels), `react()` (touchers) et `welcome()` (démarrage). Un iPad peut ignorer le volume de la voix, seul le carillon est alors réglable : dis-le.

**Modifier le planning par défaut** (`schedule/defaults.ts`) : le modèle `maison` sert le mercredi **et** le samedi, et `vacances` reprend ses créneaux. C'est sans effet sur une tablette où l'écran parent a déjà enregistré quoi que ce soit, même le volume : la configuration est écrite entière et reste prioritaire. Pour y faire arriver le changement, le parent choisit « Rétablir l'original » sur le modèle de journée (ses propres modifications de ce modèle sont perdues) ou ajoute le créneau à la main, puis enregistre.

**Enquêter sur un problème vu sur la tablette** : sa configuration n'est pas dans le dépôt, commence par demander ce qui y est réglé. Dans l'onglet Planning, les modifications restent un **brouillon** jusqu'à « Enregistrer », périodes de vacances comprises. Seul « Aujourd'hui pas d'école » est immédiat. « Il part à l'école pendant les vacances » vient donc sans doute d'une période absente ou non enregistrée. L'onglet Diagnostic montre le journal, l'onglet Sauvegarde exporte la configuration en JSON (à ne jamais committer). `?parent=1` ouvre l'écran parent en local.

**Mettre en ligne**, seulement à la demande de l'utilisateur : types, tests unitaires, e2e, planche relue, commit, `git push origin main`, puis `gh run list -R PerJean/horloge-vivante --limit 1` et `gh run watch <id> -R PerJean/horloge-vivante --exit-status`. Vérifie ensuite une scène **nouvelle** sur le site, pas seulement un code 200. La tablette prend la version au prochain démarrage à froid, ou par le bouton de l'écran parent.

## Pièges connus

- **Une sortie n'est pas un créneau** : elle est datée, rangée dans `planning.sorties`, et `validate.ts` la refuse dans un modèle de journée. Passe par `resolveAt` ou `timeline` : `occurrencesOfDay` ne les connaît pas.
- **L'horloge suit `suivi`, pas `cfg`** (`App.ts`) : les sorties du calendrier s'y ajoutent sans être enregistrées. L'adresse et la clé de Home Assistant ont leur propre entrée du `localStorage`, pour ne jamais partir dans une sauvegarde exportée. Ne les écris ni dans `Config`, ni dans le journal.
- **Une avance n'est pas un changement de planning** : elle vit dans `suivi.planning.avances` et dans sa propre entrée du `localStorage`, jamais dans `Config`. Elle reste notée après l'heure prévue, sinon le créneau changerait de début et serait annoncé une seconde fois. Passe par `resolveAt` ou `timeline`, `occurrencesOfDay` ne la connaît pas.
- Un créneau s'écrit `{ t: '20:00', a: 'dents' }`, pas `at` / `activity`.
- **`Target.key` vaut `activité|ancre`** (plus l'identifiant de la sortie, pendant une sortie), rien d'autre. Changer le plan, la phase ou la mise en scène en cours de créneau sans changer l'ancre ne produit rien sur la tablette, alors que tout paraît juste avec `snap=1`. Donne une autre ancre, ou ajoute l'élément à la clé.
- **Un nom d'ancre ou de plan mal écrit ne provoque aucune erreur à l'exécution.** Ancre inconnue : le lapin s'assoit sur le tapis du salon (`anchorOrHome`), et seuls les tests qui couvrent cette activité le voient. Plan inconnu : la caméra ne se place pas (un test de `director-runtime.test.ts` vérifie les plans du registre et ceux d'une semaine du planning par défaut). Contrôle `getState().world.room` et `.shot` (`null` = plan inconnu) ; `.anchor` répète le nom demandé, même faux.
- Le `plan` du registre est remplacé dans `targetAt` pour le petit-déj, le goûter, le déjeuner hors dimanche, le jardin, l'école, la cantine et les cierges. L'`ancre` l'est aussi pour les quatre derniers. Toute activité de zone `ecole` reçoit l'ancre, le plan et la pièce de sa phase. Si ton changement n'a aucun effet, regarde là.
- Ce qu'un `enter` ou un `update` change dans le décor, `exit` doit le remettre en place. Il est aussi appelé lors d'un placement direct ou d'un saut d'heure, **mais pas** quand la 3D est reconstruite (03:00, contexte WebGL perdu). Un maillage peut être gardé dans une variable de module, à condition que `enter` le raccroche à la scène reçue dans `rt` et remette son état à zéro.
- Toucher le lapin interrompt le clip, puis `resumeAfterLaugh` le reprend au même instant. Une mise en scène qui suit le temps du clip doit supporter cette coupure : teste avec `TOUCHE`.
- Une ancre entourée d'un rebord (la baignoire) a besoin de `leap`, la hauteur du saut, dans `nav/layout.ts` : les petits bonds ordinaires (0,13 u au plus) feraient traverser la paroi.
- Les clips génériques sont pensés debout : utilise `onPosture(clip, 'sit')` ou `once(clip, 'sit')` pour un lapin assis.
- Un nom d'objet mal écrit laisse la patte **vide**, sans erreur. Cinq noms seulement ont un objet factice de secours (`anim/fallbackProps.ts`).
- Lampe du soir trop proche = personnages brûlés. Après un réglage, revois 19:15 (dîner), 19:50 et 20:05. La salle de bain en est exclue exprès.
- Deux surfaces au même endroit scintillent : laisse au moins 2 cm.
- Les budgets de triangles et de maillages sont testés pour les personnages et le village seulement. S'ils cassent, simplifie ou fusionne la géométrie, ne relève pas la limite. Pour la maison, le jardin et les objets, compare `getState().stats` avant et après.
- **La navigation dans la maison est peu testée** : quelques trajets sont vérifiés à l'arrivée, mais aucun test ne voit un meuble traversé. Après avoir bougé une ancre, un meuble, un nœud ou `ROOM_BOUNDS`, filme un trajet sans `snap` qui passe par là.

## Déclaré mais pas branché

Ne t'y fie pas, et ne le présente pas comme existant :

- **Jours fériés et vacances scolaires** : inconnus, et laissés de côté s'ils viennent du calendrier. Les parents saisissent une période ou « Aujourd'hui pas d'école » dans l'écran parent.
- **Bain et sieste** : animés, mais absents du planning par défaut, donc invisibles tant que les parents ne les ajoutent pas dans l'onglet Planning. Pour les voir : `&activity=bain` ou `&activity=sieste`.
- **Chapeau de paille** : dessiné dans `outfits.ts`, jamais activé par la scène. `Target.month` existe mais ne sert à rien. Décor de saison : le sapin du salon, en décembre et jusqu'au 6 janvier, et rien d'autre. Le jardin reste vert en janvier, sans neige ni météo.
- **`variante`** dans un créneau : conservée, mais ignorée. Le repas en famille du midi dépend du dimanche (`target.dow === 0`).
- **`planning.json`** : `loadConfig` sait le lire, mais `App.ts` ne le lui passe jamais.

Quand l'un de ces points change, mets cette liste à jour dans le même commit.

## Terminé quand

1. types et tests unitaires passent ;
2. les scènes touchées ont été filmées et regardées, en paysage et en portrait ;
3. l'e2e passe si la cible, le Director, l'interface ou la PWA ont changé, et toujours avant une mise en ligne ;
4. le compte rendu dit ce qui n'a pas été vérifié.
