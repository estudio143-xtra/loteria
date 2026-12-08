<?php
if (!defined('APP')) { http_response_code(403); exit; }

date_default_timezone_set('Europe/Madrid');
@ini_set('display_errors', '0');
@ini_set('log_errors', '1');

function cfg(string $k, $d = null) {
    static $c = null;
    if ($c === null) {
        $f = getenv('LOTERIA_CONFIG') ?: __DIR__ . '/../config.php';
        $user = is_file($f) ? (require $f) : [];
        $c = (is_array($user) ? $user : []) + [
            'db_driver' => 'mysql', 'db_host' => 'localhost', 'db_name' => '', 'db_user' => '', 'db_pass' => '',
            // 'draw_year', 'draw_date' y 'entries_close' son solo para forzar un sorteo concreto (pruebas).
            // Normalmente se calculan: el sorteo activo es el próximo 22 de diciembre y las altas se cierran ese día a las 08:00 (Europe/Madrid).
            'mail_from' => 'noreply@loterias.uncutmakers.com',
            'mail_mode' => 'mail',        // mail | smtp | brevo | resend | log
            'mail_from_name' => 'Mis décimos',
            'smtp_host' => '', 'smtp_port' => 587, 'smtp_user' => '', 'smtp_pass' => '', 'smtp_secure' => 'tls', // tls | ssl | none
            'mail_api_key' => '',
            'site_url' => 'https://loterias.uncutmakers.com',
            'admin_key' => '',
            'mail_log' => sys_get_temp_dir() . '/loteria_mail.log',
            'ocr_provider' => 'none',     // none | claude | gemini
            'ocr_key' => '',
            'ocr_model' => '',
            'scan_user_daily' => 15,
            'scan_global_daily' => 300,
            'min_k' => 3,                 // mínimo de personas distintas para mostrar un dato de comunidad
            'data_dir' => __DIR__ . '/../data',
            'uploads_dir' => __DIR__ . '/../uploads',
            'session_days' => 30,
        ];
    }
    return $c[$k] ?? $d;
}

function now(): string { return gmdate('Y-m-d H:i:s'); }

/* ---------- Sorteos (uno por año) ---------- */
function draw_info(int $y): array {
    $forced = (int)cfg('draw_year') === $y;
    $date = ($forced && cfg('draw_date')) ? cfg('draw_date') : sprintf('%d-12-22', $y);
    $close = ($forced && cfg('entries_close')) ? cfg('entries_close') : $date . ' 08:00:00';
    return ['year' => $y, 'date' => $date, 'close' => $close];
}
/** Sorteo en el que se pueden añadir décimos: el próximo cuyo plazo no ha cerrado. */
function active_draw(): array {
    if (cfg('draw_year')) return draw_info((int)cfg('draw_year'));
    $y = (int)date('Y');
    $d = draw_info($y);
    return date('Y-m-d H:i:s') < $d['close'] ? $d : draw_info($y + 1);
}
function entries_open(): bool { return date('Y-m-d H:i:s') < active_draw()['close']; }

function out($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400, array $extra = []): void {
    out(['ok' => false, 'error' => $msg] + $extra, $code);
}
function body(): array {
    $raw = file_get_contents('php://input');
    $j = json_decode($raw ?: '', true);
    return is_array($j) ? $j : [];
}
function is_https(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

/* ---------- Base de datos ---------- */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $opts = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
    if (cfg('db_driver') === 'sqlite') {
        $pdo = new PDO('sqlite:' . cfg('db_name'), null, null, $opts);
        $pdo->exec('PRAGMA foreign_keys = ON');
    } else {
        $dsn = 'mysql:host=' . cfg('db_host') . ';dbname=' . cfg('db_name') . ';charset=utf8mb4';
        $pdo = new PDO($dsn, cfg('db_user'), cfg('db_pass'), $opts + [PDO::ATTR_EMULATE_PREPARES => false]);
        $pdo->exec("SET time_zone = '+00:00'");
    }
    migrate($pdo);
    return $pdo;
}

function migrate(PDO $pdo): void {
    $v = 0;
    try { $v = (int)$pdo->query("SELECT v FROM app_meta WHERE k = 'schema'")->fetchColumn(); } catch (Throwable $e) { /* primera ejecución */ }
    if ($v >= 5) return;
    if ($v < 1) migrate_v1($pdo);
    // v2: acceso con contraseña
    try { $pdo->exec("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NOT NULL DEFAULT ''"); } catch (Throwable $e) { /* ya existe */ }
    // v3: comprado por / lo tiene
    foreach (['bought_by', 'held_by'] as $col) {
        try { $pdo->exec("ALTER TABLE tickets ADD COLUMN $col VARCHAR(80) NOT NULL DEFAULT ''"); } catch (Throwable $e) { /* ya existe */ }
    }
    // v4: caché de comprobación de premios
    $sqlite = cfg('db_driver') === 'sqlite';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS prize_cache (number VARCHAR(5) NOT NULL, draw_year INT NOT NULL, status INT NOT NULL DEFAULT 0, premio DOUBLE NOT NULL DEFAULT 0, pending INT NOT NULL DEFAULT 1, fetched_at BIGINT NOT NULL, PRIMARY KEY (number, draw_year))$tail");
    // v5: recuperación de contraseña
    $id5 = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY';
    $pdo->exec("CREATE TABLE IF NOT EXISTS password_resets (id $id5, user_id INT NOT NULL, token_hash VARCHAR(64) NOT NULL, expires_at VARCHAR(19) NOT NULL, created_at VARCHAR(19) NOT NULL)$tail");
    $pdo->exec("UPDATE app_meta SET v = '5' WHERE k = 'schema'");
}

function migrate_v1(PDO $pdo): void {
    $sqlite = cfg('db_driver') === 'sqlite';
    $id = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $uint = $sqlite ? 'INTEGER' : 'INT UNSIGNED';
    $sql = [
        "CREATE TABLE IF NOT EXISTS app_meta (k VARCHAR(40) PRIMARY KEY, v VARCHAR(255) NOT NULL)$tail",
        "CREATE TABLE IF NOT EXISTS users (
            id $id, email VARCHAR(190) NOT NULL UNIQUE, created_at DATETIME NOT NULL,
            last_login_at DATETIME NULL, consent_at DATETIME NOT NULL)$tail",
        "CREATE TABLE IF NOT EXISTS login_codes (
            id $id, email VARCHAR(190) NOT NULL, code_hash CHAR(64) NOT NULL,
            expires_at DATETIME NOT NULL, attempts SMALLINT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL)$tail",
        "CREATE TABLE IF NOT EXISTS sessions (
            id $id, user_id $uint NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE,
            created_at DATETIME NOT NULL, last_used_at DATETIME NOT NULL, expires_at DATETIME NOT NULL,
            user_agent VARCHAR(200) NULL)$tail",
        "CREATE TABLE IF NOT EXISTS photos (
            id $id, user_id $uint NOT NULL, file VARCHAR(80) NOT NULL, created_at DATETIME NOT NULL,
            attached TINYINT NOT NULL DEFAULT 0)$tail",
        "CREATE TABLE IF NOT EXISTS tickets (
            id $id, user_id $uint NOT NULL, number CHAR(5) NOT NULL,
            series VARCHAR(3) NOT NULL DEFAULT '', fraction VARCHAR(2) NOT NULL DEFAULT '',
            amount DECIMAL(5,2) NOT NULL, shared_with VARCHAR(80) NOT NULL DEFAULT '',
            gift_from VARCHAR(80) NOT NULL DEFAULT '', bought_at VARCHAR(120) NOT NULL DEFAULT '',
            province CHAR(2) NOT NULL DEFAULT '', locality VARCHAR(100) NOT NULL DEFAULT '',
            notes VARCHAR(500) NOT NULL DEFAULT '', photo_id $uint NULL,
            method VARCHAR(10) NOT NULL DEFAULT 'manual', verified TINYINT NOT NULL DEFAULT 0,
            draw_year SMALLINT NOT NULL, created_at DATETIME NOT NULL)$tail",
        "CREATE TABLE IF NOT EXISTS rate_limits (k VARCHAR(120) PRIMARY KEY, n INT NOT NULL, started_at INT NOT NULL)$tail",
    ];
    $idx = [
        "CREATE INDEX idx_codes_email ON login_codes (email)",
        "CREATE INDEX idx_sessions_user ON sessions (user_id)",
        "CREATE INDEX idx_tickets_user ON tickets (user_id)",
        "CREATE INDEX idx_tickets_number ON tickets (number)",
        "CREATE INDEX idx_photos_user ON photos (user_id)",
    ];
    foreach ($sql as $q) $pdo->exec($q);
    foreach ($idx as $q) { try { $pdo->exec($q); } catch (Throwable $e) { /* ya existe */ } }
    $pdo->exec("INSERT INTO app_meta (k, v) VALUES ('schema', '1')");
}

/* ---------- Límite de peticiones ---------- */
function rate_hit(string $key, int $max, int $seconds): bool {
    $pdo = db();
    $t = time();
    $s = $pdo->prepare('SELECT n, started_at FROM rate_limits WHERE k = ?');
    $s->execute([$key]);
    $r = $s->fetch();
    if (!$r || $t - (int)$r['started_at'] >= $seconds) {
        $pdo->prepare('DELETE FROM rate_limits WHERE k = ?')->execute([$key]);
        $pdo->prepare('INSERT INTO rate_limits (k, n, started_at) VALUES (?, 1, ?)')->execute([$key, $t]);
        return true;
    }
    if ((int)$r['n'] >= $max) return false;
    $pdo->prepare('UPDATE rate_limits SET n = n + 1 WHERE k = ?')->execute([$key]);
    return true;
}
function client_key(): string { return substr(hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '?'), 0, 24); }

/* ---------- Sesión / usuario ---------- */
const SESSION_COOKIE = 'lt_s';

function current_user(): ?array {
    static $cache = false;
    if ($cache !== false) return $cache;
    $tok = $_COOKIE[SESSION_COOKIE] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/', $tok)) return $cache = null;
    $pdo = db();
    $h = hash('sha256', $tok);
    $s = $pdo->prepare('SELECT s.id sid, s.last_used_at, s.expires_at, u.id, u.email, u.created_at
        FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?');
    $s->execute([$h]);
    $r = $s->fetch();
    if (!$r || $r['expires_at'] < now()) return $cache = null;
    // sesión deslizante: se renueva 30 días desde el último uso (como mucho una vez al día)
    if (strtotime($r['last_used_at'] . ' UTC') < time() - 86400) {
        $exp = gmdate('Y-m-d H:i:s', time() + cfg('session_days') * 86400);
        $pdo->prepare('UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE id = ?')->execute([now(), $exp, $r['sid']]);
        set_session_cookie($tok);
    }
    return $cache = ['id' => (int)$r['id'], 'email' => $r['email'], 'created_at' => $r['created_at'], 'sid' => (int)$r['sid']];
}
function require_user(): array {
    $u = current_user();
    if (!$u) fail('No has iniciado sesión.', 401, ['auth' => false]);
    return $u;
}
function set_session_cookie(string $tok, bool $clear = false): void {
    setcookie(SESSION_COOKIE, $clear ? '' : $tok, [
        'expires' => $clear ? time() - 3600 : time() + cfg('session_days') * 86400,
        'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax',
    ]);
}
function create_session(int $uid): void {
    $tok = bin2hex(random_bytes(32));
    $exp = gmdate('Y-m-d H:i:s', time() + cfg('session_days') * 86400);
    db()->prepare('INSERT INTO sessions (user_id, token_hash, created_at, last_used_at, expires_at, user_agent) VALUES (?,?,?,?,?,?)')
        ->execute([$uid, hash('sha256', $tok), now(), now(), $exp, substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 200)]);
    set_session_cookie($tok);
}

/* ---------- Correo ---------- */

/* ---------- Provincias ---------- */
function provinces(): array {
    return [
        '01' => 'Álava/Araba', '02' => 'Albacete', '03' => 'Alicante/Alacant', '04' => 'Almería', '05' => 'Ávila',
        '06' => 'Badajoz', '07' => 'Illes Balears', '08' => 'Barcelona', '09' => 'Burgos', '10' => 'Cáceres',
        '11' => 'Cádiz', '12' => 'Castellón/Castelló', '13' => 'Ciudad Real', '14' => 'Córdoba', '15' => 'A Coruña',
        '16' => 'Cuenca', '17' => 'Girona', '18' => 'Granada', '19' => 'Guadalajara', '20' => 'Gipuzkoa',
        '21' => 'Huelva', '22' => 'Huesca', '23' => 'Jaén', '24' => 'León', '25' => 'Lleida', '26' => 'La Rioja',
        '27' => 'Lugo', '28' => 'Madrid', '29' => 'Málaga', '30' => 'Murcia', '31' => 'Navarra', '32' => 'Ourense',
        '33' => 'Asturias', '34' => 'Palencia', '35' => 'Las Palmas', '36' => 'Pontevedra', '37' => 'Salamanca',
        '38' => 'Santa Cruz de Tenerife', '39' => 'Cantabria', '40' => 'Segovia', '41' => 'Sevilla', '42' => 'Soria',
        '43' => 'Tarragona', '44' => 'Teruel', '45' => 'Toledo', '46' => 'Valencia', '47' => 'Valladolid',
        '48' => 'Bizkaia', '49' => 'Zamora', '50' => 'Zaragoza', '51' => 'Ceuta', '52' => 'Melilla',
        '98' => 'Lotería online', '99' => 'Fuera de España',
    ];
}
function municipalities(string $prov): array {
    static $all = null;
    if ($all === null) {
        $f = cfg('data_dir') . '/municipios.json';
        $all = is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : [];
    }
    $l = $all[$prov] ?? [];
    return is_array($l) ? $l : [];
}
