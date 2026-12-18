<?php
// API de Nest : comptes et synchro des données.
// L'app garde tout sur l'appareil ; le serveur relaie les changements entre appareils et en garde une copie.
declare(strict_types=1);

require __DIR__ . '/lib.php';

const SESSION_DAYS = 365;      // une session inutilisée pendant un an se ferme
const PULL_LIMIT = 1000;
const PUSH_LIMIT = 500;
const RECORD_MAX = 1_000_000;  // octets par objet

function reply(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $code): never
{
    reply($status, ['error' => $code]);
}

/** Corps JSON de la requête. En objets : un {} vide reste un objet une fois réécrit. */
function body(): object
{
    $in = json_decode(file_get_contents('php://input') ?: '', false);
    if (!$in instanceof stdClass) fail(400, 'input');
    return $in;
}

function client_ip(): string
{
    return substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45);
}

// --- Freins contre les essais en série -----------------------------------------

/** 10 échecs en 15 min depuis une adresse IP, ou 5 sur un même e-mail : on attend. */
function throttle(?string $email): void
{
    $ip = one('SELECT COUNT(*) n FROM attempts WHERE ip = ? AND at > UTC_TIMESTAMP() - INTERVAL 15 MINUTE', [client_ip()]);
    $em = $email === null ? ['n' => 0]
        : one('SELECT COUNT(*) n FROM attempts WHERE email = ? AND at > UTC_TIMESTAMP() - INTERVAL 15 MINUTE', [$email]);
    if ($ip['n'] >= 10 || $em['n'] >= 5) fail(429, 'rate');
}

function failed(?string $email): void
{
    q('INSERT INTO attempts (ip, email) VALUES (?, ?)', [client_ip(), $email]);
    q('DELETE FROM attempts WHERE at < UTC_TIMESTAMP() - INTERVAL 1 DAY');
}

// --- Sessions -------------------------------------------------------------

function open_session(array $user): never
{
    $token = bin2hex(random_bytes(32));
    q('INSERT INTO tokens (hash, user_id, agent) VALUES (?, ?, ?)', [
        hash('sha256', $token, true),
        $user['id'],
        substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 200),
    ]);
    reply(200, ['token' => $token, 'user' => ['id' => $user['id'], 'email' => $user['email']]]);
}

function bearer(): string
{
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($h === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) if (strcasecmp($k, 'Authorization') === 0) $h = $v;
    }
    return preg_match('/^Bearer\s+([0-9a-f]{64})$/i', trim($h), $m) ? strtolower($m[1]) : '';
}

/** Le compte de la requête, ou 401. */
function user(): array
{
    static $user;
    if ($user) return $user;
    $token = bearer();
    if ($token === '') fail(401, 'auth');
    $hash = hash('sha256', $token, true);
    $row = one(
        'SELECT u.id, u.email, u.seq, t.used_at < UTC_TIMESTAMP() - INTERVAL 1 DAY AS stale,
                t.used_at < UTC_TIMESTAMP() - INTERVAL ' . SESSION_DAYS . ' DAY AS expired
         FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ?',
        [$hash],
    );
    if (!$row || $row['expired']) {
        if ($row) q('DELETE FROM tokens WHERE hash = ?', [$hash]);
        fail(401, 'auth');
    }
    // Une écriture par jour au plus : le relevé toutes les quelques secondes ne touche pas à la base.
    if ($row['stale']) q('UPDATE tokens SET used_at = UTC_TIMESTAMP() WHERE hash = ?', [$hash]);
    return $user = $row;
}

// --- Comptes --------------------------------------------------------------

function login(): never
{
    $in = body();
    $email = norm_email((string) ($in->email ?? ''));
    $password = (string) ($in->password ?? '');
    throttle($email);
    $u = one('SELECT id, email, pass_hash FROM users WHERE email = ?', [$email]);
    $hash = $u['pass_hash'] ?? null;
    // Compte inconnu : un calcul aussi long qu'une vérification, pour ne pas le trahir par la durée.
    $ok = $hash !== null ? password_verify($password, $hash) : (password_hash($password, PASSWORD_ARGON2ID) && false);
    if (!$u || !$ok) {
        failed($email);
        fail(400, 'credentials');
    }
    if (password_needs_rehash($u['pass_hash'], PASSWORD_ARGON2ID)) {
        q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_ARGON2ID), $u['id']]);
    }
    open_session($u);
}

/** Créer un compte avec un code d'invitation, ou changer son mot de passe avec un code de remise. */
function signup(): never
{
    $in = body();
    $email = norm_email((string) ($in->email ?? ''));
    $password = (string) ($in->password ?? '');
    $code = (string) ($in->code ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) fail(400, 'email');
    if (mb_strlen($password) < 8 || strlen($password) > 200) fail(400, 'password');
    throttle($email);

    $pdo = db();
    $pdo->beginTransaction();
    $c = one('SELECT hash, kind, email FROM codes WHERE hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP() FOR UPDATE', [code_hash($code)]);
    $existing = one('SELECT id, email FROM users WHERE email = ?', [$email]);
    if (!$c || ($c['kind'] === 'reset' && $c['email'] !== $email)) {
        $pdo->rollBack();
        failed($email);
        fail(400, 'code');
    }
    $hash = password_hash($password, PASSWORD_ARGON2ID);
    if ($c['kind'] === 'invite') {
        if ($existing) {
            $pdo->rollBack();
            fail(409, 'exists');
        }
        $user = ['id' => uuid(), 'email' => $email];
        q('INSERT INTO users (id, email, pass_hash) VALUES (?, ?, ?)', [$user['id'], $email, $hash]);
    } else {
        if (!$existing) {
            $pdo->rollBack();
            fail(400, 'code');
        }
        $user = $existing;
        q('UPDATE users SET pass_hash = ? WHERE id = ?', [$hash, $user['id']]);
        // Nouveau mot de passe : les autres appareils devront se reconnecter.
        q('DELETE FROM tokens WHERE user_id = ?', [$user['id']]);
    }
    q('UPDATE codes SET used_at = UTC_TIMESTAMP() WHERE hash = ?', [$c['hash']]);
    $pdo->commit();
    open_session($user);
}

function logout(): never
{
    $token = bearer();
    if ($token !== '') q('DELETE FROM tokens WHERE hash = ?', [hash('sha256', $token, true)]);
    reply(200, ['ok' => true]);
}

function me(): never
{
    $u = user();
    reply(200, ['user' => ['id' => $u['id'], 'email' => $u['email']]]);
}

// --- Synchro ----------------------------------------------------------------

/**
 * Enregistre des objets. Chaque écriture reçoit le numéro suivant du compte ; le compte est
 * verrouillé pendant l'envoi, si bien qu'un appareil qui lit jusqu'au numéro N a reçu tout ce qui précède.
 */
function push(): never
{
    $u = user();
    $rows = body()->rows ?? null;
    if (!is_array($rows) || count($rows) > PUSH_LIMIT) fail(400, 'input');
    $clean = [];
    foreach ($rows as $r) {
        if (!$r instanceof stdClass) fail(400, 'input');
        $id = $r->id ?? null;
        $collection = $r->collection ?? null;
        if (!is_string($id) || $id === '' || strlen($id) > 255) fail(400, 'input');
        if (!is_string($collection) || !preg_match('/^[A-Za-z]{1,40}$/', $collection)) fail(400, 'input');
        $deleted = !empty($r->deleted);
        $data = $r->data ?? new stdClass();
        if (!$data instanceof stdClass) fail(400, 'input');
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false || strlen($json) > RECORD_MAX) fail(400, 'input');
        $at = is_int($data->updatedAt ?? null) || is_float($data->updatedAt ?? null) ? (float) $data->updatedAt : 0.0;
        $clean[] = [$id, $collection, $json, $deleted ? 1 : 0, !empty($r->merge), $at];
    }
    if (!$clean) reply(200, ['seq' => (int) $u['seq']]);

    $pdo = db();
    $pdo->beginTransaction();
    $seq = (int) one('SELECT seq FROM users WHERE id = ? FOR UPDATE', [$u['id']])['seq'];
    $st = $pdo->prepare(
        'INSERT INTO records (user_id, id, collection, data, deleted, seq) VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE collection = VALUES(collection), data = VALUES(data), deleted = VALUES(deleted), seq = VALUES(seq)',
    );
    // « merge » : tout le contenu d'un appareil, envoyé d'un bloc (passage à un compte).
    // Là, la version la plus récente gagne : un vieil objet ne recouvre pas une modification faite
    // depuis sur un autre appareil, ni ne ressuscite un objet supprimé. La version gardée reçoit un
    // nouveau numéro, pour que l'appareil qui l'envoyait la reçoive à son tour.
    $current = $pdo->prepare("SELECT JSON_VALUE(data, '$.updatedAt') + 0 AS at FROM records WHERE user_id = ? AND id = ?");
    $bump = $pdo->prepare('UPDATE records SET seq = ? WHERE user_id = ? AND id = ?');
    $kept = 0;
    foreach ($clean as [$id, $collection, $json, $deleted, $merge, $at]) {
        if ($merge) {
            $current->execute([$u['id'], $id]);
            $cur = $current->fetch();
            $current->closeCursor();
            if ($cur && (float) $cur['at'] > $at) {
                $bump->execute([++$seq, $u['id'], $id]);
                $kept++;
                continue;
            }
        }
        $st->execute([$u['id'], $id, $collection, $json, $deleted, ++$seq]);
    }
    q('UPDATE users SET seq = ? WHERE id = ?', [$seq, $u['id']]);
    $pdo->commit();
    reply(200, ['seq' => $seq, 'kept' => $kept]);
}

/** Les écritures postérieures au numéro « since », dans l'ordre. Les objets sont renvoyés tels que stockés. */
function pull(): never
{
    $u = user();
    $since = max(0, (int) ($_GET['since'] ?? 0));
    $st = q(
        'SELECT id, collection, data, deleted, seq FROM records WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ' . (PULL_LIMIT + 1),
        [$u['id'], $since],
    );
    $out = [];
    $more = false;
    while ($r = $st->fetch()) {
        if (count($out) === PULL_LIMIT) {
            $more = true;
            break;
        }
        $out[] = '{"id":' . json_encode($r['id'], JSON_UNESCAPED_UNICODE)
            . ',"collection":' . json_encode($r['collection'])
            . ',"data":' . $r['data']
            . ',"deleted":' . ($r['deleted'] ? 'true' : 'false')
            . ',"seq":' . $r['seq'] . '}';
    }
    http_response_code(200);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"rows":[' . implode(',', $out) . '],"more":' . ($more ? 'true' : 'false') . '}';
    exit;
}

/** Le dernier numéro d'écriture du compte : l'app le relève toutes les quelques secondes. */
function head(): never
{
    reply(200, ['seq' => (int) user()['seq']]);
}

// --- Aiguillage ------------------------------------------------------------

// Les en-têtes de sécurité et « noindex » viennent du .htaccess du site.
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$route = trim((string) preg_replace('#^.*?/api(?=/|$)#', '', $path), '/');

try {
    // L'app est servie ailleurs (GitHub Pages, et https://localhost dans l'app Android) : le navigateur
    // ne l'autorise à appeler l'API que si l'API nomme son adresse. Les autres sites n'ont pas accès.
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, config()['origins'] ?? [], true)) {
        header("Access-Control-Allow-Origin: $origin");
        header('Access-Control-Allow-Headers: Authorization, Content-Type');
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Max-Age: 86400');
    }
    header('Vary: Origin');
    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
    match ("$method $route") {
        'POST auth/login' => login(),
        'POST auth/signup' => signup(),
        'POST auth/logout' => logout(),
        'GET auth/me' => me(),
        'POST push' => push(),
        'GET pull' => pull(),
        'GET head' => head(),
        default => fail(404, 'route'),
    };
} catch (Throwable $e) {
    try {
        if (db()->inTransaction()) db()->rollBack();
    } catch (Throwable) {
    }
    error_log('nest: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    fail(500, 'server');
}
