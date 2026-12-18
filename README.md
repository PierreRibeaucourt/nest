# Nest

Organisateur de tâches de la maison : ménage, lessive, rangement, valises, rendez-vous. Il gère des tâches uniques ou récurrentes, des sous-tâches à cocher et des rappels qui sonnent hors ligne. Il a une vue liste, une vue agenda, une fête quand la journée est bouclée et un bilan de la semaine.

- **Téléphone** : app Android (Capacitor). Les rappels sont des notifications locales.
- **Ordinateur** : le même site, https://pierreribeaucourt.github.io/nest/, sans les rappels.
- **Données** : tout est sur l'appareil. Avec un compte, la synchro passe par le serveur o2switch (`server/`).

Les décisions et le détail des écrans sont dans [PLAN.md](PLAN.md).

## Développer

```sh
npm install
npm run dev        # http://localhost:5173, sans compte (pas de VITE_API_URL)
npm test           # moteur de récurrence et plan des rappels
npm run build      # vérification des types, puis dist/
npm run shots      # captures d'écran dans shots/ (après un build et `npx vite preview --port 4173`)
```

Pour essayer la synchro en local, mettre `VITE_API_URL=https://nest.ribeaucourt.fr/api` dans `.env.local`. Le serveur accepte seulement les origines listées dans son `config.php`.

| Dossier | Contenu |
|---|---|
| `src/lib/` | données (Dexie), récurrence, plan des rappels, synchro, mises à jour |
| `src/features/` | un dossier par écran |
| `src/components/` | éléments communs (volets, boutons, calendrier, confettis) |
| `android/` | projet Android généré par Capacitor, avec les icônes et la signature |
| `server/` | API PHP et base MariaDB, voir [server/README.md](server/README.md) |
| `scripts/` | icônes, captures, paquet de mise à jour, déploiement du serveur |

## Mettre en ligne

Chaque envoi sur `main` lance le workflow « Publier le site et la mise à jour ». Il exécute les tests, construit le site et le publie sur GitHub Pages avec :

- `bundle-<build>.zip`, l'interface zippée ;
- `update.json`, qui donne le numéro de l'interface (`build`), la version native requise (`native`) et le lien de l'APK.

L'app lit `update.json` à l'ouverture et au retour au premier plan. Si l'interface est plus récente, l'app la télécharge en fond et l'applique la prochaine fois qu'elle passe en arrière-plan. Si la nouvelle interface ne démarre pas, l'app revient seule à la précédente.

### Quand faut-il un nouvel APK ?

Seulement si la partie native change : un module Capacitor ajouté ou mis à jour, `AndroidManifest.xml`, les icônes, `capacitor.config.ts`. Dans ce cas :

1. augmenter `code` (et `name`) dans [native-version.json](native-version.json) ;
2. envoyer sur `main`.

Le workflow « Construire l'APK » publie alors `nest.apk` dans les Releases GitHub. Les interfaces suivantes déclarent cette version native. Une app restée sur l'ancien APK ne les installe pas : elle affiche un bandeau « Nouvelle version à installer » avec le lien de téléchargement. Les données restent.

Le premier APK se lance à la main : onglet Actions › « Construire l'APK » › Run workflow.

### Si une mise à jour n'arrive pas

- Sur le téléphone : Réglages › Mise à jour indique où on en est, avec « Vérifier » et « Installer ».
- Onglet Actions › « Diagnostic des mises à jour » › Run workflow, avec l'étiquette de la Release (`apk-2`…). L'APK publié tourne dans un émulateur Android : ouverture, arrière-plan, relance. Le journal du module (`CapgoUpdater` dans `logcat-nest.txt`) et des captures sont dans l'artefact « diagnostic ».
- Le module refuse un zip sans son empreinte SHA-256 : `update.json` la porte (`checksum`), calculée par `scripts/make-update.mjs`.

## Première mise en place

### 1. Dépôt GitHub

- Dépôt public `nest`, pour que GitHub Pages soit gratuit. Les données restent sur o2switch.
- Settings › Pages › Source : **GitHub Actions**.
- Settings › Secrets and variables › Actions › Variables : `NEST_API_URL` = `https://nest.ribeaucourt.fr/api`.

### 2. Clé de signature de l'APK

Android n'installe une mise à jour de l'APK que si elle est signée par la même clé. **Si la clé est perdue**, il faut désinstaller l'app pour installer un nouvel APK. Les tâches reviennent ensuite par la synchro, mais les réglages du téléphone sont perdus.

Pas besoin de Java : `openssl`, livré avec Git Bash, suffit. La clé est au format PKCS12 (`storeType 'pkcs12'` dans `android/app/build.gradle`). `MSYS_NO_PATHCONV=1` évite que Git Bash prenne `/CN=Nest` pour un chemin.

```sh
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:3072 -noenc -days 10000 -subj "/CN=Nest" -keyout nest.key -out nest.crt
openssl pkcs12 -export -inkey nest.key -in nest.crt -name nest -out nest.p12   # choisir un mot de passe
rm nest.key nest.crt
```

- Ranger `nest.p12` et son mot de passe dans le gestionnaire de mots de passe. Ils ne vont jamais dans le dépôt : `.gitignore` écarte déjà `*.p12`, `*.key`, `*.jks` et `*.keystore`.
- Les deux secrets du dépôt (Settings › Secrets and variables › Actions › Secrets) :
  - `NEST_KEYSTORE_BASE64` : `base64 -w0 nest.p12`
  - `NEST_KEYSTORE_PASSWORD` : le mot de passe.

  Avec `gh`, sans afficher la clé : `base64 -w0 nest.p12 | gh secret set NEST_KEYSTORE_BASE64`, puis `gh secret set NEST_KEYSTORE_PASSWORD`.

### 3. Serveur

Voir [server/README.md](server/README.md) : installation, certificat HTTPS, déploiement, code d'invitation, sauvegarde de nuit.

### 4. Sur le téléphone, une fois

1. Ouvrir https://github.com/PierreRibeaucourt/nest/releases/latest/download/nest.apk dans Chrome. Autoriser Chrome à « Installer des applis inconnues », puis installer.
2. Ouvrir Nest et accepter les notifications. Accepter aussi « Alarmes et rappels » si Android le demande, pour que les rappels sonnent pile à l'heure.
3. Sur un Samsung, un Xiaomi ou certaines autres marques, passer Nest en batterie « Non optimisée » : Paramètres › Applications › Nest › Batterie. Sinon, Android peut retarder les rappels.
4. Réglages › « Tester un rappel » : une notification doit arriver 5 secondes plus tard, même app fermée.
5. Réglages › « Créer un compte ou se connecter », avec le code d'invitation du serveur.
