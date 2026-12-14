# Alfred le Majordome

Interface web d'Alfred, le majordome personnel d'Intendant, développée avec
React et Vite.

## Développement

```bash
npm install
npm run dev
```

Le script démarre le binaire de développement `majordome`, également lançable
avec `./bin/majordome.js`. L'interface est disponible à
`http://localhost:2012`. Le démarrage échoue si ce port est déjà utilisé.

Les requêtes vers `/api` sont transmises à l'API Intendant sur
`http://127.0.0.1:1914`, sans modifier leur chemin. Démarrez séparément le
serveur Intendant (`cargo run`) ; sa route de vérification est
`/api/health`. Les requêtes échoueront si le serveur n'est pas démarré.
Le port 1914 évoque le début de la Première Guerre mondiale, un tournant dans
le déclin du service domestique traditionnel.

Pour utiliser une autre adresse d'API en développement :

```bash
MAJORDOME_API_URL=http://127.0.0.1:1915 npm run dev
```

Le serveur Vite et son proxy sont destinés au développement, pas à une mise
en production.

## Importer et exporter des projets

Dans la section Projets, le bouton « Importer » accepte un fichier JSON
contenant une liste de noms, par exemple :

```json
["Site web", "Comptabilité", "Événement"]
```

Les projets existants et les doublons du fichier sont ignorés (sans tenir compte
des majuscules ni des espaces en début ou fin de nom). L'import ajoute les
nouveaux projets sans supprimer les projets existants. Si une erreur survient
pendant l'import, les projets déjà ajoutés sont conservés.

Le bouton « Exporter » télécharge les noms de tous les projets dans un fichier
JSON compatible avec cet import, indépendamment de la recherche ou de la page
affichée. Les descriptions, les objectifs, les dates, les ouvrages et les
identifiants ne sont pas inclus.

## Planification trimestrielle

Chaque année civile est divisée en quatre périodes de trois mois. Sélectionnez
une période dans Projets pour préparer ses objectifs et consulter ses ouvrages.
La description d'un projet est facultative et modifiable. Le majordome donne un
conseil local, sans appel à une IA externe. Les objectifs précédents restent
consultables.

Toute nouvelle échéance est obligatoire et doit appartenir au trimestre courant
ou à un trimestre suivant de l'année civile. Les anciennes tâches sans échéance
restent visibles dans le trimestre courant ; il faut leur donner une date pour
les modifier. Les tâches datées non terminées sont reportées automatiquement au
début du trimestre suivant, en conservant leur position en jours dans le
trimestre ; si celui-ci est plus court, l'échéance est limitée à son dernier jour.
Après une longue absence, elles sont reportées au trimestre courant. Les dates
utilisent le fuseau local du serveur Intendant. Appliquez sa migration
`quarterly_goals` et redémarrez-le pour activer ces fonctionnalités.

## Vérifications

```bash
npm run build
npm run lint
```
