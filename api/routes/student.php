<?php
/* ===== STUDENT ===== */

function st(): array { return require_role('student'); }

function chest_claimed(int $sid): bool { return (bool)val('SELECT 1 FROM chest_claims WHERE student_id=? AND day=CURDATE()', [$sid]); }

function student_lobby(): array {
    $u = st(); $sid = (int)$u['id'];
    $missions = $u['classroom_id'] ? rows("SELECT a.id,a.title,a.type,a.level,a.xp,a.due_date FROM assignments a
        WHERE a.classroom_id=? AND a.status='published' AND NOT EXISTS (SELECT 1 FROM assignment_solved z WHERE z.assignment_id=a.id AND z.student_id=?)
        ORDER BY (a.due_date IS NULL), a.due_date, a.id LIMIT 4", [$u['classroom_id'], $sid]) : [];
    $today = (int)val("SELECT COUNT(*) FROM xp_log WHERE student_id=? AND source IN ('assignment','interview') AND DATE(created_at)=CURDATE()", [$sid]);
    $claimed = chest_claimed($sid);
    $secs = max(0, strtotime('tomorrow') - time());
    return [
        'user' => public_user($u), 'chest' => ['claimed' => $claimed, 'xp' => (int)cfg('xp.chest', 50), 'seconds_left' => $secs],
        'missions' => $missions,
        'daily' => [
            ['title' => 'Solve 2 problems', 'reward' => '+50 XP', 'done' => min(2, $today), 'goal' => 2],
            ['title' => 'Keep your streak', 'reward' => '🔥', 'done' => eff_streak($u) > 0 ? 1 : 0, 'goal' => 1],
            ['title' => 'Open the daily chest', 'reward' => '+' . cfg('xp.chest', 50) . ' XP', 'done' => $claimed ? 1 : 0, 'goal' => 1],
        ],
    ];
}

function student_chest(): array {
    $u = st(); $sid = (int)$u['id']; $xp = (int)cfg('xp.chest', 50);
    $ins = q('INSERT IGNORE INTO chest_claims(student_id,day,xp) VALUES(?,CURDATE(),?)', [$sid, $xp]);
    if ($ins->rowCount() !== 1) fail('You already opened today\'s chest. Come back tomorrow!');
    award_xp($sid, 'chest', null, $xp);
    return ['ok' => true, 'xp_awarded' => $xp, 'user' => public_user(row('SELECT * FROM users WHERE id=?', [$sid]))];
}

function student_assignments(): array {
    $u = st(); $sid = (int)$u['id'];
    if (!$u['classroom_id']) return ['assignments' => [], 'stats' => ['programming' => 0, 'file' => 0, 'completed' => 0, 'pending' => 0]];
    $list = rows("SELECT a.id,a.title,a.description,a.type,a.level,a.language,a.xp,a.max_marks,a.due_date,
        (z.student_id IS NOT NULL) solved, z.xp AS xp_earned,
        (SELECT s.status FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=? ORDER BY s.id DESC LIMIT 1) last_status,
        (SELECT s.marks FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=? ORDER BY s.id DESC LIMIT 1) marks,
        (SELECT s.feedback FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=? ORDER BY s.id DESC LIMIT 1) feedback
        FROM assignments a LEFT JOIN assignment_solved z ON z.assignment_id=a.id AND z.student_id=?
        WHERE a.classroom_id=? AND a.status='published' ORDER BY (z.student_id IS NOT NULL), (a.due_date IS NULL), a.due_date, a.id DESC",
        [$sid, $sid, $sid, $sid, $u['classroom_id']]);
    $stats = ['programming' => 0, 'file' => 0, 'completed' => 0, 'pending' => 0];
    foreach ($list as &$a) {
        $a['solved'] = (bool)$a['solved'];
        $a['state'] = $a['solved'] ? 'done' : ($a['last_status'] === 'pending' ? 'pending' : ($a['last_status'] === 'evaluated' ? 'evaluated' : 'todo'));
        if ($a['solved']) $stats['completed']++; else $stats[$a['type']]++;
        if ($a['state'] === 'pending') $stats['pending']++;
    }
    unset($a);
    return ['assignments' => $list, 'stats' => $stats];
}

function student_assignment(): array {
    $u = st();
    $a = row("SELECT * FROM assignments WHERE id=? AND status='published'", [n('id')]) ?: fail('Mission not found', 404);
    if ((int)$a['classroom_id'] !== (int)$u['classroom_id']) fail('This mission is not for your classroom', 403);
    $a['samples'] = rows('SELECT stdin,expected FROM assignment_tests WHERE assignment_id=? AND is_sample=1 ORDER BY id', [$a['id']]);
    $a['solved'] = (bool)val('SELECT 1 FROM assignment_solved WHERE assignment_id=? AND student_id=?', [$a['id'], $u['id']]);
    $last = row('SELECT code,language FROM submissions WHERE assignment_id=? AND student_id=? AND code IS NOT NULL ORDER BY id DESC LIMIT 1', [$a['id'], $u['id']]);
    $a['last_code'] = $last['code'] ?? null; $a['last_language'] = $last['language'] ?? null;
    return $a;
}

function student_upload(): array {
    $u = st();
    $a = row("SELECT * FROM assignments WHERE id=? AND type='file' AND status='published'", [n('assignment_id')]) ?: fail('Mission not found', 404);
    if ((int)$a['classroom_id'] !== (int)$u['classroom_id']) fail('This mission is not for your classroom', 403);
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) fail($f && $f['error'] === UPLOAD_ERR_INI_SIZE ? 'File is too large for the server' : 'Choose a file to upload');
    $max = (int)cfg('limits.upload_mb', 5) * 1048576;
    if ($f['size'] > $max) fail('File must be under ' . cfg('limits.upload_mb', 5) . ' MB');
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, cfg('limits.upload_ext', []), true)) fail('This file type is not allowed');
    $dir = __DIR__ . '/../uploads'; if (!is_dir($dir)) mkdir($dir, 0755, true);
    $old = row("SELECT id,file_path FROM submissions WHERE assignment_id=? AND student_id=? AND status='pending' AND file_path IS NOT NULL", [$a['id'], $u['id']]);
    $name = $u['id'] . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) fail('Could not save the file', 500);
    if ($old) { @unlink("$dir/" . basename($old['file_path'])); q('DELETE FROM submissions WHERE id=?', [$old['id']]); }
    q("INSERT INTO submissions(assignment_id,student_id,file_name,file_path,status) VALUES(?,?,?,?, 'pending')",
      [$a['id'], $u['id'], mb_substr(basename($f['name']), 0, 200), $name]);
    return ['ok' => true];
}

function student_profile(): array {
    $u = st(); $sid = (int)$u['id'];
    $solvedA = (int)val('SELECT COUNT(*) FROM assignment_solved WHERE student_id=?', [$sid]);
    $solvedI = (int)val('SELECT COUNT(*) FROM interview_solved WHERE student_id=?', [$sid]);
    $hard = (int)val("SELECT COUNT(*) FROM interview_solved s JOIN interview_questions q ON q.id=s.question_id WHERE s.student_id=? AND q.level='HARD'", [$sid]);
    $langs = (int)val('SELECT COUNT(DISTINCT q.lang) FROM interview_solved s JOIN interview_questions q ON q.id=s.question_id WHERE s.student_id=?', [$sid]);
    $chests = (int)val('SELECT COUNT(*) FROM chest_claims WHERE student_id=?', [$sid]);
    $solved = $solvedA + $solvedI; $xp = (int)$u['xp']; $best = (int)$u['best_streak'];
    $defs = [
        ['⌘', 'First Commit', 'Solve your first problem', $solved >= 1],
        ['🏆', 'Problem Solver', 'Solve 25 problems', $solved >= 25],
        ['💯', 'Centurion', 'Solve 100 problems', $solved >= 100],
        ['⚡', '7-Day Streak', 'Practice 7 days in a row', $best >= 7],
        ['🔥', '30-Day Streak', 'Practice 30 days in a row', $best >= 30],
        ['🌟', 'Rising Star', 'Earn 1,000 XP', $xp >= 1000],
        ['👑', 'XP Legend', 'Earn 5,000 XP', $xp >= 5000],
        ['💼', 'Interview Starter', 'Solve 5 interview questions', $solvedI >= 5],
        ['🎓', 'Interview Pro', 'Solve 25 interview questions', $solvedI >= 25],
        ['🌍', 'Polyglot', 'Solve interview questions in 3 languages', $langs >= 3],
        ['💪', 'Hard Hitter', 'Solve 5 HARD interview questions', $hard >= 5],
        ['🎁', 'Chest Collector', 'Open the daily chest 7 times', $chests >= 7],
    ];
    $badges = array_map(fn($d) => ['icon' => $d[0], 'name' => $d[1], 'desc' => $d[2], 'unlocked' => $d[3]], $defs);
    return ['user' => public_user($u), 'solved' => $solved, 'best_streak' => $best, 'badges' => $badges,
            'unlocked' => count(array_filter($badges, fn($b) => $b['unlocked'])), 'total_badges' => count($badges)];
}
