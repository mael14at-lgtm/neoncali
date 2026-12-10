# NeonCali — suivi d'entraînement de calisthénie

Web app installable sur iPhone (PWA) pour noter ses séances, recevoir des rappels et suivre sa progression.

## Fonctions
- Création de compte et connexion.
- Questionnaire de départ : ancienneté de pratique, objectifs, muscles ciblés, séances visées par semaine, rappel.
- Saisie d'une séance : 22 exercices (reps ou temps de maintien), lest en kg, exercices perso, reprise de la dernière séance.
- Graphiques : séances par semaine, meilleure série et volume par exercice, répartition musculaire sur 30 jours, records.
- Rappels : bannière et notification si la séance du jour n'est pas notée, plus un rappel calendrier (.ics) récurrent.
- Fonctionne hors ligne une fois chargée.

## Lancer en local
```
python3 -m http.server 8000
```
Puis ouvrir http://localhost:8000.

## Installer sur iPhone
1. Héberger le dossier (GitHub Pages, Netlify, Vercel… tous gratuits pour ce cas).
2. Ouvrir l'URL dans Safari, bouton Partager, « Sur l'écran d'accueil ».
3. Ouvrir l'app depuis l'icône, puis Profil > « Autoriser les notifications ».

## Modes de données
- **Local (par défaut)** : comptes et séances stockés sur l'appareil. Rien à configurer, mais chaque pote a ses données sur son propre téléphone.
- **En ligne (Supabase, offre gratuite)** : comptes partagés entre appareils.
  1. Créer un projet sur supabase.com.
  2. SQL Editor : coller et exécuter `supabase/schema.sql`.
  3. Project Settings > API Keys : copier la Project URL et la clé `publishable` (ou `anon`) dans `js/config.js`. Ne jamais y mettre la clé `secret` / `service_role`.

## Structure
- `index.html`, `css/styles.css` : interface (néon, formes 3D, verre).
- `js/app.js` : écrans et logique.
- `js/store.js` : stockage local ou Supabase.
- `js/charts.js` : graphiques SVG.
- `js/reminders.js` : rappels.
- `js/data.js` : catalogue d'exercices, muscles, objectifs.
- `sw.js`, `manifest.webmanifest` : installation et hors ligne.
