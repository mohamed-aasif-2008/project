<?php
/* ===== Run / Submit code through Judge0 (students) ===== */

/** Load what we need to judge: [langAllowed|null, language fixed?, tests[], meta] */
function judge_target(array $u): array {
    $ctx = s('context', 12); $id = n('id');
    if ($ctx === 'assignment') {
        $a = row("SELECT * FROM assignments WHERE id=? AND status='published' AND type='programming'", [$id]) ?: fail('Mission not found', 404);
        if ((int)$a['classroom_id'] !== (int)$u['classroom_id']) fail('This mission is not for your classroom', 403);
        $tests = rows('SELECT stdin,expected,is_sample FROM assignment_tests WHERE assignment_id=? ORDER BY id', [$id]);
        return ['assignment', $a, $tests, $a['language'] === 'any' ? null : $a['language']];
    }
    if ($ctx === 'interview') {
        $qn = row('SELECT * FROM interview_questions WHERE id=?', [$id]) ?: fail('Question not found', 404);
        $tests = rows('SELECT stdin,expected,is_sample FROM interview_tests WHERE question_id=? ORDER BY id', [$id]);
        return ['interview', $qn, $tests, $qn['lang']];
    }
    fail('Invalid context');
}
function judge_lang(?string $fixed): string {
    $lang = s('language', 6);
    if ($fixed !== null && $lang !== $fixed) fail('This question must be solved in ' . strtoupper($fixed));
    if (!isset(j0_langs()[$lang])) fail('Unsupported language');
    return $lang;
}

function judge_run(): array {
    $u = require_role('student');
    throttle('judge', (int)cfg('limits.runs_per_minute', 20), 60);
    [$ctx, $item, $tests, $fixed] = judge_target($u);
    $lang = judge_lang($fixed); $code = (string)in('code', '');
    if (trim($code) === '') fail('Write some code first');
    $custom = in('stdin', null);
    $sample = null; foreach ($tests as $t) if ($t['is_sample']) { $sample = $t; break; }
    if ($custom === null && !$sample) fail('No sample available. Type some input and run again.');
    $stdin = $custom !== null ? (string)$custom : (string)$sample['stdin'];
    $r = j0_run($lang, $code, $stdin);
    $out = ['ok' => $r['status_id'] === 3, 'status' => $r['status'], 'stdout' => $r['stdout'], 'time' => $r['time'], 'memory' => $r['memory'], 'input' => $stdin];
    if ($r['status_id'] !== 3) $out['error'] = j0_error_text($r);
    if ($custom === null && $sample && $r['status_id'] === 3) { $out['expected'] = $sample['expected']; $out['match'] = j0_same($r['stdout'], $sample['expected']); }
    return $out;
}

function judge_submit(): array {
    $u = require_role('student');
    throttle('judge', (int)cfg('limits.runs_per_minute', 20), 60);
    [$ctx, $item, $tests, $fixed] = judge_target($u);
    $lang = judge_lang($fixed); $code = (string)in('code', '');
    if (trim($code) === '') fail('Write some code first');
    if (!$tests) fail('This question has no tests yet');
    $res = j0_all($lang, $code, $tests);
    $xp = 0; $already = false;

    if ($ctx === 'assignment') {
        q('INSERT INTO submissions(assignment_id,student_id,language,code,status,passed,total) VALUES(?,?,?,?,?,?,?)',
          [$item['id'], $u['id'], $lang, $code, $res['all_ok'] ? 'accepted' : 'failed', $res['passed'], $res['total']]);
        if ($res['all_ok']) {
            $ins = q('INSERT IGNORE INTO assignment_solved(assignment_id,student_id,xp) VALUES(?,?,?)', [$item['id'], $u['id'], $item['xp']]);
            if ($ins->rowCount() === 1) { award_xp((int)$u['id'], 'assignment', (int)$item['id'], (int)$item['xp']); $xp = (int)$item['xp']; } else $already = true;
        }
    } else {
        $xpv = (int)$item['xp'];
        if ($res['all_ok']) {
            $ins = q('INSERT IGNORE INTO interview_solved(student_id,question_id,xp) VALUES(?,?,?)', [$u['id'], $item['id'], $xpv]);
            if ($ins->rowCount() === 1) { award_xp((int)$u['id'], 'interview', (int)$item['id'], $xpv); $xp = $xpv; } else $already = true;
        }
    }
    $fresh = public_user(row('SELECT * FROM users WHERE id=?', [$u['id']]));
    return $res + ['xp_awarded' => $xp, 'already_solved' => $already, 'user' => $fresh];
}
