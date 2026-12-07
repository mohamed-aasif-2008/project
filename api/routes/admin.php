<?php
/* ===== ADMIN only ===== */

function admin_stats(): array {
    require_role('admin');
    $students = (int)val("SELECT COUNT(*) FROM users WHERE role='student'");
    $teachers = (int)val("SELECT COUNT(*) FROM users WHERE role='teacher'");
    $classes  = (int)val("SELECT COUNT(*) FROM classrooms WHERE status='active'");
    $den = (int)val("SELECT COUNT(*) FROM users s JOIN assignments a ON a.classroom_id=s.classroom_id AND a.status='published' WHERE s.role='student'");
    $num = (int)val("SELECT COUNT(*) FROM assignment_solved");
    return [
        'students' => $students, 'teachers' => $teachers, 'classrooms' => $classes,
        'completion' => $den ? min(100, (int)round($num / $den * 100)) : 0,
        'week' => week_activity(null),
        'feed' => rows('SELECT title,detail,created_at FROM activity_log ORDER BY id DESC LIMIT 8'),
        'top_classes' => rows("SELECT c.name, ROUND(AVG(u.xp)) AS avg_xp, COUNT(u.id) AS students
                               FROM classrooms c JOIN users u ON u.classroom_id=c.id AND u.role='student'
                               GROUP BY c.id ORDER BY avg_xp DESC LIMIT 3"),
    ];
}

/** Activity per day for the last 7 days (xp events). $classIds=null → everyone. */
function week_activity(?array $classIds): array {
    $where = $classIds === null ? '' : 'AND u.classroom_id IN (' . in_list($classIds) . ')';
    $data = rows("SELECT DATE(x.created_at) d, COUNT(*) c FROM xp_log x JOIN users u ON u.id=x.student_id
                  WHERE x.created_at >= CURDATE() - INTERVAL 6 DAY $where GROUP BY DATE(x.created_at)");
    $map = array_column($data, 'c', 'd'); $out = []; $max = max(1, ...array_map('intval', array_values($map) ?: [1]));
    for ($i = 6; $i >= 0; $i--) {
        $d = date('Y-m-d', strtotime("-$i day"));
        $c = (int)($map[$d] ?? 0);
        $out[] = ['day' => date('D', strtotime($d)), 'count' => $c, 'pct' => (int)round($c / $max * 100)];
    }
    return $out;
}

/* ---------- users (teachers + students) ---------- */
function admin_teachers(): array {
    require_role('admin');
    $q = '%' . s('q', 60) . '%';
    $list = rows("SELECT u.id,u.name,u.username,u.email,u.department,u.status,u.created_at,
                  (SELECT GROUP_CONCAT(c.id) FROM classroom_teachers ct JOIN classrooms c ON c.id=ct.classroom_id WHERE ct.teacher_id=u.id) class_ids,
                  (SELECT COUNT(*) FROM classroom_teachers ct WHERE ct.teacher_id=u.id) classes
                  FROM users u WHERE u.role='teacher' AND (u.name LIKE ? OR u.username LIKE ? OR u.department LIKE ?) ORDER BY u.name", [$q, $q, $q]);
    foreach ($list as &$t) $t['class_ids'] = $t['class_ids'] ? array_map('intval', explode(',', $t['class_ids'])) : [];
    unset($t);
    return [
        'teachers' => $list,
        'total' => (int)val("SELECT COUNT(*) FROM users WHERE role='teacher'"),
        'active' => (int)val("SELECT COUNT(*) FROM users WHERE role='teacher' AND status='active'"),
        'assignments' => (int)val('SELECT COUNT(*) FROM assignments'),
        'pending' => (int)val("SELECT COUNT(*) FROM submissions WHERE status='pending'"),
    ];
}

function admin_students(): array {
    require_role('admin');
    $q = '%' . s('q', 60) . '%'; $cid = n('classroom_id'); $page = max(1, n('page', 1)); $per = 50;
    $w = '(u.name LIKE ? OR u.username LIKE ? OR u.reg_no LIKE ?)'; $p = [$q, $q, $q];
    if ($cid) { $w .= ' AND u.classroom_id=?'; $p[] = $cid; }
    $total = (int)val("SELECT COUNT(*) FROM users u WHERE u.role='student' AND $w", $p);
    $list = rows("SELECT u.id,u.name,u.username,u.reg_no,u.email,u.classroom_id,c.name classroom,u.xp,u.status
                  FROM users u LEFT JOIN classrooms c ON c.id=u.classroom_id
                  WHERE u.role='student' AND $w ORDER BY u.name LIMIT $per OFFSET " . (($page - 1) * $per), $p);
    return [
        'students' => $list, 'total' => $total, 'page' => $page, 'per' => $per,
        'all' => (int)val("SELECT COUNT(*) FROM users WHERE role='student'"),
        'active' => (int)val("SELECT COUNT(*) FROM users WHERE role='student' AND status='active'"),
        'classrooms' => (int)val("SELECT COUNT(*) FROM classrooms WHERE status='active'"),
    ];
}

function admin_user_save(): array {
    require_role('admin');
    $role = s('role', 10);
    if (!in_array($role, ['teacher', 'student'], true)) fail('Invalid role');
    must('name');
    $id = n('id'); $name = s('name', 100); $email = s('email', 120); $dept = s('department', 80);
    $reg = s('reg_no', 40); $cid = n('classroom_id') ?: null;
    $uname = s('username', 40) ?: ($role === 'student' && $reg !== '' ? $reg : '');
    if (!valid_username($uname)) fail('Username: 3-40 letters, numbers, dot, dash or underscore');
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid email');
    if ($cid && !val('SELECT id FROM classrooms WHERE id=?', [$cid])) fail('Classroom not found');
    if (val('SELECT id FROM users WHERE username=? AND id<>?', [$uname, $id])) fail('Username already exists');
    if ($reg !== '' && val('SELECT id FROM users WHERE reg_no=? AND id<>?', [$reg, $id])) fail('Register number already exists');

    $temp = null;
    if ($id) {
        $old = row('SELECT * FROM users WHERE id=? AND role=?', [$id, $role]) ?: fail('User not found', 404);
        q('UPDATE users SET name=?,username=?,email=?,department=?,reg_no=?,classroom_id=? WHERE id=?',
          [$name, $uname, $email ?: null, $dept, $reg ?: null, $role === 'student' ? $cid : null, $id]);
    } else {
        $temp = s('password', 60) ?: temp_password();
        if (strlen($temp) < 8) fail('Password must be at least 8 characters');
        q('INSERT INTO users(role,username,name,email,password_hash,reg_no,department,classroom_id,must_change_password) VALUES(?,?,?,?,?,?,?,?,1)',
          [$role, $uname, $name, $email ?: null, password_hash($temp, PASSWORD_DEFAULT), $reg ?: null, $dept, $role === 'student' ? $cid : null]);
        $id = last_id();
        log_activity(me()['id'], ucfirst($role) . ' account created', "$name · " . ($dept ?: ($reg ?: $uname)));
    }
    if ($role === 'teacher') {
        q('DELETE FROM classroom_teachers WHERE teacher_id=?', [$id]);
        foreach ((array)in('class_ids', []) as $c)
            if (val('SELECT id FROM classrooms WHERE id=?', [(int)$c])) q('INSERT IGNORE INTO classroom_teachers VALUES(?,?)', [(int)$c, $id]);
    }
    return ['ok' => true, 'id' => $id, 'username' => $uname, 'temp_password' => $temp];
}

/** Bulk create students. rows: [{name, reg_no, username?, email?, classroom_id?}] */
function admin_students_import(): array {
    require_role('admin');
    $list = in('rows', []);
    if (!is_array($list) || !$list) fail('No rows to import');
    if (count($list) > 1000) fail('Import at most 1000 students at a time');
    $created = []; $errors = [];
    $cmap = array_column(rows('SELECT id,name FROM classrooms'), 'id', 'name');
    $ins = db()->prepare('INSERT INTO users(role,username,name,email,password_hash,reg_no,classroom_id,must_change_password) VALUES(\'student\',?,?,?,?,?,?,1)');
    foreach ($list as $i => $r) {
        $name = trim((string)($r['name'] ?? '')); $reg = trim((string)($r['reg_no'] ?? ''));
        $uname = trim((string)($r['username'] ?? '')) ?: $reg;
        $email = trim((string)($r['email'] ?? ''));
        $cid = (int)($r['classroom_id'] ?? 0) ?: ($cmap[trim((string)($r['classroom'] ?? ''))] ?? null);
        $line = $i + 1;
        if ($name === '' || !valid_username($uname)) { $errors[] = "Row $line: name / reg_no missing or invalid"; continue; }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) $email = '';
        if (val('SELECT id FROM users WHERE username=? OR (reg_no=? AND reg_no<>\'\')', [$uname, $reg])) { $errors[] = "Row $line: $uname already exists"; continue; }
        $pw = temp_password();
        $ins->execute([$uname, mb_substr($name, 0, 100), $email ?: null, password_hash($pw, PASSWORD_DEFAULT), $reg ?: null, $cid]);
        $created[] = ['name' => $name, 'username' => $uname, 'temp_password' => $pw];
    }
    if ($created) log_activity(me()['id'], 'Students imported', count($created) . ' new students');
    return ['created' => $created, 'errors' => $errors];
}

function admin_user_status(): array {
    $me = require_role('admin');
    must('id', 'status');
    $id = n('id'); $st = s('status', 10);
    if (!in_array($st, ['active', 'disabled'], true)) fail('Invalid status');
    if ($id === (int)$me['id']) fail('You cannot disable yourself');
    q('UPDATE users SET status=? WHERE id=? AND role<>\'admin\'', [$st, $id]);
    return ['ok' => true];
}

function admin_reset_password(): array {
    require_role('admin');
    $id = n('id'); $pw = temp_password();
    $u = row('SELECT id,role FROM users WHERE id=?', [$id]) ?: fail('User not found', 404);
    if ($u['role'] === 'admin') fail('Admin password can only be changed by the admin');
    q('UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?', [password_hash($pw, PASSWORD_DEFAULT), $id]);
    return ['ok' => true, 'temp_password' => $pw];
}

function admin_user_delete(): array {
    $me = require_role('admin');
    $id = n('id');
    if ($id === (int)$me['id']) fail('You cannot delete yourself');
    $u = row('SELECT role FROM users WHERE id=?', [$id]) ?: fail('User not found', 404);
    if ($u['role'] === 'admin') fail('Admin accounts cannot be deleted here');
    q('DELETE FROM users WHERE id=?', [$id]);
    return ['ok' => true];
}

/* ---------- classrooms ---------- */
function admin_classroom_save(): array {
    require_role('admin');
    must('name');
    $id = n('id'); $name = s('name', 120); $yr = s('year_label', 30); $dep = s('department', 80);
    $st = s('status', 10) === 'archived' ? 'archived' : 'active';
    if (val('SELECT id FROM classrooms WHERE name=? AND id<>?', [$name, $id])) fail('A classroom with this name already exists');
    if ($id) q('UPDATE classrooms SET name=?,year_label=?,department=?,status=? WHERE id=?', [$name, $yr, $dep, $st, $id]);
    else { q('INSERT INTO classrooms(name,year_label,department,status) VALUES(?,?,?,?)', [$name, $yr, $dep, $st]); $id = last_id(); log_activity(me()['id'], 'New classroom created', $name); }
    q('DELETE FROM classroom_teachers WHERE classroom_id=?', [$id]);
    foreach ((array)in('teacher_ids', []) as $t)
        if (val("SELECT id FROM users WHERE id=? AND role='teacher'", [(int)$t])) q('INSERT IGNORE INTO classroom_teachers VALUES(?,?)', [$id, (int)$t]);
    return ['ok' => true, 'id' => $id];
}

function admin_classroom_delete(): array {
    require_role('admin');
    q('DELETE FROM classrooms WHERE id=?', [n('id')]);
    return ['ok' => true];
}
