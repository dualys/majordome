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

## Vérifications

```bash
npm run build
npm run lint
```
