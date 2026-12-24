# @nutrilink/api

## Données locales de démonstration

Après avoir démarré PostgreSQL local et appliqué le schéma, créer les profils
fictifs nécessaires à l'interface d'administration :

```bash
pnpm --filter @nutrilink/api demo:seed
```

Le script est idempotent et crée douze nutritionnistes fictifs. Il refuse de
s'exécuter si `NODE_ENV` n'est pas `development` ou si `DATABASE_URL` ne cible
pas `localhost`, `127.0.0.1` ou `::1`. Il ne crée pas de compte administrateur :
utiliser `pnpm --filter @nutrilink/api bootstrap:admin` pour amorcer ce compte
local de manière interactive.

## Configuration et stockage des fichiers

Les variables d'environnement requises sont documentées dans
[`.env.example`](./.env.example). Le stockage des fichiers passe par l'interface
`FileStore` :

- **Production** : `S3FileStore`, avec la configuration S3 complète obligatoire
  (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
  `S3_SECRET_ACCESS_KEY`). Aucun repli local n'est autorisé.
- **Développement / tests** : `LocalFileStore`, avec la racine
  `.dev/local/files` (relative à la racine du serveur), ignorée par Git.

Les PDF entrants sont validés sur les octets réellement reçus via `file-type`,
bornés entre 1 Ko et 10 Mo, et hashés en SHA-256 côté serveur. Les documents
sont servis par l'API, jamais par une URL publique ou présignée. Aucun secret ni
fichier patient réel ne doit être commité.
