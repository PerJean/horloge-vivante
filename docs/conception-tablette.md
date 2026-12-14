# Conception : tablette, interface enfants, PWA & déploiement

# Horloge vivante : tout ce qui entoure la scène 3D (spécification)

Rien n'a été créé ni installé. Les versions et la compatibilité ont été vérifiées le 14/12/2026 (npm view et recherche web).

## 0. Les décisions clés

| Sujet | Décision |
|---|---|
| Pile technique | Vite 8.4.3, vanilla TypeScript (typescript 7.0.2, utilisé seulement pour vérifier les types), three 0.187.0 (équipe 3D), vite-plugin-pwa 2.0.0 (Workbox 7.4.1, Node ≥ 20.19), @fontsource/fredoka 5.3.1. Pas de framework d'interface. |
| Horloge | En SVG. Cadran de 12 h, avec un anneau d'activités qui couvre la fenêtre glissante [maintenant − 1 h, maintenant + 11 h]. |
| Pictogrammes | 16 SVG dessinés à la main dans le code, intégrés directement dans la page. Aucun emoji. |
| Son | Le carillon est calculé une seule fois au démarrage (OfflineAudioContext, puis fichier WAV en mémoire) et joué par un élément `<audio>`. On n'utilise pas d'AudioContext en direct, à cause du bug WebKit 291892 sur iPad. La voix passe par `speechSynthesis` en fr-FR. |
| Recharger la page coupe la voix | Après un rechargement, Chrome et Safari refusent de parler tant qu'on n'a pas touché l'écran. Donc pas de rechargement automatique pendant que l'horloge tourne. La « sécurité nocturne » est un redémarrage doux dans la page (on reconstruit le monde 3D). Les mises à jour s'appliquent au prochain démarrage, ou en un toucher dans l'écran parent. C'est un écart volontaire avec « mise à jour automatique silencieuse » et « rechargement nocturne » (§5.4). |
| Écran allumé | La vraie garantie, ce sont les réglages de la tablette (iPad : Verrouillage automatique « Jamais »). Le Wake Lock n'est qu'une ceinture de sécurité en plus. |
| Hébergement | GitHub Pages via Actions, avec `base: './'`. Netlify reste une alternative. |

## 1. Mise en page tablette

### 1.1 Calques (z-index)

0. `<canvas>` 3D, plein écran (`position:fixed; inset:0; width:100vw; height:100dvh`).
1. `.hud` : `pointer-events:none`, sauf sur l'horloge, la bulle et le badge. On y applique le léger décalage anti-marquage (§8.4).
2. `.night-dim` : voile noir réglable, `pointer-events:none`. Il assombrit aussi le HUD.
3. `.start-overlay`, l'écran « Touchez pour commencer ».
4. `.parent-panel`, puis les petits messages temporaires.

Interdits par-dessus le WebGL : `backdrop-filter`, `filter:blur`, les ombres animées. On utilise des fonds pleins semi-opaques. Toutes les animations se limitent à `transform` et `opacity`.

### 1.2 Variables CSS

```css
:root{
  --ink:#3A3A4A; --cream:#FFF9F0; --paper:#FFF; --muted:#8A8295; --track:#EFE6D8;
  --night-surface:#1E2547; --night-ink:#DDE3FF;
  --m:max(16px,2.5vmin);
  --top:max(24px,env(safe-area-inset-top));   /* bug iOS 26.1+ : inset parfois 0 sous la barre d'état */
  --clock:clamp(200px,40vmin,380px);
  --bubble-w:clamp(240px,38vmin,380px);
  --badge-h:clamp(56px,9vmin,88px);
  --r:28px; --shadow:0 6px 0 rgba(58,58,74,.14);
}
@media (orientation:portrait){:root{
  --clock:clamp(200px,44vmin,400px);
  --bubble-w:clamp(220px,calc(100vw - var(--clock) - 3*var(--m)),400px);}}
```

Surfaces du HUD : fond `--cream` à 92 %, bordure blanche de 3 px, `border-radius:var(--r)`, ombre `--shadow`, texte `--ink`.

### 1.3 Positions

**Paysage** (référence iPad 1180×820, Android 1280×800) :
- **Horloge** en bas à gauche : `left:calc(var(--m) + env(safe-area-inset-left)); bottom:calc(var(--m) + env(safe-area-inset-bottom))`, de taille `--clock` (environ 328 px sur iPad).
- **Bulle « Ensuite »** en bas à droite, mêmes marges, largeur `--bubble-w`, bas aligné sur celui de l'horloge.
- **Badge « Maintenant »** en haut au centre : `top:calc(var(--top) + 8px)`, hauteur `--badge-h`.
- **Zone d'accès parent** en haut à droite : 96×96 px, invisible.

**Portrait** (820×1180) : l'horloge et la bulle partagent la bande du bas, le badge reste en haut. La bande du bas occupe environ 30 % de la hauteur.

Pour les écrans avec `vmin < 500px` (téléphones, hors cible) : on masque le badge et on réduit la bulle à pictogramme + jauge.

### 1.4 Contrat avec la scène 3D sur la zone libre

`hud.getLayout()` renvoie `{clock:DOMRect, bubble:DOMRect, badge:DOMRect, focus:{x,y}, freeRect:DOMRect}` et émet `ui:layout` à chaque `resize` ou changement d'orientation.

- Point de cadrage du lapin conseillé : en paysage (50 % vw, 45 % vh) ; en portrait (50 % vw, 38 % vh).
- `freeRect` = de sous le badge jusqu'au-dessus de l'horloge.
- La 3D cadre avec `camera.setViewOffset` ou en décalant la cible de la caméra.

### 1.5 Horloge SVG

`viewBox="0 0 200 200"`, centre (100,100). Pourquoi du SVG : rendu net à toutes les densités, mises à jour rares, rotation des aiguilles par un simple `transform`.

**Dessin du cadran :**
- Lunette : cercle r=98, fond `--cream`, contour #E9DCC8 de 4.
- Anneau d'activités : couronne entre r=74 et r=96. Un `<path>` par secteur, séparés par un trait `--cream` de 1,5.
  - La dernière heure écoulée est à 35 % d'opacité.
  - Un blanc de 2° marque la limite de la fenêtre, au niveau de maintenant − 1 h.
- Pictogramme sur l'anneau : seulement si le secteur fait au moins 30 min (15°). Il fait 16 unités, sur un disque blanc r=10, placé à r=85 au milieu du secteur, et reste droit (pas de rotation).
- Face : disque r=74 blanc.
  - 12 traits horaires entre r=66 et r=72, épaisseur 2,5, bouts arrondis, couleur `--ink`.
  - 48 points de minutes r=0,9, à r=70, couleur #B9B0A3.
- Chiffres 1 à 12 : à r=56, Fredoka 600, taille 15 (17 pour 12, 3, 6 et 9), centrés, `--ink`.
- Repère « maintenant » : trait `--ink` de 2,5 entre r=74 et r=98, dans l'angle de l'aiguille des heures. Il montre où l'on se trouve sur l'anneau.

**Aiguilles :**
- Heures : longueur 40, largeur 7, arrondie, `--ink`.
- Minutes : longueur 62, largeur 4,5, `--ink`, avec un bout « carotte » #FF8A3D de 10 unités.
- Cache central : r=6, blanc (pompon), contour `--ink` de 2.

**Heure numérique** (option, activée par défaut) : « 19:42 », Fredoka 500, taille 11, à (100,132), couleur `--muted`.

**Calculs :**
- `angle(t) = ((h%12)*60 + min + s/60)/720*360`, 0° à midi, sens horaire.
- Secteur [a,b] limité à la fenêtre ; balayage `(b−a)/720 min × 360°`, plafonné à 358° (cas de la nuit du changement d'heure).
- Les aiguilles sont mises à jour toutes les 10 s, sans transition CSS (pour éviter la boucle à 360°).
- Les secteurs sont reconstruits chaque minute (moins de 20 tracés).
- Deux entrées consécutives de la même activité sont fusionnées.

**Option « minutes pour apprendre »** (désactivée par défaut) : 5, 10… 55 en taille 6,5 à r=89. Dans ce cas, les pictogrammes de l'anneau sont masqués.

### 1.6 Bulle « Ensuite » (bulle de pensée du lapin)

```
  o  .                                   <- 2 petits ronds (14 px, 8 px) vers le centre de l'écran
┌──────────────────────────────────────┐
│ [→]  [PICTO 30 % largeur]   Dîner     │  mot : clamp(24px,4.6vmin,42px) Fredoka 600
│                            dans 20 min│  0,5 × la taille du mot, --muted (pour les parents)
│ [████████████░░░░░░░░░░(lapin)]       │
└──────────────────────────────────────┘
```

**Jauge :**
- Piste de hauteur `clamp(14px,2.4vmin,24px)`, couleur `--track`, arrondie.
- Remplissage `transform:scaleX(p)` à la couleur de l'activité suivante, avec `p = (now − début courant)/(début suivant − début courant)`, calculé sur des `Date` absolues.
- Une petite tête de lapin SVG (1,6 × la hauteur de piste) avance avec `translateX`.
- Mise à jour toutes les 10 s.
- Pendant les 5 dernières minutes : pulsation d'opacité 1 ↔ 0,7 sur 1,6 s.

**Texte du temps restant :** « dans 20 min », « dans 1 h 15 », « maintenant ! ».

**La nuit :** l'activité suivante est le Réveil (soleil), et la jauge mesure la nuit. Ça fait office de veilleuse « pas encore l'heure de se lever ».

### 1.7 Badge « Maintenant »

- Pilule avec pictogramme (0,7 × hauteur) et mot (0,45 × hauteur, Fredoka 600).
- Fond mêlant la couleur de l'activité à 25 % et `--cream`, bordure de 4 px à la couleur de l'activité.
- Au changement d'activité : animation scale 1 → 1,15 → 1 en 600 ms, puis fondu du pictogramme.

### 1.8 Mode nuit (de « dormir » au « réveil »)

- Surfaces `--night-surface` à 85 %, texte `--night-ink`.
- Couleurs de l'anneau saturées à 55 %, HUD à 60 % d'opacité.
- `.night-dim` : 40 % par défaut, réglable de 0 à 80 %.

### 1.9 Police

- `@fontsource/fredoka`, avec seulement `latin-500.css` et `latin-600.css` (contiennent é è ê à ç î ô û ù ë ï œ).
- Le paquet est intégré au build : pas de CDN.
- `document.fonts.load('600 16px Fredoka')` est attendu avant d'afficher le HUD.
- Fredoka est sous licence OFL. Si l'on veut plus d'aide à la lecture (a et g à une seule boucle), on peut prendre @fontsource/andika 5.3.1 pour les mots, mais elle est moins ronde.

### 1.10 Anti-gestes (enfants)

```css
*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
html,body{overscroll-behavior:none;touch-action:manipulation;color-scheme:light}
canvas{touch-action:none}
.parent-panel *{user-select:text}  /* champs éditables */
```

En plus : `gesturestart` et `dblclick` reçoivent `preventDefault`, ainsi que `contextmenu` (sauf dans le panneau parent).

## 2. Pictogrammes

**Choix : des SVG maison**, dans `ui/icons.ts`, sous forme de chaînes. Format : `viewBox 0 0 64 64`, contour `--ink` de 3,5, `stroke-linejoin/linecap:round`, aplats couleur d'activité + blanc + un accent. Aucun texte.

Ils doivent rester lisibles à 24 px. Fonction : `iconSvg(id,{size,night})`.

**Pourquoi pas d'emoji :**
- rendu différent entre Apple et Noto/Samsung ;
- couleurs impossibles à accorder à la palette ;
- glyphes récents absents des vieux Android (🪥 date d'Unicode 13) ;
- style incohérent avec le lapin.

| id | Mot | Couleur | Pictogramme |
|---|---|---|---|
| reveil | Réveil | #FFD45C | demi-soleil levant sur l'horizon, 5 rayons |
| petit_dej | Petit-déj | #FFB45E | bol, cuillère, 2 volutes de vapeur |
| habiller | S'habiller | #FF8FB1 | tee-shirt avec une poche |
| ecole | École | #EE6C6C | cartable (rabat, 2 boucles) |
| cantine | Cantine | #F59D9D | plateau, assiette, fourchette |
| gouter | Goûter | #FFCF8A | pomme avec feuille et biscuit rond |
| jouer | Jouer | #6CCB5F | ballon et cube |
| dehors | Dehors | #3FAF7A | arbre rond, herbe, petit soleil |
| lire | Lire | #45C4B0 | livre ouvert |
| dejeuner | Déjeuner | #FF9248 | assiette, fourchette, couteau, petit soleil en coin |
| diner | Dîner | #E8743B | même assiette, petite lune en coin |
| pyjama | Pyjama | #9AA8FF | haut à boutons avec étoiles |
| dents | Dents | #6EC6FF | brosse inclinée, dentifrice, dent |
| histoire | Histoire | #B892E8 | livre fermé, croissant de lune |
| dormir | Dodo | #2E3A73 (texte blanc) | croissant de lune et « z » tracés |
| eglise | Église | #D9A441 | chapelle, clocher, cloche, petite croix |

Icônes d'interface : flèche « ensuite », haut-parleur, haut-parleur barré, main qui touche, tête de lapin (curseur de jauge et icône de l'app).

## 3. Voix et son

### 3.1 Déverrouillage (« Touchez pour commencer »)

L'écran d'accueil est **non bloquant** : la scène et l'horloge tournent derrière, sous un voile `rgba(30,37,71,.45)`.
- Gros bouton rond de 160 px (oreilles de lapin et main), texte « Touchez pour commencer » en 28 px.
- Sans toucher au bout de 10 min, il se réduit à un badge discret (haut-parleur barré qui pulse).

Dans le gestionnaire du toucher, **tout est lancé de façon synchrone** :
1. `chimeAudio.play()` : carillon audible (c'est le vrai déverrouillage de l'élément `<audio>`).
2. `speechSynthesis.cancel(); speak("Bonjour ! Je suis {nom}. Maintenant, c'est l'heure de : {mot}.")`.
3. `navigator.wakeLock?.request('screen')`.
4. Si l'app n'est pas en plein écran autonome : `document.documentElement.requestFullscreen?.()` (onglet Android, ou onglet iPad où l'API Fullscreen existe).
5. `navigator.storage?.persist?.()`.

Ensuite, **chaque toucher** relance une mini-procédure : Wake Lock si perdu, voix si marquée bloquée. La fermeture du panneau parent compte comme un toucher.

### 3.2 Carillon

Généré au démarrage par OfflineAudioContext (qui n'a pas besoin d'action de l'utilisateur), puis encodé en WAV 22 050 Hz mono 16 bits (environ 80 Ko), puis transformé en URL `blob:`. Un seul élément `<audio>` sert à tout ; on change sa `src`.

- **Annonce** : deux notes, Mi5 (659 Hz) à t=0 puis Do5 (523 Hz) à t=0,35 s. Chaque note = `sin(f) + 0,35·sin(2f) + 0,1·sin(3f)`, attaque de 8 ms, déclin `exp(−t/0,45)`, crête 0,5. Durée totale 1,8 s.
- **Rappel** : une seule note La5 (880 Hz), à 70 % du niveau.

Le **volume est intégré dans le WAV**, qu'on regénère quand le curseur bouge : iOS ignore `HTMLMediaElement.volume`.

On ne règle pas `navigator.audioSession.type`, car les valeurs « transient » rendent le son muet (bug WebKit 264473). Si le son est coupé en mode silencieux, on teste « playback ».

### 3.3 Choix de la voix (`audio/voice.ts`)

**Chargement :** `getVoices()` immédiatement, puis sur `voiceschanged`, puis de nouveaux essais à 250 ms, 1 s et 3 s (iOS n'émet pas toujours l'événement).

**Filtre :** `/^fr([-_]|$)/i` (Android utilise parfois `fr_FR`).

**Score :**
- +100 pour fr-FR
- +50 si `localService` (les voix « réseau » Android échouent hors-ligne)
- +30 si /premium|enhanced|natural/
- +20 si /Thomas|Amélie|Audrey|Aurélie|Marie|Google|Hortense|Julie|Denise/
- −40 pour les voix « fantaisie » Eloquence (/eloquence|Jacques|Grandpa|Grandma|Rocko|Shelley|Sandy|Reed|Flo|Eddy/)

Le parent peut forcer une voix (liste + « Tester »).

**Paramètres :** `lang = voice.lang ?? 'fr-FR'`, `rate 0.9`, `pitch 1.05`, `volume` selon le réglage. iOS peut ignorer ce volume : c'est le volume système qui compte, conseiller environ 40 %.

**File d'attente :**
- Une seule phrase à la fois.
- Avant chaque phrase : `cancel()` puis attente de 50 ms.
- On garde une référence à l'énoncé, sinon `onend` se perd dans Chrome.
- Surveillance : au bout de 15 s, `cancel()`.
- Erreur `not-allowed` : la voix est marquée bloquée et le badge « touchez-moi » s'affiche.
- Erreur `network` ou `synthesis-failed` : carillon seul, et l'incident est noté dans le journal.

**Repli :**
- Aucune voix fr après 3 s : mode « carillon seul ». On ne fait **jamais** lire du français par une voix anglaise.
- Le Diagnostic affiche alors les étapes d'installation :
  - iPad : Réglages > Accessibilité > Contenu énoncé > Voix > Français. Attention, les voix téléchargées ne sont pas toujours exposées au web.
  - Android : Réglages > Synthèse vocale > Google > Installer les données vocales > Français (France), en version hors-ligne.
- En V2, optionnel : la voix d'un parent enregistrée phrase par phrase (MediaRecorder, IndexedDB). Cela demande une autorisation micro.

### 3.4 Règles d'annonce

**Au changement d'activité :** carillon d'annonce, puis 250 ms après sa fin (pour éviter qu'iOS baisse le son du carillon), la phrase.

**Rappel 5 min avant** (réglage global, activé par défaut). Conditions :
- l'activité en cours dure au moins 30 min (sinon la soirée devient bavarde) ;
- la suivante est annoncée ;
- on n'est pas dans une période de silence.

Si l'activité en cours est jouer ou dehors, la phrase commence par « On commence à ranger les jouets. »

**Silence :**
- de dormir + 1 min jusqu'au réveil (l'annonce du réveil est un réglage, activé par défaut) ;
- entrées marquées `annonce:false` (cantine, reprise de l'école à 13 h 30) ;
- pendant que le panneau parent est ouvert. À la fermeture, on annonce si le changement date de moins de 2 min.

**Changement découvert en retard** (réveil de la tablette, saut d'heure) : on annonce seulement si l'activité a commencé il y a moins de 2 min. Sinon, on bascule sans rien dire.

**Les enfants peuvent toucher** (une fois toutes les 4 s au maximum ; la nuit, à 50 % du volume) :
- l'horloge : « Il est sept heures et quart. »
- la bulle : « Ensuite : le dîner, dans vingt minutes. »
- le badge : la phrase de l'activité en cours est répétée.
- la nuit, l'horloge répond : « Chut… c'est la nuit. {nom} dort. Le réveil, c'est à sept heures. »

**Dire l'heure en français :**
- On utilise 12 h, avec « midi » et « minuit ».
- Minutes : 15 → « et quart » ; 30 → « et demie » (mais « midi/minuit et demi ») ; 45 → « {h+1} moins le quart » ; multiples de 5 au-delà de 30 → « {h+1} moins {60−m} » ; sinon « {h} heures {m} ».
- 1 h se dit « une heure ».

### 3.5 Phrases (`{nom}` vaut « Nuage » par défaut, modifiable)

| id | Annonce | Rappel 5 min (selon l'activité suivante) |
|---|---|---|
| reveil | Bonjour ! C'est l'heure de se réveiller. {nom} s'étire et ouvre les yeux. Bonne journée ! | — |
| petit_dej | C'est l'heure du petit-déjeuner. Bon appétit ! | Dans cinq minutes, on prend le petit-déjeuner. |
| habiller | C'est l'heure de s'habiller, comme {nom} ! | Dans cinq minutes, on s'habille. |
| ecole | C'est l'heure de partir à l'école. Le cartable, le manteau… et un gros bisou ! | Dans cinq minutes, on part à l'école. |
| cantine | (muet par défaut) C'est l'heure de la cantine. | — |
| gouter | C'est l'heure du goûter ! On se lave les mains d'abord. | Dans cinq minutes, c'est le goûter. |
| jouer | C'est l'heure de jouer ! | Dans cinq minutes, on joue. |
| dehors | On va jouer dehors ! | Dans cinq minutes, on va dehors. |
| lire | C'est l'heure de lire. {nom} a choisi un livre. Et toi ? | Dans cinq minutes, c'est l'heure de lire. |
| dejeuner | À table ! C'est l'heure du déjeuner. | Dans cinq minutes, on passe à table. |
| diner | À table ! C'est l'heure du dîner. | Dans cinq minutes, on passe à table. |
| pyjama | C'est l'heure de mettre son pyjama. | Dans cinq minutes, on met son pyjama. |
| dents | C'est l'heure de se brosser les dents. En haut, en bas, partout ! | Dans cinq minutes, on se brosse les dents. |
| histoire | C'est l'heure de l'histoire. On se glisse sous la couette. | Dans cinq minutes, c'est l'histoire. |
| dormir | Bonne nuit ! {nom} fait dodo. Fais de beaux rêves. | Dans cinq minutes, au lit ! |
| eglise | C'est l'heure d'aller à l'église. On met ses belles chaussures. | Dans cinq minutes, on part à l'église. |

## 4. Garder l'écran allumé

**État réel des navigateurs :**
- Le Wake Lock existe dans Safari depuis 16.4.
- Dans une app installée sur l'écran d'accueil iOS, il ne marche que depuis 18.4. C'est rapporté par firt.dev, sans note officielle d'Apple.
- Sous WebKit, `request()` peut exiger un toucher récent : le réacquérir depuis `visibilitychange` peut échouer avec `NotAllowedError` (bug 255363).
- Sous Chrome Android, il marche depuis la version 84, sans toucher nécessaire, tant que la page est visible.

```ts
let s: WakeLockSentinel|null = null;
async function keepAwake(){ if(!('wakeLock' in navigator)||document.visibilityState!=='visible'||(s&&!s.released))return;
  try{ s=await navigator.wakeLock.request('screen'); s.addEventListener('release',()=>{s=null;log('wakelock:release')}); }
  catch(e){ log('wakelock:'+(e as Error).name); armOnNextTouch(keepAwake); } }
document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'&&keepAwake());
setInterval(keepAwake,60_000);
```

On ne fait pas l'astuce de la « vidéo muette en boucle » : elle coûte du GPU et entre en conflit avec la session audio.

**Réglages à conseiller (la vraie garantie) :**

*iPad :*
- Réglages > Luminosité et affichage > Verrouillage automatique > **Jamais**.
- Accès guidé : Réglages > Accessibilité > Accès guidé.
  - Code, et « Verrouillage auto de l'écran » sur **Jamais**.
  - Lancement par triple-clic ; « Toucher » reste actif. On peut désactiver les boutons de volume.
- Une Concentration (ou Ne pas déranger) pour éviter les bannières.
- Mises à jour d'iPadOS : télécharger, mais **ne pas installer automatiquement** (sinon redémarrage la nuit et app fermée).
- Luminosité automatique : la laisser active.

*Android :*
- Options développeur (taper 7 fois sur « Numéro de build ») > **Rester activé** (en charge).
- Mise en veille de l'écran : au maximum.
- **Épinglage d'application**, avec code pour le désépingler.
- Ne pas déranger.
- Protection de la batterie (charge limitée à 80 ou 85 %).
- Chrome > Paramètres du site > Son : autorisé.
- Mises à jour système : manuelles.

## 5. PWA

### 5.1 Manifeste (via `VitePWA({manifest})`)

```json
{ "id":"horloge-vivante", "name":"Horloge vivante", "short_name":"Horloge",
  "description":"Le petit lapin qui montre la journée", "lang":"fr-FR", "dir":"ltr",
  "start_url":"./", "scope":"./", "display":"standalone", "display_override":["fullscreen","standalone"],
  "orientation":"any", "background_color":"#F6EEE3", "theme_color":"#F6EEE3",
  "categories":["kids","education","utilities"],
  "launch_handler":{"client_mode":["focus-existing","auto"]},
  "icons":[{"src":"pwa-192x192.png","sizes":"192x192","type":"image/png"},
           {"src":"pwa-512x512.png","sizes":"512x512","type":"image/png"},
           {"src":"maskable-icon-512x512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}] }
```

- iOS ne gère pas « fullscreen » et se rabat sur « standalone ». Android, lui, est en vrai plein écran.
- `id` fixe : l'identité de l'app reste stable même si `start_url` change.
- `launch_handler` évite de recharger la page (donc de perdre la voix) quand on retouche l'icône, là où c'est supporté.

### 5.2 `index.html` (en-tête)

`viewport` `width=device-width,initial-scale=1,viewport-fit=cover` ; `theme-color` ; `mobile-web-app-capable` ; `apple-mobile-web-app-capable` (ancien, sans effet de bord) ; `apple-mobile-web-app-title="Horloge"` ; `apple-mobile-web-app-status-bar-style="black-translucent"` ; `<link rel="apple-touch-icon" href="apple-touch-icon-180x180.png">` (il remplace les icônes du manifeste sur iOS) ; favicon.

CSP : `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'`. Elle garantit qu'aucun CDN n'est appelé.

**Icônes :** un `icon-source.svg` (tête de lapin gris, intérieur des oreilles rose, sur un disque crème avec graduations), passé dans `@vite-pwa/assets-generator` 2.0.0 avec le préréglage `minimal-2023`. Il produit les PNG 64/192/512, la version maskable, l'apple-touch-icon 180 et le favicon.

### 5.3 `vite.config.ts`

```ts
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(`${pkg.version}+${(process.env.GITHUB_SHA??'local').slice(0,7)}`) },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [VitePWA({
    registerType: 'prompt', injectRegister: false, manifest: {/* §5.1 */},
    includeAssets: ['apple-touch-icon-180x180.png','favicon.ico'],
    workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg,ico,webmanifest}'],
      navigateFallback: 'index.html', cleanupOutdatedCaches: true,
      maximumFileSizeToCacheInBytes: 4*1024*1024 },
    devOptions: { enabled: false } })]
});
```

- Pas de découpage paresseux du code : tout est chargé au démarrage, donc une ancienne page ne réclame jamais un fichier déjà purgé.
- Le seul accès réseau à l'exécution est la vérification de mise à jour du service worker. L'app est 100 % hors-ligne.

### 5.4 Stratégie de mise à jour (`system/pwa.ts`)

On utilise `registerSW({ onNeedRefresh, onOfflineReady, onRegisteredSW })` depuis `virtual:pwa-register`.

- `onRegisteredSW` : `registration.update()` au démarrage, puis toutes les 6 h si `navigator.onLine`.
- `onNeedRefresh` met `updateReady=true`, puis :
  - (a) si l'écran « Touchez pour commencer » n'a pas encore été touché (démarrage à froid), `updateSW(true)` tout de suite. Le rechargement est invisible et ne coûte rien.
  - (b) sinon, un point s'affiche dans l'écran parent, avec le bouton « Redémarrer avec la nouvelle version ».
  - (c) réglage optionnel « Mettre à jour la nuit » (désactivé par défaut), à 03:30. La voix exigera alors un toucher le matin.
- `onOfflineReady` : le Diagnostic affiche « Prêt hors-ligne ».

## 6. Écran parent

### 6.1 Accès

- Appui long de 3 s sur la zone de 96×96 px en haut à droite.
  - Un anneau de progression apparaît après 0,6 s.
  - L'appui est annulé sur `pointerup`, `pointercancel` ou `pointerleave`.
- Question : « Combien font 7 × 8 ? » (facteurs tirés au hasard entre 6 et 9), avec un pavé numérique à l'écran (pas de clavier système).
- Deux essais, puis 30 s de pause.
- Raccourci « P » et `?parent` en dev.
- Fermeture automatique après 5 min sans activité.
- Pendant que le panneau est ouvert, la 3D est en pause (`setAnimationLoop(null)`).

### 6.2 Onglets

**Planning**
- Pastilles Lu Ma Me Je Ve Sa Di.
- Liste triée par heure : `[heure (input time, pas de 5 min)] [activité (sélecteur avec pictogramme)] [annonce on/off] [rappel on/off] [supprimer]`.
- « + Ajouter » crée une entrée 30 min après l'entrée choisie.
- « Déplacer » = changer l'heure : la liste se retrie toute seule.
- « Copier ce jour vers… » (plusieurs jours au choix), « Rétablir ce jour ».
- Validation : pas d'heures en double ; au moins 5 min entre deux entrées ; entre 1 et 30 entrées par jour ; avertissement si le jour ne se termine pas par dormir, et si une entrée tombe entre 02:00 et 03:00 (changement d'heure).

**Voix et son**
- Voix on/off, volume de 0 à 100, choix de la voix + « Tester ».
- Vitesse de 0,8 à 1,1.
- Rappel 5 min, annonce du réveil, carillon de test.

**Lapin**
- Nom (12 caractères maximum) + « Écouter » pour vérifier la prononciation.

**Écran**
- Assombrissement la nuit (0 à 80 %).
- Heure numérique, minutes pour apprendre.
- Qualité 3D : Auto / Économie / Belle (24 h/24 → plafond d'images par seconde et de densité de pixels, à transmettre à la 3D).
- Version et mise à jour.

**Tester une heure**
- Jour + heure, puis « Voir » : le panneau se ferme et l'horloge est simulée.
- Bandeau en haut : « APERÇU — mer. 12:00 — Revenir à maintenant ». Retour automatique après 2 min.
- Option « Accéléré ×60 » (1 min par seconde) pour regarder les transitions 3D.
- Les annonces sont jouées pendant l'aperçu.

**Sauvegarde**
- Export :
  - `navigator.share({files:[File]})` si `canShare` (feuille de partage iPad, puis « Enregistrer dans Fichiers ») ;
  - sinon `a[download]` (Android) ;
  - sinon zone de texte + « Copier ».
  - Dans une app autonome iOS, `a[download]` est risqué.
- Import : `<input type=file accept=".json,application/json">` ou « Coller le texte ». Aperçu, puis confirmation.
- Réinitialisation : double confirmation. L'ancienne configuration est gardée dans `:prev`, avec un bouton « Annuler la réinitialisation ».

**Diagnostic** (indispensable : déboguer un iPad depuis Windows est impossible sans Mac)
- État de l'app : mode autonome ? Wake Lock, voix françaises (nom, langue, local), voix bloquée ?, « Prêt hors-ligne », service worker et version, stockage persistant, en ligne.
- Mesures : images par seconde réelles, `renderer.info` (appels de dessin, géométries, textures), `performance.memory` (Chrome), temps de fonctionnement, dernier redémarrage doux, fuseau horaire.
- Journal : les 200 derniers événements.
- Boutons de test.

### 6.3 Modèle de données

Clés `localStorage` préfixées `horloge-vivante:`, parce que l'origine `*.github.io` est partagée entre tous les sites de l'utilisateur.

```ts
type ActivityId='reveil'|'petit_dej'|'habiller'|'ecole'|'cantine'|'gouter'|'jouer'|'dehors'|'lire'|'dejeuner'|'diner'|'pyjama'|'dents'|'histoire'|'dormir'|'eglise';
interface Entry{ t:string /*HH:MM*/; a:ActivityId; annonce?:boolean /*def true*/; rappel?:boolean /*def true*/ }
interface Config{ schema:1; bunnyName:string;
  week:Record<'0'|'1'|'2'|'3'|'4'|'5'|'6',Entry[]>; // clé = Date.getDay(), 0 = dimanche
  voice:{enabled:boolean;volume:number;voiceURI:string|null;rate:number;reminder5min:boolean;announceWake:boolean};
  display:{nightDim:number;showDigital:boolean;showMinuteNumbers:boolean;quality:'auto'|'eco'|'belle'};
  update:{nightly:boolean}; updatedAt:string }
// clés : horloge-vivante:config, :config:prev, :log (200 entrées), :stats
// export : {app:'horloge-vivante', schema:1, exportedAt, config} → horloge-vivante-sauvegarde-AAAA-MM-JJ.json
```

**À l'import, on vérifie :**
- `app` et `schema` (≤ version courante, avec fonctions de migration) ;
- `t` respecte `/^([01]\d|2[0-3]):[0-5]\d$/` ;
- `a` appartient à la liste des activités ;
- les nombres sont bornés ;
- le nom fait 20 caractères au maximum.

Les messages d'erreur sont en français.

### 6.4 Planning par défaut

**Lu Ma Je Ve :** 07:00 reveil, 07:15 petit_dej, 07:40 habiller, 08:10 ecole, 12:00 cantine (muet), 13:30 ecole (muet), 16:30 gouter, 17:00 jouer, 18:00 lire, 19:00 diner, 19:45 pyjama, 20:00 dents, 20:15 histoire, 20:30 dormir.

**Me Sa :** 07:30 reveil, 07:45 petit_dej, 08:15 habiller, 08:45 jouer, 10:00 lire, 10:45 jouer, 12:00 dejeuner, 13:00 dehors, 16:30 gouter, puis la même soirée.
- Le réveil à 07:30 est une hypothèse, modifiable.

**Di :** 08:00 reveil, 08:15 petit_dej, 08:45 habiller, 09:30 eglise, 11:00 jouer, 12:00 dejeuner, 13:30 dehors, 16:30 gouter, puis la même soirée.
- Le réveil à 08:00 et le retour de l'église à 11:00 sont des hypothèses.

Une activité dure jusqu'à l'entrée suivante. La dernière (dormir) dure jusqu'à la première entrée du lendemain.

## 7. Déploiement

### 7.1 GitHub Pages (`.github/workflows/deploy.yml`)

```yaml
name: Déployer sur GitHub Pages
on: { push: { branches: [main] }, workflow_dispatch: {} }
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: '${{ steps.d.outputs.page_url }}' }
    steps:
      - id: d
        uses: actions/deploy-pages@v5
```

- Versions vues sur les pages de versions et dans les mises à jour Dependabot ; checkout et setup-node v7 existent peut-être.
- Pas besoin de `.nojekyll` : une publication par Actions ne passe pas par Jekyll.
- `base: './'` fait marcher le même build sur un sous-chemin (Pages) comme à la racine (Netlify). Si `dist/manifest.webmanifest` ou l'enregistrement du service worker posent problème, passer `VITE_BASE=/horloge-vivante/`.
- Dans `package.json` : `"engines":{"node":">=20.19"}`.

### 7.2 Étapes que le parent fait lui-même

1. Créer un compte GitHub, puis un dépôt **public** `horloge-vivante` (en minuscules, l'URL est sensible à la casse), sans README.
2. Pousser le code : `git remote add origin https://github.com/<compte>/horloge-vivante.git`, puis `git push -u origin main`. L'identification passe par la fenêtre du Git Credential Manager.
3. Dépôt > Settings > Pages > Source : **GitHub Actions**.
4. Attendre que l'onglet Actions soit vert. L'adresse est `https://<compte>.github.io/horloge-vivante/`.

### 7.3 Alternative Netlify

- Comptes créés après le 4/9/2025 : offre gratuite à 300 crédits par mois, soit environ 15 Go de trafic. Largement suffisant.
- Avantage : une origine propre, `*.netlify.app`.
- Mise en place : importer le dépôt GitHub (build `npm run build`, dossier `dist`), ou bien `npx netlify-cli deploy --prod --dir=dist`.

```toml
[build]
  command = "npm run build"
  publish = "dist"
[build.environment]
  NODE_VERSION = "24"
[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"
[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
```

### 7.4 Installation sur la tablette

**iPad (iPadOS 26 ou 27) :**
1. Ouvrir l'URL dans Safari et attendre le lapin.
2. Toucher « Commencer ». Vérifier « Prêt hors-ligne » dans le Diagnostic.
3. Partager > Sur l'écran d'accueil > « Ouvrir comme app web » activé > Ajouter.
4. Lancer depuis l'icône, toucher « Commencer », tester l'annonce.
5. Faire les réglages du §4.
6. Passer en mode avion, relancer : tout doit marcher.

**Android :**
1. Chrome > menu ⋮ > Ajouter à l'écran d'accueil > **Installer**.
2. Lancer depuis l'icône (plein écran).
3. Faire les réglages du §4, plus l'installation de la voix française hors-ligne.
4. Faire le test en mode avion.

**Pour tester avant de publier :** sur le réseau local en http, le Wake Lock et le service worker sont indisponibles (il faut un contexte sécurisé). On teste donc la PWA sur l'URL HTTPS publiée. Android se débogue avec `chrome://inspect` ; l'iPad, uniquement avec le Diagnostic.

## 8. Robustesse sur la durée

### 8.1 Le temps

- `clock.now()` renvoie l'heure réelle, ou l'heure simulée en aperçu.
- Boucle de `setTimeout` calée sur la seconde suivante, qui **relit toujours `Date`** : rien ne s'accumule.
- La chronologie (hier, aujourd'hui, demain) est construite avec `new Date(y,m,d,h,mi)` en heure locale. Les durées sont des soustractions de `Date`, donc la nuit du changement d'heure dure correctement 1 h de moins ou de plus.
  - Prochains changements : 28/03/2027 (02:00 → 03:00) et 31/10/2027 (03:00 → 02:00). Les deux tombent pendant « dormir », donc rien de visible.
- Saut détecté si l'écart dépasse 5 s, ou sur `visibilitychange`, `pageshow` ou `focus` : on recalcule (règle d'annonce sous 2 min, §3.4).
- À minuit, pas d'événement : dormir continue.
- Changement de fuseau, ou de `getTimezoneOffset`, vérifié chaque minute : noté dans le journal.

### 8.2 Reprise

- Hors-ligne, le Wi-Fi n'a aucun effet.
- Au retour au premier plan : recalcul, Wake Lock, la voix est testée au prochain toucher.

### 8.3 Redémarrage doux nocturne

- À 03:00, avec un décalage aléatoire de 0 à 10 min, seulement la nuit, hors aperçu, et si le monde 3D tourne depuis plus de 20 h.
- Étapes : `world.dispose()` (géométries, matériaux, textures, `renderer.dispose()`, `forceContextLoss()`, canvas retiré), 2 s d'attente, `createWorld()` puis `setActivity(instant)`.
- Les compteurs de `renderer.info` et la mémoire, avant et après, vont au journal.
- Le HUD, l'audio et la voix ne sont pas touchés.

### 8.4 Surveillance

- Gestionnaires `webglcontextlost` (avec `preventDefault`) et `restored`. Sans restauration en 15 s : redémarrage doux.
- `error` et `unhandledrejection` vont au journal. Plus de 20 erreurs en 10 min : redémarrage doux.
- Rechargement complet seulement si le redémarrage doux échoue. Il est signalé par le badge « touchez-moi » (voix).

### 8.5 Anti-marquage d'écran

- Toutes les 5 min, `.hud` se décale (transition de 2 s) selon un motif de 9 points dans ±4 px.
- La 3D fait dériver la caméra de ±1° sur 20 min.
- Mode nuit et assombrissement.
- Pour une dalle OLED (iPad Pro M4 ou plus récent, Galaxy Tab S) : assombrissement de nuit d'au moins 50 %.

### 8.6 Budget de l'interface

- Moins d'une modification du DOM par seconde. Aucune boucle `requestAnimationFrame` dans le HUD.
- La mémoire de `renderer.info` doit rester constante pendant 24 h (mesure en accéléré ×60).

## 9. Arborescence et contrat avec la 3D

**Fichiers :**
- `src/main.ts`
- `core/` : `clock`, `schedule` (valeurs par défaut, `getState(now,cfg)` → `{current,next,progress,isNight}`), `config`, `events`, `log`
- `ui/` : `hud`, `clockface`, `icons`, `start-overlay`, `parent/*`, `styles.css`
- `audio/` : `chime`, `voice`, `phrases.fr`
- `system/` : `wakelock`, `pwa`, `watchdog`
- `scene/*` (équipe 3D)

**Événements :** `activity:change {prev,current,next,reason:'tick'|'resume'|'preview'|'config'}`, `activity:reminder`, `phase:change`, `ui:layout`.

**La 3D doit exposer :** `createWorld(canvas,opts)`, `setActivity(id,{instant})`, `setQuality()`, `pause()` et `resume()`, `dispose()`, `stats()`.

## 10. Risques et vérifications sur la vraie tablette

1. **Son dans l'app installée sur iPad (bug WebKit 291892, toujours ouvert).** Le son peut devenir muet après un passage en arrière-plan ; un commentaire le dit corrigé en 26.2 bêta, sans confirmation. *Test :* verrouiller puis déverrouiller, changer d'app, attendre 1 h, et vérifier carillon et voix. *Repli :* Safari en onglet + Accès guidé + API Fullscreen.
2. **Voix françaises.** Lesquelles sont exposées (Thomas ? Amélie ? Eloquence seulement ?), leur qualité, et la voix Android locale en mode avion. Vérifier si iOS ignore `utterance.volume`.
3. **La voix exige un toucher après chaque rechargement** (redémarrage d'iPadOS, mise à jour, app tuée par le système). Le matin, l'app peut être muette. *Parades :* désactiver l'installation automatique des mises à jour, badge, jamais de rechargement automatique. À tester : l'app est-elle tuée la nuit ?
4. **Wake Lock en app autonome** (iOS 18.4 et plus, non officiel) et réacquisition sans toucher. *Test :* laisser 30 min sans toucher, avec le réglage système par défaut.
5. **Barre d'état par-dessus l'app sur iOS 26.1 et plus** (bug 301994, rouvert sur iOS 27). Vérifier la marge haute du badge.
6. **Chaleur et autonomie en 24 h/24.** Mesurer la température après 2 h, puis la nuit. Prévoir le mode « Économie » sur entrée de gamme. Plafond d'images par seconde et densité de pixels à fixer avec la 3D.
7. **Fuites mémoire sur plusieurs jours.** Revérifier `renderer.info` après 24 h et après 7 jours, et après les redémarrages doux. iOS ferme la page si la mémoire grimpe trop.
8. **Effacement des données** dans un onglet Safari (règle des 7 jours) ; les apps autonomes sont exemptées. Faire un export de sauvegarde après la configuration.
9. **Origine `github.io` partagée** avec les autres sites du compte (clés préfixées, portée du service worker). Vérifier l'enregistrement avec `base './'`.
10. **Lisibilité à 2 ou 3 m.** Taille de l'horloge et des pictogrammes ; ajuster `--clock` sur place.
11. **Batterie en charge permanente.** Activer la limite de charge si elle existe. Surveiller un gonflement, deux fois par an.
12. **Enfants :** sortie de l'app (Accès guidé ou épinglage), appui long dans le coin, boutons de volume.
13. **Notifications** qui s'affichent par-dessus ou font du bruit : mettre une Concentration.

**Protocole J0 / J1 / J7 :**
- **J0** : installation, mode avion, « Tester une heure » sur chaque jour, accéléré ×60.
- **J1** : laisser tourner 24 h et contrôler les annonces du matin, du soir et la nuit silencieuse.
- **J7** : relire le journal (erreurs, Wake Lock, mémoire, redémarrages doux).

**Sources**
- [firt.dev, compatibilité des PWA sur iOS](https://firt.dev/notes/pwa-ios/)
- [WebKit 254545 (Wake Lock en app autonome)](https://bugs.webkit.org/show_bug.cgi?id=254545)
- [WebKit 255363 (Wake Lock et visibilitychange)](https://bugs.webkit.org/show_bug.cgi?id=255363)
- [WebKit 291892 (son muet en PWA)](https://bugs.webkit.org/show_bug.cgi?id=291892)
- [WebKit 301994 (barre d'état en plein écran)](https://bugs.webkit.org/show_bug.cgi?id=301994)
- [WebKit 223473 (geste requis pour speechSynthesis)](https://bugs.webkit.org/show_bug.cgi?id=223473)
- [WebKit 264473 (audioSession « transient »)](https://bugs.webkit.org/show_bug.cgi?id=264473)
- [Chromium : speak() sans action de l'utilisateur](https://groups.google.com/a/chromium.org/g/blink-dev/c/WsnBm53M4Pc)
- [Forums Apple : voix absentes de l'API web](https://developer.apple.com/forums/thread/764438)
- [heise : iOS 26 et les apps web sur l'écran d'accueil](https://heise.de/-10749652)
- [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa)
- [actions/deploy-pages, versions](https://github.com/actions/deploy-pages/releases)
- [actions/upload-pages-artifact, versions](https://github.com/actions/upload-pages-artifact/releases)
- [Netlify : offres à crédits](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)
- [Apple : Accès guidé](https://support.apple.com/en-us/ht202612)
- [MDN : Wake Lock request()](https://developer.mozilla.org/docs/Web/API/WakeLock/request)
- [MDN : Audio Session API](https://developer.mozilla.org/en-US/docs/Web/API/Audio_Session_API)