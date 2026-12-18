#!/usr/bin/env bash
# Envoie le serveur de Nest sur o2switch : le code PHP dans ~/nest-server, la porte d'entrée de
# l'API dans ~/nest.ribeaucourt.fr. Le site, lui, part sur GitHub Pages à chaque envoi sur main.
# Ne touche jamais aux réglages (~/nest-server/config.php).
# Usage : bash scripts/deploy-o2switch.sh   (accès SSH « jdr-o2switch », ou NEST_SSH=autre-hote)
set -euo pipefail
HOST=${NEST_SSH:-jdr-o2switch}
cd "$(dirname "$0")/.."

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tar -czf "$tmp/nest-public.tgz" -C server/public .
tar -czf "$tmp/nest-server.tgz" -C server src bin schema.sql config.example.php
scp -q "$tmp"/nest-*.tgz "$HOST":

ssh "$HOST" 'bash -s' <<'REMOTE'
set -euo pipefail
cd ~
test -f nest-server/config.php || { echo "Pas de ~/nest-server/config.php : lancer d'abord l'installation."; exit 1; }
tar -xzf nest-server.tgz -C nest-server
chmod 600 nest-server/config.php
php nest-server/bin/schema.php
mkdir -p nest.ribeaucourt.fr
tar -xzf nest-public.tgz -C nest.ribeaucourt.fr
rm -f nest-public.tgz nest-server.tgz
echo "Serveur déployé."
REMOTE
