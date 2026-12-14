# Horloge vivante

Lapinou, un petit lapin gris, vit dans sa maison en 3D. À l'heure réelle de la tablette, on le voit faire, dans la bonne pièce, ce que les enfants doivent faire à ce moment-là : petit-déjeuner, s'habiller, école, jouer, lire, dîner, pyjama, dents, histoire, dodo… La nuit, il dort dans son lit et la maison est dans le noir.

Autour de la scène :
- une horloge à aiguilles avec les activités en secteurs colorés ;
- une bulle « ensuite » avec une jauge qui se remplit jusqu'à l'heure ;
- une voix douce qui annonce chaque activité.

Tout tourne dans le navigateur, hors-ligne, sans compte ni publicité. Le nom du lapin et le planning restent sur la tablette.

## Utilisation au quotidien

- **Démarrer** : touchez l'écran « Touchez pour commencer » (il débloque le son et garde l'écran allumé).
- **Toucher l'horloge** : le lapin dit l'heure. **Toucher la bulle** : il dit ce qui vient ensuite.
- **Écran parent** : appui long de 3 secondes dans le coin en haut à droite, puis une petite multiplication.
  On y modifie le planning de chaque jour, les vacances, la voix, le nom du lapin, et on peut « tester une heure ».

Installation sur la tablette et réglages pour garder l'écran allumé : voir [docs/tablette.md](docs/tablette.md).

## Mise en ligne (GitHub Pages, gratuit)

1. Créer un dépôt **public** sur GitHub (par exemple `horloge-vivante`) et y pousser ce dossier :
   ```
   git remote add origin https://github.com/<compte>/horloge-vivante.git
   git push -u origin main
   ```
2. Sur GitHub : **Settings › Pages › Source : GitHub Actions**.
3. Chaque `push` sur `main` teste, construit et publie le site à l'adresse `https://<compte>.github.io/horloge-vivante/`.

## Développement

```
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run build      # vérification des types + construction dans dist/
npm run e2e        # tests de bout en bout (Playwright)
```

Paramètres d'URL utiles pour tester sans attendre :

| Paramètre | Effet |
|---|---|
| `?at=2027-01-11T20:05` | se place lundi 11 janvier 2027 à 20:05 (le lapin se brosse les dents) |
| `?t=07:58&day=dim` | heure et jour de la semaine |
| `?speed=60` | le temps passe 60 fois plus vite |
| `?snap=1` | place le lapin directement, sans trajet |
| `?voice=0` | coupe la voix |
| `?debug=1` | affiche les informations de rendu |
| `?dev=rig`, `?dev=house`, `?dev=hud` | vitrines de développement |

Architecture et choix détaillés : [docs/conception.md](docs/conception.md).
