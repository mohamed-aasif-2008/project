<?php
declare(strict_types=1);
$CFG = require __DIR__ . '/../config.php';
date_default_timezone_set($CFG['app']['timezone']);

class ApiError extends Exception {
    public int $status;
    public function __construct(string $m, int $status = 400) { parent::__construct($m); $this->status = $status; }
}
function cfg(string $path, $default = null) {
    global $CFG; $v = $CFG;
    foreach (explode('.', $path) as $k) { if (!is_array($v) || !array_key_exists($k, $v)) return $default; $v = $v[$k]; }
    return $v;
}

/* ---------------- database ---------------- */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg('db');
    $pdo = new PDO("mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4", $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone='" . date('P') . "'");
    return $pdo;
}
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function rows(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function row(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r ?: null; }
function val(string $sql, array $p = []) { $r = q($sql, $p)->fetchColumn(); return $r === false ? null : $r; }
function last_id(): int { return (int)db()->lastInsertId(); }

/** Upgrades an already-installed database (adds the exam-integrity tables). Runs once, then writes api/.schema_v2 */
function ensure_schema(): void {
    $flag = __DIR__ . '/../.schema_v2';
    if (file_exists($flag)) return;
    try {
        $p = db();
        $p->exec("CREATE TABLE IF NOT EXISTS integrity_flags (student_id INT NOT NULL, context ENUM('assignment','interview') NOT NULL, ref_id INT NOT NULL,
            cnt INT NOT NULL DEFAULT 0, alerted TINYINT(1) NOT NULL DEFAULT 0, penalized TINYINT(1) NOT NULL DEFAULT 0,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY (student_id, context, ref_id),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $p->exec("CREATE TABLE IF NOT EXISTS integrity_events (id INT AUTO_INCREMENT PRIMARY KEY, student_id INT NOT NULL, context ENUM('assignment','interview') NOT NULL,
            ref_id INT NOT NULL, kind VARCHAR(20) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_ie (student_id, context, ref_id),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $p->exec("CREATE TABLE IF NOT EXISTS teacher_alerts (id INT AUTO_INCREMENT PRIMARY KEY, teacher_id INT NOT NULL, student_id INT NOT NULL,
            title VARCHAR(160) NOT NULL, detail VARCHAR(300) NOT NULL DEFAULT '', seen TINYINT(1) NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_ta (teacher_id, seen), FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $ct = (string)$p->query("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='xp_log' AND COLUMN_NAME='source'")->fetchColumn();
        if ($ct !== '' && stripos($ct, 'penalty') === false)
            $p->exec("ALTER TABLE xp_log MODIFY source ENUM('chest','assignment','interview','bonus','penalty') NOT NULL");
        @file_put_contents($flag, date('c'));
    } catch (Throwable $e) { error_log('[CodeQuest] schema upgrade: ' . $e->getMessage()); }
}

/* ---------------- request / response ---------------- */
function json_out($data, int $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $msg, int $code = 400) { throw new ApiError($msg, $code); }
function input(): array {
    static $in = null;
    if ($in !== null) return $in;
    $in = [];
    $raw = file_get_contents('php://input');
    if ($raw !== '' && stripos($_SERVER['CONTENT_TYPE'] ?? '', 'json') !== false) {
        $j = json_decode($raw, true);
        if (is_array($j)) $in = $j;
    }
    return $in = array_merge($_GET, $_POST, $in);
}
function in(string $k, $d = null) { return input()[$k] ?? $d; }
function s(string $k, int $max = 255): string { return mb_substr(trim((string)in($k, '')), 0, $max); }
function n(string $k, int $d = 0): int { return (int)in($k, $d); }
function must(string ...$keys): void {
    foreach ($keys as $k) if (trim((string)in($k, '')) === '') fail("Missing field: $k");
}

/* ---------------- session / auth ---------------- */
function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    session_name('cqsid');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    session_start();
    $idle = cfg('app.idle_minutes', 480) * 60;
    if (isset($_SESSION['last']) && time() - $_SESSION['last'] > $idle) { $_SESSION = []; session_regenerate_id(true); }
    $_SESSION['last'] = time();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24));
}
function me(): ?array {
    static $u = false;
    if ($u !== false) return $u;
    $u = null;
    if (!empty($_SESSION['uid'])) {
        $r = row('SELECT * FROM users WHERE id=?', [$_SESSION['uid']]);
        if ($r && $r['status'] === 'active') $u = $r; else { $_SESSION = []; }
    }
    return $u;
}
function require_login(): array { $u = me(); if (!$u) fail('Please login', 401); return $u; }
function require_role(string ...$roles): array {
    $u = require_login();
    if (!in_array($u['role'], $roles, true)) fail('You do not have permission', 403);
    return $u;
}
function check_csrf(): void {
    $h = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals($_SESSION['csrf'] ?? '', $h)) fail('Session expired. Please refresh the page.', 419);
}
function throttle(string $key, int $max, int $seconds): void {
    $now = time(); $a = array_filter($_SESSION['thr'][$key] ?? [], fn($t) => $t > $now - $seconds);
    if (count($a) >= $max) fail('Too many requests. Please wait a moment.', 429);
    $a[] = $now; $_SESSION['thr'][$key] = array_values($a);
}

/* ---------------- game helpers ---------------- */
function level_info(int $xp): array {
    $per = (int)cfg('xp.per_level', 250);
    $lvl = intdiv($xp, $per) + 1;
    $title = $lvl < 3 ? 'Rookie Coder' : ($lvl < 6 ? 'Code Explorer' : ($lvl < 10 ? 'Bug Hunter' : ($lvl < 15 ? 'Algorithm Knight' : ($lvl < 25 ? 'Code Master' : 'Legend'))));
    $tiers = [['BRONZE', 0], ['SILVER', 500], ['GOLD', 2000], ['PLATINUM', 4000], ['DIAMOND', 8000]];
    $name = 'BRONZE'; $from = 0; $to = 500;
    foreach ($tiers as $i => [$t, $min]) if ($xp >= $min) { $name = $t; $from = $min; $to = $tiers[$i + 1][1] ?? $min + 4000; }
    $third = (int)min(2, floor(($xp - $from) / max(1, ($to - $from) / 3)));
    return ['level' => $lvl, 'title' => $title, 'rank' => $name . ' ' . ['I', 'II', 'III'][$third],
            'next_total' => $lvl * $per, 'pct' => (int)round(($xp % $per) / $per * 100)];
}
function eff_streak(array $u): int {
    $la = $u['last_active'] ?? null;
    return ($la === date('Y-m-d') || $la === date('Y-m-d', strtotime('-1 day'))) ? (int)$u['streak'] : 0;
}
function touch_streak(int $uid): void {
    $u = row('SELECT streak,best_streak,last_active FROM users WHERE id=?', [$uid]);
    if (!$u || $u['last_active'] === date('Y-m-d')) return;
    $s = ($u['last_active'] === date('Y-m-d', strtotime('-1 day'))) ? (int)$u['streak'] + 1 : 1;
    q('UPDATE users SET streak=?, best_streak=GREATEST(best_streak,?), last_active=CURDATE() WHERE id=?', [$s, $s, $uid]);
}
function award_xp(int $sid, string $source, ?int $ref, int $xp): void {
    if ($xp <= 0) return;
    q('UPDATE users SET xp=xp+? WHERE id=?', [$xp, $sid]);
    q('INSERT INTO xp_log(student_id,source,ref_id,xp) VALUES(?,?,?,?)', [$sid, $source, $ref, $xp]);
    touch_streak($sid);
}
function log_activity(?int $uid, string $title, string $detail = ''): void {
    q('INSERT INTO activity_log(user_id,title,detail) VALUES(?,?,?)', [$uid, mb_substr($title, 0, 160), mb_substr($detail, 0, 255)]);
}
function public_user(array $u): array {
    $li = level_info((int)$u['xp']);
    $cls = $u['classroom_id'] ? val('SELECT name FROM classrooms WHERE id=?', [$u['classroom_id']]) : null;
    $alerts = $u['role'] === 'teacher' ? (int)val('SELECT COUNT(*) FROM teacher_alerts WHERE teacher_id=? AND seen=0', [$u['id']]) : 0;
    return [
        'alerts' => $alerts,
        'id' => (int)$u['id'], 'role' => $u['role'], 'name' => $u['name'], 'username' => $u['username'],
        'email' => $u['email'], 'department' => $u['department'], 'reg_no' => $u['reg_no'],
        'classroom_id' => $u['classroom_id'] ? (int)$u['classroom_id'] : null, 'classroom' => $cls,
        'avatar' => (int)$u['avatar'], 'xp' => (int)$u['xp'], 'streak' => eff_streak($u),
        'best_streak' => (int)$u['best_streak'], 'must_change_password' => (bool)$u['must_change_password'],
        'level' => $li['level'], 'title' => $li['title'], 'rank' => $li['rank'],
        'next_total' => $li['next_total'], 'pct' => $li['pct'],
    ];
}
function temp_password(): string {
    $a = 'abcdefghjkmnpqrstuvwxyz'; $A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; $d = '23456789';
    $p = $A[random_int(0, strlen($A) - 1)];
    for ($i = 0; $i < 5; $i++) $p .= $a[random_int(0, strlen($a) - 1)];
    $p .= $d[random_int(0, 7)] . $d[random_int(0, 7)] . '@';
    return $p;
}
function valid_username(string $u): bool { return (bool)preg_match('/^[A-Za-z0-9._-]{3,40}$/', $u); }
function teacher_class_ids(array $u): array {
    if ($u['role'] === 'admin') return array_map('intval', array_column(rows('SELECT id FROM classrooms'), 'id'));
    return array_map('intval', array_column(rows('SELECT classroom_id FROM classroom_teachers WHERE teacher_id=?', [$u['id']]), 'classroom_id'));
}
function in_list(array $ids): string { return $ids ? implode(',', array_map('intval', $ids)) : '0'; }

/* ---------------- errors ---------------- */
set_exception_handler(function (Throwable $e) {
    if ($e instanceof ApiError) json_out(['error' => $e->getMessage()], $e->status);
    error_log('[CodeQuest] ' . $e);
    json_out(['error' => cfg('app.debug') ? $e->getMessage() : 'Server error. Please try again.'], 500);
});
