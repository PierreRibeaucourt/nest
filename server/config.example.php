<?php
// Réglages du serveur Nest. Copié en config.php à l'installation, hors du dossier public,
// lisible par le seul compte (chmod 600). Ce fichier d'exemple ne contient aucun secret.
return [
    'db' => [
        'host' => 'localhost',
        'name' => '',
        'user' => '',
        'pass' => '',
    ],
    // Adresses d'où l'app a le droit d'appeler l'API : le site (GitHub Pages) et l'app Android.
    'origins' => ['https://pierreribeaucourt.github.io', 'https://localhost'],
];
