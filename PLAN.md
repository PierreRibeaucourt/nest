# Nest : plan de la V1

> État au 18 décembre 2026 : **le code de la V1 est écrit** (étapes 1 à 8 du § 8), testé dans le navigateur. Maquettes : [la toile](https://claude.ai/artifact/AyxCTzTKidncNg8ZCgfdgB), sources dans [maquettes/](maquettes/). Le même jour, tout est mis en ligne : le site sur GitHub Pages, le premier APK signé dans les Releases, le serveur sur `nest.ribeaucourt.fr` avec sa sauvegarde de nuit. Reste le certificat HTTPS du serveur (un clic dans cPanel) et l'essai sur le téléphone (étape 9). La marche à suivre est dans le [README](README.md).

---

## 1. Décisions prises

| Sujet | Décision |
|---|---|
| Nom | **Nest** (« nid » en anglais) |
| Pour qui | **Ta femme seule**, un compte. Pas de foyer partagé pour l'instant |
| Type d'app | **App Android** (Capacitor) autour d'une interface web React, la même pile que Mijote. Raison : les rappels doivent sonner **hors ligne**, ce qu'une PWA ne sait pas faire |
| Rappels | **Notifications locales**, programmées dans le téléphone : elles sonnent sans réseau, app fermée, après un redémarrage |
| Mises à jour | L'APK s'installe **une fois**. L'interface se met à jour seule, sans réinstaller (§ 3). Un nouvel APK seulement si la partie native change, ce qui sera rare |
| Sauvegarde | Compte et synchro sur **o2switch**, comme Mijote : `https://nest.ribeaucourt.fr/api`. Rien n'est perdu si le téléphone casse |
| Ordinateur | Version web sur `https://pierreribeaucourt.github.io/nest/`, avec la même mise en page large que Mijote. **Pas de rappels sur l'ordinateur** |
| Vues | **Liste** (par jour, slider de catégories), **détail** d'une tâche, **agenda** (mois, un point par tâche) |
| Récurrente non faite | Elle **reste « En retard »** jusqu'à ce qu'on la coche ou qu'on la passe. Les retards ne s'empilent pas : seul le dernier oubli reste |
| Heure | **Facultative**. Sans heure, la tâche est « dans la journée » |
| Urgent | Icône **« ! » rouge devant le nom** dans la liste. Dans l'agenda, le point devient un « ! » de la couleur de la catégorie. En tête de leur jour |
| Style | Celui de Mijote (fond crème, encre brune, Fraunces + DM Sans, mode sombre automatique), avec un accent **prune**. Aucun emoji, de vraies icônes (Lucide), pas de barre colorée à gauche des encarts |
| Ressenti | **Satisfaisant, de la dopamine, des animations** (§ 6). Récompenses retenues : **fête de fin de journée** et **bilan de la semaine** façon « Whoah, regarde tout ce que t'as fait ! ». Pas de sons, pas de série de jours |
| Code | Dépôt GitHub **public** `nest` (comme Mijote, pour GitHub Pages gratuit). Les données restent privées sur o2switch |

**Choix par défaut, pas encore discutés** (à corriger si besoin) :
- La semaine commence le lundi.
- Catégories de départ : Lessive, Ménage, Rangement, Valises, Rendez-vous. Toutes modifiables.
- Une tâche peut n'avoir **aucune date** : elle va dans « Un de ces jours », en bas de la liste.
- Quand toutes les sous-tâches sont cochées, la tâche se coche toute seule, avec « Annuler » quelques secondes.
- Modifier une tâche récurrente modifie toute la série. « Reporter » déplace seulement cette fois-ci.
- Une tâche avec une heure reçoit par défaut un rappel « à l'heure pile » ; une tâche sans heure, aucun.
- En plus des fréquences fixes, une fréquence **« après la dernière fois »** : « nettoyer le frigo tous les 15 jours après la dernière fois ». La prochaine date se compte depuis le jour où c'est fait.
- Gestes sur une ligne : glisser vers la droite = fait, vers la gauche = reporter à demain.

---

## 2. À faire de ton côté

**Avant l'étape 5 (premier APK), 5 min :**
- Rien à installer sur ton PC : GitHub construit l'APK.
- Garder en lieu sûr (gestionnaire de mots de passe) le **fichier de signature** que je générerai, et son mot de passe. Je le mettrai aussi en secret du dépôt. S'il est perdu, on ne peut plus mettre l'APK à jour par-dessus : il faudrait désinstaller, et les données reviendraient par la synchro.

**Sur le téléphone de ta femme, une fois :**
1. Ouvrir le lien de l'APK dans Chrome, accepter « Installer des applis inconnues » pour Chrome.
2. Ouvrir Nest, accepter les notifications et les « alarmes et rappels ».
3. Selon la marque (Samsung, Xiaomi…), passer Nest en batterie « Non optimisée ». Sinon Android peut retarder les rappels. L'app guidera ce réglage.

**Le serveur :** comme pour Mijote, il faudra demander à la main le certificat Let's Encrypt du sous-domaine dans cPanel (pas d'AutoSSL sur ce compte).

**En 2027 :** Google va exiger que les apps installées hors Play Store viennent d'un développeur identifié. Un compte gratuit « distribution limitée » suffira pour quelques appareils : on y enregistrera Nest et sa clé de signature. Les mises à jour de l'interface ne sont pas concernées, puisqu'elles n'installent pas d'APK.

---

## 3. Architecture

### Technologies

Reprises de Mijote : Vite, React, TypeScript, Tailwind 4, Dexie (base locale), motion (animations), Lucide (icônes), Vitest.

En plus, pour le téléphone :
- **Capacitor** : l'enveloppe Android qui affiche l'interface web et donne accès au natif.
- **@capacitor/local-notifications** : rappels programmés dans le téléphone, avec boutons d'action ; restaurés après un redémarrage.
- **@capacitor/haptics** : vraie vibration, plus fine que celle du navigateur.
- **@capgo/capacitor-updater**, en mode manuel, sans le service payant de Capgo : mise à jour de l'interface.

### Rappels hors ligne

- À chaque ouverture de l'app et à chaque modification, Nest recalcule les rappels des **30 prochains jours** et les reprogramme. La limite d'Android est d'environ 500 alarmes ; on reste en dessous.
- Une alarme de garde à la fin de la fenêtre : « Ouvre Nest pour garder tes rappels ». Elle ne sonnera que si l'app n'a pas été ouverte pendant un mois.
- Alarmes exactes (`USE_EXACT_ALARM`, permis hors Play Store) : le rappel sonne à la minute près.
- Deux boutons dans la notification : **« Fait »** et **« Dans 1 h »**. À vérifier sur le téléphone : selon Android, « Fait » ouvrira peut-être l'app une seconde.
- Une modification faite sur l'ordinateur ne change les rappels du téléphone qu'à sa prochaine synchro.

### Mises à jour sans réinstaller l'APK

1. À chaque envoi sur `main`, GitHub Actions construit l'interface et la publie sur GitHub Pages : la version ordinateur, plus un `update.json` et le paquet zippé de l'interface.
2. À l'ouverture et au retour au premier plan, l'app lit `update.json`. Si une version plus récente existe, elle télécharge le paquet en fond (quelques centaines de Ko).
3. Elle l'applique au prochain moment calme (app passée en arrière-plan), jamais pendant une saisie, comme Mijote.
4. Si la nouvelle version ne démarre pas, l'app revient seule à la précédente : la nouvelle doit confirmer qu'elle est bien lancée (`notifyAppReady`).
5. `update.json` indique aussi la version native requise. Si un nouvel APK est nécessaire, un bandeau « Nouvelle version à installer » propose de le télécharger. On touche, Android confirme, les données restent.

### Construction de l'APK

GitHub Actions, sur demande ou quand `native-version.json` change : build web, `npx cap sync android`, Gradle, signature avec la clé gardée en secret du dépôt. L'APK est publié en **Release GitHub**, avec un lien fixe vers la dernière version.

### Serveur et synchro

- Copie du serveur de Mijote (PHP 8.3, MariaDB) sur un nouveau sous-domaine `nest.ribeaucourt.fr`, base à part. Comptes, sessions, codes d'invitation, objets rangés par collection : même fonctionnement, même synchro par numéro de séquence. Pas de photos, pas de Gemini.
- Hors ligne d'abord : tout est lu et écrit dans la base locale ; la synchro envoie et reçoit quand le réseau revient.
- Sauvegarde de nuit en crontab, ajoutée **sans jamais remplacer le crontab partagé** : copie vérifiée avant, comptage des lignes après.

---

## 4. Modèle de données

| Collection | Champs |
|---|---|
| `categories` | `id`, `name`, `color` (clé de la palette, § 6), `order` |
| `tasks` | `id`, `title`, `categoryId` (ou rien), `urgent`, `date` (AAAA-MM-JJ ou rien), `time` (HH:MM ou rien), `repeat` (ou rien), `reminders[]`, `subtasks[]` (`id`, `text`), `createdAt`, `updatedAt` |
| `occurrences` | Une ligne seulement quand il se passe quelque chose sur une date précise : `id` = `tâche@date`, `status` (`done`, `skipped`), `doneAt`, `movedTo` (report), `checked[]` (sous-tâches cochées cette fois-ci) |

**`repeat`** : `unit` (jour, semaine, mois, an), `every` (1, 2, 3…), `weekdays` (pour les semaines, plusieurs jours possibles), `monthly` (« le 12 » ou « le 2e samedi »), `from` (`schedule` = calendrier fixe, `done` = après la dernière fois), `until` (facultatif).

**`reminders`** : `{ before: minutes }` pour une tâche avec heure (0, 10, 30, 60, 1 440…) ; `{ day: 0 | -1, at: 'HH:MM' }` pour une tâche sans heure (le matin même à 8 h, la veille à 20 h ; heures par défaut réglables).

**Règles :**
- Les sous-tâches d'une récurrente se remettent à zéro à chaque fois : leur état vit dans `occurrences`.
- « En retard » : pour chaque tâche, la dernière date passée sans `done` ni `skipped`, si aucune date plus récente n'a été faite. Une tâche unique passée et non faite aussi.
- Le moteur de récurrence (occurrences, retards, reports, « après la dernière fois », horaires des rappels) est un module pur, **testé avec Vitest** : c'est le cœur de l'app.

---

## 5. Écrans

### Navigation

Deux onglets en bas : **Tâches** et **Agenda**. Réglages en haut à droite, comme dans Mijote. Sur l'ordinateur, la barre latérale de Mijote.

### 5.1 Tâches (la liste)

- En haut : le titre, l'**anneau du jour** (« 3 sur 5 ») et le **slider des catégories** : « Toutes », puis une pastille par catégorie, avec sa couleur, et « + » à la fin. Appui long sur une pastille : renommer, changer la couleur, déplacer, supprimer (ses tâches passent « sans catégorie »).
- Groupes : **En retard**, **Aujourd'hui**, **Demain**, puis les jours de la semaine par leur nom, puis **Plus tard**, puis **Un de ces jours** (sans date). Une récurrente n'apparaît qu'à sa prochaine date.
- Une ligne : un rond de la couleur de la catégorie (à cocher), le « ! » rouge si urgent, le nom. À droite, l'heure, ou l'avancement des sous-tâches (« 2/9 »).
- Toucher le rond coche la tâche ; toucher la ligne ouvre son détail. Glisser à droite : fait ; à gauche : demain.
- Les tâches faites du jour glissent en bas de leur groupe, barrées.
- En bas, un champ « Ajouter une tâche », comme dans Mijote. Il crée la tâche dans la catégorie du filtre actif, avec des pastilles de date rapides (Aujourd'hui, Demain, Ce week-end, Sans date, Choisir…).

### 5.2 Détail d'une tâche

- Le **nom** en grand (Fraunces), modifiable sur place.
- **Catégorie** : les pastilles, une seule choisie.
- **Date** : « Mercredi 23 ». Un volet s'ouvre avec des raccourcis et un calendrier.
- **Heure**, facultative : « À 18:00 » ou « Dans la journée ». Son volet propose des raccourcis (dans 30 min, 1 h, 2 h pour une tâche d'aujourd'hui ; matin, midi, après-midi, fin de journée, soir) et deux roues, heures et minutes de 5 en 5, pour une heure au choix.
- **Répéter** : Jamais, Tous les jours, Toutes les semaines, Toutes les 2 semaines, Tous les mois, Personnaliser… La règle s'écrit en clair : « Tous les mercredis », « Toutes les 2 semaines, le samedi », « Le premier samedi du mois », « Tous les 15 jours après la dernière fois ».
- **Rappels** : une pastille par rappel (« À l'heure », « 1 h avant », « La veille à 20 h », « 2 jours avant à 21 h »…), plus « + ». Le volet montre les rappels prévus (une croix pour en retirer un), des raccourcis (avec une heure : à l'heure, 10 min, 30 min, 1 h, 2 h avant, la veille ; sans heure : le matin même, la veille, 2 jours avant) et trois roues pour un moment au choix : le jour (du jour même à une semaine avant), l'heure, les minutes.
- **Urgent** : un interrupteur.
- **Sous-tâches** : la checklist, avec une fine jauge d'avancement. Un champ pour en ajouter, appui long pour les réordonner. Sur une récurrente : « cochées pour cette fois ».
- En bas : un grand bouton **« C'est fait »**. À côté : **Reporter** (demain, ce week-end, choisir) et, pour une récurrente, **Passer cette fois**. Dans le menu « … » : Dupliquer (une valise refaite pour les prochaines vacances, par exemple), Supprimer.
- Pour une récurrente, une ligne discrète : « Faite 12 fois · la dernière, mercredi dernier ».

### 5.3 Agenda

- Le mois en grille ; on glisse pour changer de mois ; un bouton revient à aujourd'hui.
- Dans chaque jour, un point par tâche, de la couleur de sa catégorie. Une tâche à faire est un anneau, une tâche faite un point plein. Une urgente est un « ! » de la couleur de sa catégorie, toujours montrée en premier. Au-delà de 4 tâches : 3 points puis « +2 ». Un jour où tout est fait prend une pastille discrète derrière son chiffre.
- Au toucher d'un jour, sa liste s'affiche sous la grille : mêmes lignes que dans la vue Tâches, à cocher. Une ligne ouvre le détail ; « + » ajoute une tâche ce jour-là.
- Sur l'ordinateur, la grille est assez large pour écrire les noms dans les cases.

### 5.4 Bilan de la semaine

- Le dimanche à 19 h (réglable), une notification : « Ta semaine dans Nest ».
- Écran plein : **« Whoah, regarde tout ce que t'as fait ! »**, puis le nombre de tâches faites, qui défile de 0 jusqu'au total.
- Puis, une à une, les barres de chaque catégorie qui poussent, dans sa couleur. Puis les faits marquants : « Ta plus grosse journée : jeudi, 7 tâches », « 3 urgences réglées », « Valise Léonard bouclée ».
- Toujours positif, jamais de comparaison qui culpabilise. Une semaine creuse reçoit un mot doux, pas un zéro en grand.
- On le retrouve aussi depuis l'agenda, pour les semaines passées.

### 5.5 Réglages

Compte et synchro ; heures par défaut des rappels sans heure (8 h, 20 h) ; jour et heure du bilan ; catégories ; vibrations ; version et mises à jour ; export de secours.

---

## 6. Design et animations

### Couleurs

- Les jetons de Mijote (`--bg`, `--surface`, `--ink`…), avec l'accent prune : clair vers `#7a3f5e`, une teinte plus lumineuse en sombre. Le réglage fin se fera sur les maquettes.
- Un rouge « urgent » bien distinct du prune.
- Une **palette de 10 couleurs de catégorie**, accordées au fond crème et au mode sombre, assez éloignées les unes des autres pour se reconnaître en petits points. On choisit dans la palette, pas dans un sélecteur libre.

### La dopamine vient du mouvement, pas d'éléments en plus

| Moment | Ce qui se passe |
|---|---|
| Cocher | Le rond se remplit de la couleur de la catégorie avec un ressort, la coche se dessine au trait, vibration courte. Le barré se trace de gauche à droite, puis la ligne glisse en bas de son groupe |
| Anneau du jour | Il avance avec un léger rebond, le chiffre défile |
| Sous-tâches | La jauge se remplit ; à la dernière, la tâche se coche toute seule avec un petit éclat |
| « C'est fait » (détail) | Le bouton se transforme en coche, l'écran revient à la liste, et la ligne s'y coche sous les yeux |
| Journée bouclée | Dernière tâche du jour cochée : l'anneau se ferme, confettis aux couleurs des catégories (la gerbe de Mijote, en plus généreux), double vibration et un mot (« Journée bouclée », avec des variantes) |
| Agenda | Les anneaux se remplissent ; un jour tout fait prend une pastille |
| Bilan | Compteur qui défile, barres qui poussent une à une, faits marquants qui arrivent en cascade |

Toutes les animations respectent le réglage « réduire les animations » du téléphone.

---

## 7. Hors V1, pour plus tard

- Foyer partagé (vous deux, « qui s'en charge »).
- Modifier une seule fois une tâche récurrente (« cette fois-ci seulement ») au-delà du report.
- Widget d'écran d'accueil Android (« Aujourd'hui : 3 tâches »).

---

## 8. Étapes de construction

Fait : étapes 0 à 8 et la mise en ligne. À faire : l'étape 9.

0. **Maquettes** des écrans clés : liste, détail, agenda, journée bouclée, bilan. Fait.
1. **Socle web** : structure reprise de Mijote (routeur, volets, composants, thème prune), base locale Dexie, catégories de départ. Fait.
2. **Moteur de récurrence** et ses tests : occurrences, retards, reports, « après la dernière fois », horaires des rappels. Fait, 40 tests.
3. **Écrans** : liste et slider de catégories, détail, agenda, gestion des catégories. Fait.
4. **Animations et fête de fin de journée.** Fait.
5. **App Android** : Capacitor, notifications locales, vibration, icône ; APK signé construit par GitHub Actions. Fait : le premier APK signé a été construit par GitHub Actions le 18/12/2026.
6. **Mises à jour sans APK** : `update.json`, paquet sur GitHub Pages, retour arrière automatique. Fait.
7. **Serveur o2switch**, comptes, synchro, version ordinateur. Fait, installé et essayé avec un compte jetable.
8. **Bilan de la semaine.** Fait.
9. **Essai complet sur le téléphone** : rappels en mode avion, app fermée, après un redémarrage, batterie optimisée ; boutons « Fait » et « Dans 1 h » ; mise à jour de l'interface, puis faux plantage pour vérifier le retour arrière.

---

## 9. Limites connues et points à vérifier

- Certaines surcouches (Samsung, Xiaomi) retardent les alarmes des apps « optimisées » : à régler une fois sur le téléphone (§ 2).
- Les rappels couvrent 30 jours glissants, renouvelés à chaque ouverture.
- Pas de rappels sur l'ordinateur.
- Les boutons d'action des notifications : leur comportement app fermée est à vérifier sur le téléphone.
