# Serveur Nest (o2switch)

L'app garde tout sur l'appareil. Le serveur relaie les changements entre le téléphone et l'ordinateur, et en garde une copie.

- PHP 8.3 et MariaDB. Rien ne tourne en permanence.
- Le site est servi par GitHub Pages. L'app Android embarque son interface.
- Le serveur est à l'adresse https://nest.ribeaucourt.fr/api. Seuls le site et l'app peuvent l'appeler : c'est la liste `origins` de `config.php`, qui contient `https://pierreribeaucourt.github.io` et `https://localhost`, l'adresse de l'app Android.
- Rien n'est indexé (`X-Robots-Tag`, `robots.txt`). Un compte ne se crée qu'avec un code d'invitation.

## Sur le serveur

| Chemin | Contenu |
|---|---|
| `~/nest.ribeaucourt.fr/` | `api/index.php`, `.htaccess`, `robots.txt` |
| `~/nest-server/src/` | le code de l'API |
| `~/nest-server/config.php` | accès à la base et adresses autorisées. En `chmod 600`, jamais dans le dépôt |
| `~/nest-sauvegardes/` | une archive de la base par nuit, gardée 30 jours |

## Installer, une fois

1. `scp server/bin/install.sh jdr-o2switch:nest-install.sh`, puis `ssh jdr-o2switch "bash nest-install.sh"`. Le script crée le sous-domaine, la base, son utilisateur et `config.php`. Le mot de passe de la base est tiré au hasard et n'est jamais affiché.
2. Le certificat HTTPS ne se pose pas tout seul, car ce compte n'a pas d'AutoSSL. Il faut aller dans cPanel › Sécurité › Let's Encrypt™ SSL, trouver la ligne `nest.ribeaucourt.fr` et cliquer « + Issue ».
3. `bash scripts/deploy-o2switch.sh`. Ensuite, https://nest.ribeaucourt.fr/api/head doit répondre `{"error":"auth"}`.
4. `ssh jdr-o2switch "php nest-server/bin/code.php invitation"`. Le code s'entre dans l'app : Réglages › « Créer un compte ou se connecter », onglet « Créer un compte ».
5. Pour la sauvegarde de nuit, ajouter une ligne au crontab sans écraser les autres : le crontab est partagé avec les autres projets du compte.
   ```sh
   ssh jdr-o2switch
   crontab -l > ~/crontab-avant-nest-$(date +%F).txt && wc -l ~/crontab-avant-nest-*.txt   # la copie ne doit pas être vide
   (cat ~/crontab-avant-nest-$(date +%F).txt; echo '27 3 * * * /bin/bash $HOME/nest-server/bin/sauvegarder.sh --silencieux') | crontab -
   crontab -l | wc -l    # une ligne de plus qu'avant
   ```

## Commandes (en SSH, dans `~/nest-server`)

```sh
php bin/code.php invitation            # code pour créer un compte (valable 7 jours, une seule fois)
php bin/code.php mot-de-passe EMAIL    # code pour choisir un nouveau mot de passe (valable 24 h)
php bin/code.php comptes               # comptes, nombre d'objets, appareils connectés
php bin/code.php supprimer EMAIL       # supprime un compte et ses données
bash bin/sauvegarder.sh                # sauvegarde tout de suite
```

## Mettre à jour

`bash scripts/deploy-o2switch.sh` envoie le code par SSH (hôte `jdr-o2switch`, ou celui de `NEST_SSH`) et complète les tables. Le script ne touche pas à `config.php`.

## Synchro

- Chaque écriture d'un compte reçoit le numéro suivant, `users.seq`. Le compte est verrouillé pendant l'envoi.
- Un appareil retient le dernier numéro reçu et demande la suite avec `GET /api/pull?since=N`.
- Tant que l'app est à l'écran, elle relève toutes les quelques secondes le dernier numéro du serveur (`GET /api/head`). S'il a bougé, la synchro part.
