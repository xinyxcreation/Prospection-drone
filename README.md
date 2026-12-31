# Event-drone

PWA de repérage d'événements et de potentiel drone. Les événements publics restent publiés dans `events.json` par le workflow GitHub Actions. Les données utilisateur (favoris, état du contact et état du vol) sont synchronisées avec une API Fastify hébergée sur le VPS et une base MariaDB.

## Architecture

- **GitHub Pages** : distribue l'interface PWA et les fichiers publics, notamment `events.json`.
- **GitHub Actions** : reconstruit quotidiennement `events.json`.
- **VPS** : héberge `api/`, une API Node.js/Fastify exécutée dans Docker.
- **MariaDB du VPS** : stocke les favoris, contacts et statuts de vol.
- **Navigateur** : conserve une copie locale dans `localStorage` pour que l'interface reste utilisable quand le VPS est indisponible.

Supabase n'est plus utilisé par le code de cette version.

## 1. Configurer l'adresse de l'API dans la PWA

Modifier `config.js` :

```js
window.EVENT_DRONE_CONFIG = Object.freeze({
  API_BASE_URL: 'https://api.mondomaine.fr'
});
```

Cette adresse est publique et peut être versionnée dans GitHub. Ne jamais y mettre de mot de passe, de clé privée ou de secret. L'adresse doit être l'URL HTTPS publique de l'API, sans slash final.

## 2. Préparer MariaDB sur le VPS

L'exemple Docker de l'API utilise le réseau hôte (`network_mode: host`) et se connecte à MariaDB via `127.0.0.1:3306`. Cela correspond à une MariaDB publiée uniquement sur localhost sur le VPS.

Se connecter à MariaDB avec un compte administrateur, puis exécuter en remplaçant le mot de passe :

```sql
CREATE DATABASE event_drone
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'event_drone_user'@'127.0.0.1'
  IDENTIFIED BY 'REMPLACER_PAR_UN_MOT_DE_PASSE_LONG_ET_UNIQUE';

GRANT SELECT, INSERT, UPDATE, CREATE
  ON event_drone.* TO 'event_drone_user'@'127.0.0.1';
FLUSH PRIVILEGES;
```

L'API crée automatiquement la table `event_drone_user_data` au premier démarrage.

## 3. Installer l'API sur le VPS

Copier le dossier `api/` sur le VPS, par exemple dans `/home/ubuntu/server/event-drone-api/`.

```bash
cd /home/ubuntu/server/event-drone-api
cp .env.example .env
nano .env
```

Renseigner au minimum :

- `DB_HOST=127.0.0.1`
- `DB_PORT=3306`
- `DB_NAME=event_drone`
- `DB_USER=event_drone_user`
- `DB_PASSWORD=` : mot de passe créé dans MariaDB
- `CORS_ORIGIN=` : origine GitHub Pages, par exemple `https://xinyxcreation.github.io`

Protéger le fichier :

```bash
chmod 600 .env
```

Construire et démarrer :

```bash
docker compose up -d --build
 docker compose logs -f
```

Le conteneur redémarre automatiquement après un redémarrage du VPS. Avec la configuration fournie, Fastify écoute sur `127.0.0.1:3000` sur le VPS.

## 4. Relier Caddy à l'API

L'API écoute uniquement sur localhost. Si Caddy fonctionne lui aussi dans Docker, il doit pouvoir joindre l'hôte Docker. Dans le service Caddy de son `docker-compose.yml`, ajouter :

```yaml
extra_hosts:
  - "host.docker.internal:host-gateway"
```

Puis, dans le Caddyfile, ajouter un bloc avec le sous-domaine choisi :

```caddy
api.mondomaine.fr {
    reverse_proxy host.docker.internal:3000
}
```

Recharger Caddy. Adapter le nom de domaine et vérifier que le conteneur Caddy a bien été recréé après l'ajout de `extra_hosts`.

Tester ensuite :

```bash
curl https://api.mondomaine.fr/health
```

Réponse attendue :

```json
{"ok":true,"service":"event-drone-api"}
```

## 5. Déployer la PWA

1. Modifier `config.js` avec l'URL réelle de l'API.
2. Envoyer les modifications du projet sur GitHub.
3. Ouvrir la PWA et vérifier que la synchronisation fonctionne.

Les favoris, contacts et statuts de vol sont enregistrés localement immédiatement, puis envoyés à l'API. Au chargement, l'application récupère les données du VPS et fusionne les données locales. Les données déjà présentes sur le VPS sont prioritaires en cas de même identifiant d'événement ; les entrées uniquement locales sont migrées vers le VPS.

## 6. Fichiers de configuration et secrets

- `config.js` : configuration publique de la PWA ; l'URL de l'API peut être changée ici.
- `api/.env.example` : modèle sans secret à conserver dans GitHub.
- `api/.env` : vrai fichier de configuration du VPS ; ne jamais le publier.
- `api/.gitignore` : ignore `.env` et `node_modules/`.

Ne pas créer un `.env` contenant des identifiants réels dans le dépôt. Le fichier modèle `.env.example` est celui qui doit être versionné.

## Sécurité — limitation de cette première version

Cette API est une première migration technique mono-utilisateur, compatible avec l'identifiant historique `event-drone-dronix`. **Elle ne comporte pas encore de système de connexion ni d'authentification applicative.** CORS limite les origines autorisées par les navigateurs, mais CORS n'est pas une authentification et ne bloque pas les appels directs à l'API. Ne pas considérer l'API comme protégée pour une exposition publique avant l'ajout d'une authentification (comptes ou jetons de session) et de contrôles d'accès côté serveur.

## Routes disponibles

- `GET /health` : vérifie que l'API et MariaDB répondent.
- `GET /api/user-data` : récupère les états utilisateur.
- `POST /api/user-data` : crée ou met à jour l'état d'un événement.

## Dépannage

```bash
docker compose ps
docker compose logs --tail=100 event-drone-api
curl http://127.0.0.1:3000/health
```

Si la PWA indique une erreur réseau, vérifier l'URL dans `config.js`, le certificat HTTPS de Caddy, `CORS_ORIGIN`, la connexion MariaDB et les journaux Docker.
