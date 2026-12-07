<?php
/* ===== TEACHER (admin can also use) ===== */

function t_user(): array { return require_role('teacher', 'admin'); }
function t_assignment(int $id, array $u): array {
    $a = row('SELECT * FROM assignments WHERE id=?', [$id]) ?: fail('Assignment not found', 404);
    if (!in_array((int)$a['classroom_id'], teacher_class_ids($u), true)) fail('Not your classroom', 403);
    return $a;
}

function teacher_dashboard(): array {
    $u = t_user(); $ids = teacher_class_ids($u); $in = in_list($ids);
    $cls = class_completion_rows($ids);
    return [
        'classrooms' => count($ids),
        'students' => (int)val("SELECT COUNT(*) FROM users WHERE role='student' AND classroom_id IN ($in)"),
        'active_tasks' => (int)val("SELECT COUNT(*) FROM assignments WHERE status='published' AND classroom_id IN ($in)"),
        'to_review' => (int)val("SELECT COUNT(*) FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.status='pending' AND a.classroom_id IN ($in)"),
        'class_list' => $cls,
        'alerts' => rows('SELECT a.id,a.title,a.detail,a.seen,a.created_at FROM teacher_alerts a WHERE a.teacher_id=? ORDER BY a.id DESC LIMIT 15', [$u['id']]),
        'latest' => rows("SELECT s.id,a.title,u.name student,c.name classroom,s.status,s.created_at
                          FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id JOIN classrooms c ON c.id=a.classroom_id
                          WHERE a.classroom_id IN ($in) ORDER BY s.id DESC LIMIT 5"),
    ];
}
function class_completion_rows(array $ids): array {
    require_once __DIR__ . '/common.php';
    $c = class_completion($ids);
    foreach ($c as &$x) { $den = (int)$x['students'] * (int)$x['tasks']; $x['completion'] = $den ? min(100, (int)round($x['solved'] / $den * 100)) : 0; }
    unset($x);
    return $c;
}

function teacher_assignments(): array {
    $u = t_user(); $in = in_list(teacher_class_ids($u));
    return ['assignments' => rows("SELECT a.id,a.title,a.type,a.level,a.language,a.xp,a.due_date,a.status,a.classroom_id,c.name classroom,
        (SELECT COUNT(*) FROM assignment_solved z WHERE z.assignment_id=a.id) solved,
        (SELECT COUNT(DISTINCT s.student_id) FROM submissions s WHERE s.assignment_id=a.id) submitted,
        (SELECT COUNT(*) FROM users st WHERE st.classroom_id=a.classroom_id AND st.role='student') students
        FROM assignments a JOIN classrooms c ON c.id=a.classroom_id WHERE a.classroom_id IN ($in) ORDER BY a.id DESC")];
}

function teacher_assignment_get(): array {
    $u = t_user(); $a = t_assignment(n('id'), $u);
    $a['tests'] = rows('SELECT stdin,expected,is_sample FROM assignment_tests WHERE assignment_id=? ORDER BY id', [$a['id']]);
    return $a;
}

function teacher_assignment_save(): array {
    $u = t_user();
    must('title', 'classroom_id');
    $id = n('id'); $cid = n('classroom_id');
    if (!in_array($cid, teacher_class_ids($u), true)) fail('Pick one of your classrooms');
    $type = s('type', 12) === 'file' ? 'file' : 'programming';
    $level = in_array(s('level', 8), ['EASY', 'MEDIUM', 'HARD'], true) ? s('level', 8) : 'EASY';
    $lang = s('language', 6); if (!in_array($lang, ['any', 'c', 'cpp', 'py', 'java'], true)) $lang = 'any';
    $xp = max(0, min(1000, n('xp', 100))); $marks = max(1, min(1000, n('max_marks', 100)));
    $due = s('due_date', 10); if ($due !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) fail('Invalid due date');
    $status = s('status', 10) === 'draft' ? 'draft' : 'published';
    $tests = [];
    if ($type === 'programming') {
        foreach ((array)in('tests', []) as $t) {
            $exp = (string)($t['expected'] ?? '');
            if (trim($exp) === '') continue;
            $tests[] = [(string)($t['stdin'] ?? ''), $exp, !empty($t['is_sample']) ? 1 : 0];
        }
        if (!$tests) fail('Add at least one test case (with expected output)');
        if (!array_filter($tests, fn($t) => $t[2])) $tests[0][2] = 1;
    }
    $f = [$cid, $u['id'], s('title', 160), (string)in('description', ''), $type, $level, $lang, $xp, $marks, $due ?: null, (string)in('starter_code', ''), s('input_format', 200), $status];
    if ($id) {
        t_assignment($id, $u);
        q('UPDATE assignments SET classroom_id=?,teacher_id=?,title=?,description=?,type=?,level=?,language=?,xp=?,max_marks=?,due_date=?,starter_code=?,input_format=?,status=? WHERE id=?', array_merge($f, [$id]));
    } else {
        q('INSERT INTO assignments(classroom_id,teacher_id,title,description,type,level,language,xp,max_marks,due_date,starter_code,input_format,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', $f);
        $id = last_id();
        log_activity($u['id'], 'Assignment published', s('title', 100) . ' · By ' . $u['name']);
    }
    q('DELETE FROM assignment_tests WHERE assignment_id=?', [$id]);
    foreach ($tests as $t) q('INSERT INTO assignment_tests(assignment_id,stdin,expected,is_sample) VALUES(?,?,?,?)', [$id, $t[0], $t[1], $t[2]]);
    return ['ok' => true, 'id' => $id];
}

function teacher_assignment_delete(): array {
    $u = t_user(); t_assignment(n('id'), $u);
    q('DELETE FROM assignments WHERE id=?', [n('id')]);
    return ['ok' => true];
}

function teacher_submissions(): array {
    $u = t_user(); $in = in_list(teacher_class_ids($u));
    $st = s('status', 10); $w = '';
    if ($st === 'pending') $w = " AND s.status='pending'";
    if ($st === 'done') $w = " AND s.status IN ('evaluated','accepted')";
    $list = rows("SELECT s.id,u.name student,u.reg_no,c.name classroom,a.title,a.type,a.max_marks,s.status,s.passed,s.total,s.marks,s.created_at
                  FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id JOIN classrooms c ON c.id=a.classroom_id
                  WHERE a.classroom_id IN ($in) $w ORDER BY s.id DESC LIMIT 300");
    $stats = row("SELECT COUNT(*) total, SUM(s.status='pending') pending, SUM(s.status IN ('evaluated','accepted')) done,
                  ROUND(AVG(CASE WHEN s.marks IS NOT NULL THEN s.marks/a.max_marks*100 END)) avg
                  FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.classroom_id IN ($in)");
    return ['submissions' => $list, 'stats' => ['total' => (int)$stats['total'], 'pending' => (int)$stats['pending'], 'done' => (int)$stats['done'], 'avg' => (int)$stats['avg']]];
}

function teacher_submission_get(): array {
    $u = t_user();
    $s = row('SELECT s.*,a.title,a.type,a.max_marks,a.classroom_id,u.name student FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id WHERE s.id=?', [n('id')]) ?: fail('Not found', 404);
    if (!in_array((int)$s['classroom_id'], teacher_class_ids($u), true)) fail('Not your classroom', 403);
    $s['flags'] = (int)val("SELECT COALESCE(cnt,0) FROM integrity_flags WHERE student_id=? AND context='assignment' AND ref_id=?", [$s['student_id'], $s['assignment_id']]);
    return $s;
}

function teacher_alert_seen(): array {
    $u = t_user(); $id = n('id');
    if ($id) q('UPDATE teacher_alerts SET seen=1 WHERE id=? AND teacher_id=?', [$id, $u['id']]);
    else q('UPDATE teacher_alerts SET seen=1 WHERE teacher_id=?', [$u['id']]);
    return ['ok' => true];
}

function teacher_evaluate(): array {
    $u = t_user();
    $s = row('SELECT s.*,a.type,a.max_marks,a.xp,a.classroom_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?', [n('id')]) ?: fail('Not found', 404);
    if (!in_array((int)$s['classroom_id'], teacher_class_ids($u), true)) fail('Not your classroom', 403);
    $marks = n('marks', -1);
    if ($marks < 0 || $marks > (int)$s['max_marks']) fail('Marks must be between 0 and ' . $s['max_marks']);
    q("UPDATE submissions SET marks=?, feedback=?, status=IF(status='pending','evaluated',status), evaluated_at=NOW() WHERE id=?", [$marks, s('feedback', 2000), $s['id']]);
    $xp = 0;
    // File missions: XP = mission XP x (marks / max marks). Given on the first evaluation, and
    // corrected (up or down) if the teacher changes the marks later. The mission shows as completed.
    if ($s['type'] === 'file') {
        $new = (int)round((int)$s['xp'] * $marks / max(1, (int)$s['max_marks']));
        $old = row('SELECT xp FROM assignment_solved WHERE assignment_id=? AND student_id=?', [$s['assignment_id'], $s['student_id']]);
        if (!$old) {
            q('INSERT INTO assignment_solved(assignment_id,student_id,xp) VALUES(?,?,?)', [$s['assignment_id'], $s['student_id'], $new]);
            $xp = $new; if ($new > 0) award_xp((int)$s['student_id'], 'assignment', (int)$s['assignment_id'], $new);
        } elseif ((int)$old['xp'] !== $new) {
            $xp = $new - (int)$old['xp'];
            q('UPDATE assignment_solved SET xp=? WHERE assignment_id=? AND student_id=?', [$new, $s['assignment_id'], $s['student_id']]);
            if ($xp > 0) award_xp((int)$s['student_id'], 'assignment', (int)$s['assignment_id'], $xp);
            else { q('UPDATE users SET xp=GREATEST(0,xp+?) WHERE id=?', [$xp, $s['student_id']]); q("INSERT INTO xp_log(student_id,source,ref_id,xp) VALUES(?,'assignment',?,?)", [$s['student_id'], $s['assignment_id'], $xp]); }
        }
    }
    return ['ok' => true, 'xp_awarded' => $xp];
}
