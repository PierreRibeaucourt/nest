#!/usr/bin/env bash
# Première installation sur o2switch, à lancer une fois en SSH : bash ~/nest-install.sh
# Crée le sous-domaine, la base et son utilisateur, et ~/nest-server/config.php.
# Le mot de passe de la base est tiré au hasard ici et n'est jamais affiché.
# Idempotent : ce qui existe déjà est laissé tel quel.
set -euo pipefail
ACCOUNT=$(whoami)
DOMAIN=ribeaucourt.fr
SUB=nest
DB="${ACCOUNT}_nest"
DIR="$HOME/nest-server"

mkdir -p "$DIR"
chmod 700 "$DIR"

if uapi DomainInfo list_domains | grep -q "$SUB.$DOMAIN"; then
  echo "Sous-domaine $SUB.$DOMAIN : déjà là."
else
  uapi SubDomain addsubdomain domain="$SUB" rootdomain="$DOMAIN" dir="$SUB.$DOMAIN" | grep -q "status: 1" \
    && echo "Sous-domaine $SUB.$DOMAIN : créé." || { echo "Échec de la création du sous-domaine."; exit 1; }
fi

if [ -f "$DIR/config.php" ]; then
  echo "Réglages : déjà là ($DIR/config.php)."
else
  PASS=$(openssl rand -base64 33 | tr -d '/+=' | cut -c1-32)
  uapi Mysql create_database name="$DB" | grep -q "status: 1" || { echo "Échec : base $DB."; exit 1; }
  uapi Mysql create_user name="$DB" password="$PASS" | grep -q "status: 1" || { echo "Échec : utilisateur $DB."; exit 1; }
  uapi Mysql set_privileges_on_database user="$DB" database="$DB" privileges="ALL PRIVILEGES" | grep -q "status: 1" \
    || { echo "Échec : droits sur $DB."; exit 1; }
  umask 077
  cat > "$DIR/config.php" <<PHP
<?php
// Réglages du serveur Nest : lisibles par ce seul compte (chmod 600), jamais dans le dépôt.
return [
    'db' => ['host' => 'localhost', 'name' => '$DB', 'user' => '$DB', 'pass' => '$PASS'],
    // Seuls le site (GitHub Pages) et l'app Android peuvent appeler l'API.
    'origins' => ['https://pierreribeaucourt.github.io', 'https://localhost'],
];
PHP
  chmod 600 "$DIR/config.php"
  echo "Base $DB et réglages : créés."
fi

echo "Certificat HTTPS : à poser dans cPanel › Sécurité › Let's Encrypt™ SSL, ligne $SUB.$DOMAIN, « + Issue »."
