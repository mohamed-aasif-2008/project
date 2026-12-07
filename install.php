<?php
/* =====================================================================
   CodeQuest INSTALLER  –  run ONCE, then DELETE this file.
   Browser :  http://localhost/CodeQuest/install.php
   Terminal:  php install.php --admin=admin --password=Secret@123 [--name="Admin"] [--demo]
   ===================================================================== */
declare(strict_types=1);
$cli = PHP_SAPI === 'cli';
$CFG = require __DIR__ . '/api/config.php';
$lock = __DIR__ . '/api/installed.lock';

function out(string $m, bool $ok = true): void {
    global $cli, $log; $log[] = [$ok, $m];
    if ($cli) echo ($ok ? '[ok] ' : '[!!] ') . $m . "\n";
}
$log = [];

function run_install(array $CFG, string $adminUser, string $adminPass, string $adminName, bool $demo): bool {
    if (version_compare(PHP_VERSION, '8.0.0', '<')) { out('PHP 8.0 or newer is required (you have ' . PHP_VERSION . ')', false); return false; }
    foreach (['pdo_mysql', 'curl', 'mbstring', 'json'] as $ext) if (!extension_loaded($ext)) { out("PHP extension missing: $ext (enable it in php.ini)", false); return false; }
    out('PHP ' . PHP_VERSION . ' and required extensions are OK');
    $c = $CFG['db'];
    try {
        $pdo = new PDO("mysql:host={$c['host']};port={$c['port']};charset=utf8mb4", $c['user'], $c['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    } catch (Throwable $e) { out('Cannot connect to MySQL: ' . $e->getMessage() . '  → check api/config.php and that MySQL is running', false); return false; }
    $db = preg_replace('/[^A-Za-z0-9_]/', '', $c['name']);
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `$db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `$db`");
    out("Database `$db` ready");

    foreach (array_filter(array_map('trim', explode(';', file_get_contents(__DIR__ . '/sql/schema.sql')))) as $stmt) $pdo->exec($stmt);
    out('Tables created');

    if ((int)$pdo->query('SELECT COUNT(*) FROM interview_questions')->fetchColumn() === 0) {
        $qs = json_decode(file_get_contents(__DIR__ . '/sql/interview_data.json'), true);
        $iq = $pdo->prepare('INSERT INTO interview_questions(lang,pos,title,level,description,input_format,xp) VALUES(?,?,?,?,?,?,?)');
        $it = $pdo->prepare('INSERT INTO interview_tests(question_id,stdin,expected,is_sample) VALUES(?,?,?,?)');
        $pdo->beginTransaction();
        foreach ($qs as $q) {
            $iq->execute([$q['lang'], $q['pos'], $q['title'], $q['level'], $q['description'], $q['input_format'], $q['xp']]);
            $id = (int)$pdo->lastInsertId();
            foreach ($q['tests'] as $t) $it->execute([$id, $t['stdin'], $t['expected'], $t['is_sample']]);
        }
        $pdo->commit();
        out(count($qs) . ' interview questions loaded (25 per language)');
    }

    if ((int)$pdo->query("SELECT COUNT(*) FROM users WHERE role='admin'")->fetchColumn() === 0) {
        $pdo->prepare("INSERT INTO users(role,username,name,password_hash,must_change_password) VALUES('admin',?,?,?,0)")
            ->execute([$adminUser, $adminName, password_hash($adminPass, PASSWORD_DEFAULT)]);
        out("Admin account `$adminUser` created");
    } else out('An admin already exists – skipped');

    if ($demo) {
        $pw = password_hash('Welcome@123', PASSWORD_DEFAULT);
        $pdo->exec("INSERT IGNORE INTO classrooms(name,year_label,department) VALUES('II Computer · A','2026–27','Computer'),('II Computer · B','2026–27','Computer')");
        $cA = (int)$pdo->query("SELECT id FROM classrooms WHERE name='II Computer · A'")->fetchColumn();
        $cB = (int)$pdo->query("SELECT id FROM classrooms WHERE name='II Computer · B'")->fetchColumn();
        $u = $pdo->prepare("INSERT IGNORE INTO users(role,username,name,email,password_hash,reg_no,department,classroom_id,must_change_password) VALUES(?,?,?,?,?,?,?,?,0)");
        $u->execute(['teacher', 'priya', 'Ms. Priya', 'priya@example.com', $pw, null, 'Computer', null]);
        $u->execute(['teacher', 'arun', 'Mr. Arun', 'arun@example.com', $pw, null, 'Computer', null]);
        foreach ([['CQ26001', 'Karthik', $cA], ['CQ26002', 'Nivetha', $cA], ['CQ26003', 'Rahul', $cA], ['CQ26004', 'Marimuthu', $cA], ['CQ26005', 'Divya', $cB], ['CQ26006', 'Suresh', $cB]] as [$reg, $n, $cid])
            $u->execute(['student', $reg, $n, null, $pw, $reg, 'Computer', $cid]);
        $pri = (int)$pdo->query("SELECT id FROM users WHERE username='priya'")->fetchColumn();
        $aru = (int)$pdo->query("SELECT id FROM users WHERE username='arun'")->fetchColumn();
        $pdo->exec("INSERT IGNORE INTO classroom_teachers VALUES($cA,$pri),($cB,$aru),($cB,$pri)");
        if ((int)$pdo->query('SELECT COUNT(*) FROM assignments')->fetchColumn() === 0) {
            $a = $pdo->prepare('INSERT INTO assignments(classroom_id,teacher_id,title,description,type,level,language,xp,max_marks,due_date,input_format) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
            $t = $pdo->prepare('INSERT INTO assignment_tests(assignment_id,stdin,expected,is_sample) VALUES(?,?,?,?)');
            foreach ([$cA, $cB] as $cid) {
                $a->execute([$cid, $pri, 'Array Rotation Challenge', 'Rotate an array of N integers to the right by K positions.', 'programming', 'EASY', 'any', 100, 100, date('Y-m-d', strtotime('+1 day')), 'Line 1: N K · Line 2: N integers']);
                $id = (int)$pdo->lastInsertId();
                foreach ([["5 2\n1 2 3 4 5", '4 5 1 2 3', 1], ["4 1\n9 8 7 6", '6 9 8 7', 0], ["3 3\n1 2 3", '1 2 3', 0]] as $x) $t->execute([$id, $x[0], $x[1], $x[2]]);
                $a->execute([$cid, $pri, 'String Frequency', 'Count how many times each character appears (in order of first appearance).', 'programming', 'MEDIUM', 'any', 150, 100, date('Y-m-d', strtotime('+3 day')), 'One line: a string']);
                $id = (int)$pdo->lastInsertId();
                foreach ([['hello', "h 1\ne 1\nl 2\no 1", 1], ['aab', "a 2\nb 1", 0]] as $x) $t->execute([$id, $x[0], $x[1], $x[2]]);
                $a->execute([$cid, $pri, 'HTML Portfolio Website', 'Build a one-page portfolio and upload it as a ZIP file.', 'file', 'MEDIUM', 'any', 120, 50, date('Y-m-d', strtotime('+7 day')), '']);
            }
        }
        out('Demo data added (teachers: priya, arun · students: CQ26001 … CQ26006 · password Welcome@123)');
    }
    return true;
}

$done = false;
if ($cli) {
    $o = getopt('', ['admin:', 'password:', 'name::', 'demo']);
    if (!isset($o['admin'], $o['password'])) { echo "Usage: php install.php --admin=admin --password=Secret@123 [--name=\"Admin\"] [--demo]\n"; exit(1); }
    if (file_exists($lock)) { echo "Already installed (delete api/installed.lock to run again).\n"; exit(1); }
    $done = run_install($CFG, $o['admin'], $o['password'], $o['name'] ?? 'Administrator', isset($o['demo']));
    if ($done) file_put_contents($lock, date('c'));
    exit($done ? 0 : 1);
}

/* ------------------------- browser mode ------------------------- */
$locked = file_exists($lock);
if (!$locked && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $au = trim($_POST['admin'] ?? ''); $ap = (string)($_POST['password'] ?? '');
    if (!preg_match('/^[A-Za-z0-9._-]{3,40}$/', $au)) out('Admin username: 3-40 letters/numbers', false);
    elseif (strlen($ap) < 8) out('Admin password must be at least 8 characters', false);
    else { $done = run_install($CFG, $au, $ap, trim($_POST['name'] ?? '') ?: 'Administrator', !empty($_POST['demo'])); if ($done) file_put_contents($lock, date('c')); }
}
?><!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CodeQuest Installer</title>
<style>body{margin:0;min-height:100vh;background:radial-gradient(circle at 50% 0,#3b1a8a,#080514 70%);color:#fff;font:16px system-ui,sans-serif;display:grid;place-items:center;padding:20px}
.box{width:100%;max-width:520px;background:#1a1040;border:2px solid #ff7a1a;padding:28px}h1{margin:0 0 6px;color:#ff7a1a}label{display:block;margin:14px 0 4px;color:#19e3ff;font-size:13px;letter-spacing:1px}
input[type=text],input[type=password]{width:100%;box-sizing:border-box;padding:12px;background:#07041a;border:2px solid #3a2a7a;color:#fff}button{margin-top:18px;width:100%;padding:14px;background:linear-gradient(90deg,#ff2e5a,#ff7a1a);border:0;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
.l{padding:6px 0;border-bottom:1px solid #2a1f60}.ok{color:#2dff9a}.bad{color:#ff2e88}.n{color:#9aa}</style></head><body><div class="box">
<h1>CODEQUEST</h1><div class="n">One-time installer</div>
<?php foreach ($log as [$ok, $m]): ?><div class="l <?= $ok ? 'ok' : 'bad' ?>"><?= $ok ? '✔' : '✖' ?> <?= htmlspecialchars($m) ?></div><?php endforeach; ?>
<?php if ($done): ?>
  <p class="ok"><b>Installation complete.</b></p>
  <p><b style="color:#ffc83d">IMPORTANT:</b> delete <code>install.php</code> from the server now.</p>
  <p><a style="color:#19e3ff" href="index.html">Go to login →</a></p>
<?php elseif ($locked): ?>
  <p class="bad">Already installed. For safety this installer is locked. Delete <code>install.php</code>.<br>(To reinstall, also delete <code>api/installed.lock</code>.)</p>
<?php else: ?>
  <form method="post">
    <label>ADMIN USERNAME</label><input type="text" name="admin" value="admin" required>
    <label>ADMIN NAME</label><input type="text" name="name" value="Administrator">
    <label>ADMIN PASSWORD (min 8)</label><input type="password" name="password" required minlength="8">
    <label style="color:#fff"><input type="checkbox" name="demo" value="1"> Also add demo data (2 teachers, 6 students, sample missions)</label>
    <button>Install CodeQuest</button>
  </form>
<?php endif; ?>
</div></body></html>
