#!/usr/bin/env bash
# Sauvegarde de Nest : la base, une archive par nuit, gardée 30 jours.
# Crontab (o2switch) : 27 3 * * * /bin/bash $HOME/nest-server/bin/sauvegarder.sh --silencieux
# Le crontab ne connaît que /usr/bin:/bin ; php et mariadb-dump sont aussi dans /usr/local/bin.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
DIR="$HOME/nest-server"
OUT="$HOME/nest-sauvegardes"
STAMP=$(date +%Y-%m-%d)
mkdir -p "$OUT"
chmod 700 "$OUT"

# Identifiants de la base lus dans config.php, passés par un fichier temporaire privé : jamais en argument visible.
CNF=$(mktemp)
TMP=$(mktemp -d)
trap 'rm -f "$CNF"; rm -rf "$TMP"' EXIT
chmod 600 "$CNF"
php -r '$c = (require $argv[1])["db"]; printf("[client]\nhost=%s\nuser=%s\npassword=\"%s\"\n", $c["host"], $c["user"], $c["pass"]);' "$DIR/config.php" > "$CNF"
DB=$(php -r 'echo (require $argv[1])["db"]["name"];' "$DIR/config.php")

mariadb-dump --defaults-extra-file="$CNF" --single-transaction --quick "$DB" > "$TMP/base.sql"
tar -czf "$OUT/nest-$STAMP.tgz" -C "$TMP" base.sql
chmod 600 "$OUT/nest-$STAMP.tgz"
find "$OUT" -name 'nest-*.tgz' -mtime +30 -delete

[ "${1:-}" = "--silencieux" ] || echo "Sauvegarde : $OUT/nest-$STAMP.tgz ($(du -h "$OUT/nest-$STAMP.tgz" | cut -f1))"
