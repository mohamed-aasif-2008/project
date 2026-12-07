<?php
/* ===== shared by roles: classrooms, leaderboard, reports, file download ===== */

function common_classrooms(): array {
    $u = require_role('admin', 'teacher');
    $ids = teacher_class_ids($u);
    $list = rows("SELECT c.id,c.name,c.year_label,c.department,c.status,
                  (SELECT COUNT(*) FROM users s WHERE s.classroom_id=c.id AND s.role='student') students,
                  (SELECT GROUP_CONCAT(t.name SEPARATOR ', ') FROM classroom_teachers ct JOIN users t ON t.id=ct.teacher_id WHERE ct.classroom_id=c.id) teachers,
                  (SELECT GROUP_CONCAT(ct.teacher_id) FROM classroom_teachers ct WHERE ct.classroom_id=c.id) teacher_ids,
                  (SELECT COUNT(*) FROM assignments a WHERE a.classroom_id=c.id) assignments
                  FROM classrooms c WHERE c.id IN (" . in_list($ids) . ") ORDER BY c.name");
    foreach ($list as &$c) $c['teacher_ids'] = $c['teacher_ids'] ? array_map('intval', explode(',', $c['teacher_ids'])) : [];
    unset($c);
    $out = ['classrooms' => $list, 'enrolled' => array_sum(array_column($list, 'students')), 'assignments' => array_sum(array_column($list, 'assignments'))];
    if ($u['role'] === 'admin') $out['teachers'] = rows("SELECT id,name FROM users WHERE role='teacher' AND status='active' ORDER BY name");
    return $out;
}

function common_leaderboard(): array {
    $u = require_login();
    $scope = s('scope', 10) === 'class' && $u['classroom_id'] ? 'class' : 'all';
    $w = "role='student' AND status='active'"; $p = [];
    if ($scope === 'class') { $w .= ' AND classroom_id=?'; $p[] = $u['classroom_id']; }
    $top = rows("SELECT id,name,xp,avatar FROM users WHERE $w ORDER BY xp DESC, id ASC LIMIT 10", $p);
    foreach ($top as &$t) { $t['level'] = level_info((int)$t['xp'])['level']; $t['is_me'] = (int)$t['id'] === (int)$u['id']; $t['xp'] = (int)$t['xp']; }
    unset($t);
    $total = (int)val("SELECT COUNT(*) FROM users WHERE $w", $p);
    $out = ['scope' => $scope, 'top' => $top, 'total' => $total];
    if ($u['role'] === 'student') {
        $out['my_rank'] = 1 + (int)val("SELECT COUNT(*) FROM users WHERE $w AND (xp>? OR (xp=? AND id<?))", array_merge($p, [$u['xp'], $u['xp'], $u['id']]));
        $third = $top[2]['xp'] ?? 0;
        $out['xp_to_top3'] = max(0, $third - (int)$u['xp'] + 1);
        $out['my_xp'] = (int)$u['xp'];
        if (!array_filter($top, fn($t) => $t['is_me'])) $out['me'] = ['name' => $u['name'], 'xp' => (int)$u['xp'], 'avatar' => (int)$u['avatar'], 'level' => level_info((int)$u['xp'])['level']];
    }
    return $out;
}

function class_completion(array $classIds): array {
    $in = in_list($classIds);
    return rows("SELECT c.id,c.name,
        (SELECT COUNT(*) FROM users s WHERE s.classroom_id=c.id AND s.role='student') students,
        (SELECT ROUND(AVG(s.xp)) FROM users s WHERE s.classroom_id=c.id AND s.role='student') avg_xp,
        (SELECT COUNT(*) FROM assignments a WHERE a.classroom_id=c.id AND a.status='published') tasks,
        (SELECT COUNT(*) FROM assignment_solved z JOIN assignments a ON a.id=z.assignment_id WHERE a.classroom_id=c.id) solved
        FROM classrooms c WHERE c.id IN ($in) ORDER BY c.name");
}

function common_reports(): array {
    $u = require_role('admin', 'teacher');
    $ids = teacher_class_ids($u); $in = in_list($ids);
    $cls = class_completion($ids);
    foreach ($cls as &$c) {
        $den = (int)$c['students'] * (int)$c['tasks'];
        $c['completion'] = $den ? min(100, (int)round($c['solved'] / $den * 100)) : 0;
    }
    unset($c);
    $den = array_sum(array_map(fn($c) => $c['students'] * $c['tasks'], $cls)); $num = array_sum(array_column($cls, 'solved'));
    $depts = rows("SELECT c.department name, COUNT(DISTINCT c.id) classes FROM classrooms c WHERE c.id IN ($in) AND c.department<>'' GROUP BY c.department");
    foreach ($depts as &$d) {
        $d['completion'] = 0; $s = 0; $t = 0;
        foreach ($cls as $c) { $dep = val('SELECT department FROM classrooms WHERE id=?', [$c['id']]); if ($dep === $d['name']) { $s += $c['solved']; $t += $c['students'] * $c['tasks']; } }
        $d['completion'] = $t ? min(100, (int)round($s / $t * 100)) : 0;
    }
    unset($d);
    require_once __DIR__ . '/admin.php';
    return [
        'completion' => $den ? min(100, (int)round($num / $den * 100)) : 0,
        'avg_xp' => (int)val("SELECT ROUND(AVG(xp)) FROM users WHERE role='student' AND classroom_id IN ($in)"),
        'tasks' => (int)val("SELECT COUNT(*) FROM assignments WHERE classroom_id IN ($in)"),
        'submissions' => (int)val("SELECT COUNT(*) FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.classroom_id IN ($in)"),
        'week' => week_activity($ids), 'classes' => $cls, 'departments' => $depts,
    ];
}

/** CSV download (outputs directly) */
function common_report_csv(): array {
    $u = require_role('admin', 'teacher');
    $in = in_list(teacher_class_ids($u));
    $data = rows("SELECT s.reg_no,s.name,c.name classroom,s.xp,s.streak,s.last_active,
        (SELECT COUNT(*) FROM assignment_solved z WHERE z.student_id=s.id) assignments_solved,
        (SELECT COUNT(*) FROM interview_solved i WHERE i.student_id=s.id) interview_solved
        FROM users s LEFT JOIN classrooms c ON c.id=s.classroom_id
        WHERE s.role='student' AND s.classroom_id IN ($in) ORDER BY c.name, s.name");
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="CodeQuest_Report_' . date('Y-m-d') . '.csv"');
    $f = fopen('php://output', 'w'); fwrite($f, "\xEF\xBB\xBF");
    fputcsv($f, ['Reg No', 'Name', 'Classroom', 'XP', 'Level', 'Streak', 'Assignments Solved', 'Interview Solved', 'Last Active']);
    foreach ($data as $r) {
        $safe = fn($v) => is_string($v) && preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v;   // CSV-injection guard
        fputcsv($f, [$safe($r['reg_no']), $safe($r['name']), $safe($r['classroom']), $r['xp'], level_info((int)$r['xp'])['level'], $r['streak'], $r['assignments_solved'], $r['interview_solved'], $r['last_active']]);
    }
    fclose($f); exit;
}

/** Stream an uploaded submission file */
function common_download(): array {
    $u = require_login();
    $s = row('SELECT s.*,a.classroom_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?', [n('id')]) ?: fail('File not found', 404);
    $ok = $u['role'] === 'admin' || ($u['role'] === 'student' && (int)$s['student_id'] === (int)$u['id'])
        || ($u['role'] === 'teacher' && in_array((int)$s['classroom_id'], teacher_class_ids($u), true));
    if (!$ok || !$s['file_path']) fail('File not found', 404);
    $path = __DIR__ . '/../uploads/' . basename($s['file_path']);
    if (!is_file($path)) fail('File not found', 404);
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . str_replace('"', '', basename((string)$s['file_name'])) . '"');
    header('Content-Length: ' . filesize($path));
    header('X-Content-Type-Options: nosniff');
    readfile($path); exit;
}
