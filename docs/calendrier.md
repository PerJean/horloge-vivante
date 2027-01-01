# Relier un calendrier (Home Assistant)

L'horloge lit les calendriers de Home Assistant et en fait des sorties. Elle ne fait que lire, et seulement depuis la tablette.

## Ce qu'il faut

- Un Home Assistant joignable en `https://` depuis la tablette.
- Un calendrier dans Home Assistant. Pour un calendrier Office 365, publiez-le dans Outlook (lien ICS), puis ajoutez l'intégration « Calendrier distant » dans Home Assistant avec ce lien.

Le plus simple est un calendrier réservé aux sorties des enfants.

## Réglages dans Home Assistant

1. **Paramètres › Système › Réseau › Serveur HTTP** : ajoutez l'adresse du site de l'horloge aux origines autorisées, sans chemin (par exemple `https://<compte>.github.io`). Home Assistant redémarre, puis un administrateur doit confirmer le réglage dans les 5 minutes.
2. De préférence, créez un utilisateur qui n'est **pas** administrateur pour l'horloge : la clé donne les mêmes droits que son utilisateur.
3. Avec cet utilisateur, ouvrez son profil, onglet **Sécurité**, et créez un **jeton d'accès longue durée**.

## Réglages sur la tablette

Écran parent › **Planning** › **Sorties** › **Calendrier Home Assistant** : saisissez l'adresse et le jeton, touchez « Se connecter », cochez les calendriers, puis « Utiliser ces calendriers ».

L'adresse et le jeton restent sur la tablette. Ils ne sont pas dans la sauvegarde exportée. « Régler » puis « Ne plus utiliser » les efface.

## Ce que devient un événement

- Le titre choisit le dessin : courses, docteur ou dentiste, papi ou mamie, anniversaire, piscine ou foot, promenade ou zoo, vacances ou week-end…
- Un titre non reconnu est laissé de côté, sauf si « Reprendre tous les événements » est activé : il s'affiche alors avec ses premiers mots.
- Une journée entière ne compte que pour un séjour (vacances, ou au moins deux jours) : départ à 09:00, retour à 18:00. Un anniversaire ou des vacances scolaires ne font pas partir le lapin.
- Le calendrier est relu toutes les 15 minutes, sur 60 jours. Sans réseau, l'horloge garde les dernières sorties lues.
