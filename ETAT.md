# Tâches maison — état du projet

Application de suivi des tâches récurrentes de la maison. Une jauge par tâche se remplit jusqu'à l'échéance : une date, un compteur (km, heures) ou le premier des deux atteint.

## Architecture
- **Google Sheets** = base de données : onglets Categories, Compteurs, Releves, Taches, Historique, Parametres, et depuis la 2.0 Travaux et Devis. Toutes les cellules sont en texte brut.
- **Apps Script** (`Code.gs`) = API JSON, déployée en application web.
  - Tout passe en POST (corps text/plain en JSON) : la lecture (`tout`) comme les écritures. Le jeton n'apparaît donc jamais dans une URL. Les écritures sont protégées par LockService.
  - GET ne sert que de test de vie : il ne renvoie aucune donnée.
  - Le jeton est une propriété du script (`JETON`), jamais rangée dans le classeur.
- **Classeur de départ** : `Taches maison.xlsx`, à importer dans le Google Sheets (Fichier › Importer › Remplacer la feuille de calcul). Il contient les 6 onglets en texte brut, 8 catégories et 34 tâches, sans date de référence : elles sont toutes « à dater ».
- **Site** (`index.html`, `style.css`, `calc.js`, `app.js`) sur GitHub Pages.
  - Les calculs se font dans `calc.js`, côté site.
  - Le cache local (localStorage) affiche les données tout de suite. Les saisies faites hors ligne attendent dans une file, rejouée au retour du réseau.
  - Chaque saisie a un identifiant créé par le site : une requête rejouée ne crée pas de doublon.
- L'adresse du script et le jeton se saisissent dans Réglages et restent sur chaque appareil. Ils ne sont jamais dans le dépôt, qui est public.

## Travaux (depuis la 2.0)
- **Travaux** : id, nom, zone, description, statut (idee / devis / decide / en_cours / termine / abandonne), priorite (haute / moyenne / basse), budget, montant_final, date_souhaitee, date_debut, date_fin, notes, ordre, active.
- **Devis** : id, id_travail, prestataire, contact, date_demande, date_reception, montant, statut (demande / recu / retenu / refuse), montant_paye, lien, notes.
- Montants en euros TTC uniquement. Engagé = somme des devis retenus ; plusieurs devis peuvent être retenus (un par corps de métier). Payé = somme des `montant_paye` des devis retenus (acomptes cumulés, pas de détail par acompte).
- Totaux de l'onglet : budget prévu, engagé et payé, hors projets abandonnés et archivés. Aucun lien avec les tâches récurrentes.

## Règles de calcul
- **Depuis la réalisation** : échéance = réalisation + intervalle.
- **Calendrier fixe** : la réalisation solde l'occurrence la plus proche, et l'échéance suivante vient un intervalle plus tard. Tâche jamais faite : la date de référence est sa première échéance.
- **Mois** : 31/01 + 1 mois = dernier jour de février. Les occurrences sont recalculées depuis la référence, sans dérive.
- **Saison** : hors des mois actifs, la tâche est en pause. Une échéance qui tombe hors saison passe au 1er jour du premier mois actif.
- **Compteur** : valeur actuelle = dernier relevé + moyenne par jour × jours écoulés. La moyenne est calculée sur la période réglable (90 jours), sinon sur tout l'historique. Un relevé marqué « changement de compteur » garde la série continue.
- **Jauge** : remplissage = max(temps, compteur), borné à 100 %. Seuils réglables (50 / 75 / 90).
- **Report** : la date proposée est l'échéance suivante ; pour « premier atteint », la plus proche des deux. Pendant le report, seule cette date compte. Rien n'est noté dans l'historique, et la validation efface le report.
- **Tâche à dater** : ni historique ni date de référence → aucun calcul, bouton « Dater ». « Jamais faite » démarre le cycle aujourd'hui. Calendrier fixe sans référence : calé sur la première réalisation saisie.
- **Doublon** : même tâche, même date de réalisation, à moins d'une minute → ignorée.
- **« Cette semaine »** : échéance entre aujourd'hui et dimanche (semaine civile).

## Rendu et synchronisation
- Une synchro (au retour au premier plan, au retour du réseau, toutes les 5 min, après chaque saisie) ne redessine jamais l'écran pendant une saisie (formulaire ou fenêtre ouverts, champ actif) : seul l'indicateur du bandeau change, et l'écran est mis à jour à la prochaine action.
- Avant tout rendu, ce qui est tapé dans le formulaire, la fenêtre ou les Réglages est recopié en mémoire, pour ne rien perdre.

## Déploiement
Voir la section « Mise en place » de la livraison 1.0, ou ci-dessous pour les mises à jour :
- **Script modifié** : Déployer › Gérer les déploiements › crayon › Version « Nouvelle version » › Déployer. L'URL reste la même.
- **Site modifié** : remplacer les fichiers dans le dépôt GitHub, puis attendre 1 à 2 minutes.
- **Avant tout changement de structure du Sheets** : Fichier › Créer une copie. Le script ne demande que l'accès à ce classeur (`@OnlyCurrentDoc`), pas à Google Drive.
- **Changer le jeton** : modifier la propriété `JETON` du script, puis le saisir de nouveau dans les Réglages de chaque appareil. Pas besoin de redéployer.
- **Premier test de chaque livraison** : « Réglages affiche Version X.Y », sur iPhone et sur Mac. Si l'ancienne version s'affiche : fermer complètement l'app et la rouvrir (iPhone), ou Cmd+Maj+R (Mac).

## Tests
Lancer `node tests/tests.js` (Node 18 ou plus récent) depuis la racine du dépôt. Les tests couvrent les 9 cas obligatoires, plus le report, les tâches à dater, la semaine civile et le tri.

## Limites connues
- Pas de service worker. `index.html` charge `style.css`, `calc.js` et `app.js` avec une revalidation à chaque ouverture (`cache: 'no-cache'` : réponse 304 si rien n'a changé), et se replie sur le cache du navigateur hors ligne. Seul `index.html` peut rester en cache quelques minutes après un changement.
- Structure commune (convention) : bandeau supérieur vert sapin (`--app`, nom « Gestionnaire », synchro, Réglages) collé en haut ; menu inférieur fixe `<nav class="tabbar">`, enfant direct de `<body>`, masqué dans les vues secondaires, quand une fenêtre est ouverte et pendant la saisie. L'état de synchro est un bouton-icône du bandeau ; « Hors ligne » et « Échec » s'affichent aussi en bandeau dans la page.
- La réorganisation se fait avec les flèches ↑ ↓, pas par glisser-déposer : c'est plus fiable sur iPhone.
- Icône d'écran d'accueil (convention commune) : pictogramme Tabler `home-check` blanc au trait sur vert sapin `#0F6E56`. Fichiers `icon-180.png` (apple-touch-icon), `icon-192.png` (favicon) et `icon-512.png`, PNG opaques à la racine, plus `manifest.json` (PNG 192 et 512 seulement, `purpose: any`), nécessaire pour que Firefox et Chrome sur iOS gardent l'icône. Si l'icône change : incrémenter `?v=N` dans `index.html` et dans `manifest.json`.
- La colonne `icone` des catégories existe mais n'est pas utilisée : une couleur douce suffit.
- Les tâches voiture du catalogue ne sont pas importées : elles se créent dans l'appli, une fois les véhicules créés comme compteurs.

## Historique des versions
| Version | Date | Contenu |
| --- | --- | --- |
| 1.0 | 20/12/2026 | Première version : accueil, vue par catégorie, compteurs, détail, gestion, réglages, report. Classeur de départ à importer (34 tâches, 8 catégories), jeton dans les propriétés du script, lecture en POST. Script 1. |
| 1.1 | 20/12/2026 | Tâches « à dater » : sans historique ni date de référence, elles attendent la saisie de la dernière réalisation (bandeau et filtre sur l'accueil, bouton « Dater », option « Jamais faite »). Calendrier fixe sans référence calé sur la première réalisation. Classeur de départ sans dates. Accès du script limité au classeur (`@OnlyCurrentDoc`). Script 1 inchangé dans son fonctionnement. |
| 1.2 | 20/12/2026 | Chargeur dans `index.html` : les fichiers du site sont revalidés à chaque ouverture, pour ne plus rester bloqué sur une ancienne version. Script 1. |
| 1.3 | 21/12/2026 | Icône d'écran d'accueil (maison et jauge sur fond bleu) : `apple-touch-icon` 180 px et favicon 192 px, chemins relatifs. Script 1. |
| 1.4 | 21/12/2026 | Icône conservée sur l'écran d'accueil depuis Firefox iOS : ajout de `manifest.json` (PNG 192 et 512) et de `sizes="180x180"` sur l'apple-touch-icon. Script 1. |
| 1.5 | 21/12/2026 | Icône conforme au style commun des applis : vert sapin `#0F6E56`, pictogramme Tabler `home-check` (trait 2, 55 % du côté). Cache des icônes renouvelé (`?v=2`). Script 1. |
| 1.6 | 21/12/2026 | Bandeau supérieur et menu inférieur communs à toutes les applis : bandeau vert sapin collé en haut (passe sous la barre d'état), menu fixe à icônes Tabler, masqué pendant la saisie. Synchro en bouton-icône. `theme-color` et barre d'état alignés sur la couleur de l'appli. Script 1. |
| 1.7 | 21/12/2026 | L'appli s'appelle « Gestionnaire » : bandeau, titre de la page, nom sous l'icône et manifest. `?v=3` pour renouveler le cache du manifest et des icônes. Script 1. |
| 1.8 | 23/12/2026 | Onglet Catégories en accordéon : les catégories sont repliées, avec leur résumé (tâches, en retard, cette semaine, à dater) ; une seule s'ouvre à la fois et le choix est mémorisé sur l'appareil. Script 1. |
| 2.0 | 23/12/2026 | Onglet Travaux (5e entrée du menu) : projets par statut avec budget, engagé et jauge « Payé / engagé » ; fiche projet avec devis triés par montant, écart au budget, contacts et liens vers les PDF. Deux nouveaux onglets dans le Sheets (Travaux, Devis). Script 2 requis (`API_MIN` 2). |
| 2.1 | 23/12/2026 | Correctif : la synchronisation en arrière-plan redessinait l'écran et effaçait la saisie en cours (au retour dans l'appli après être allé copier un numéro ou un lien, par exemple). Elle ne touche plus l'écran pendant une saisie. Script 2. |
