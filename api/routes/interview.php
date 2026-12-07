<?php
/* ===== Interview bank (per-language questions) ===== */

function interview_list(): array {
    $u = require_role('student');
    $lang = s('lang', 6);
    if (!isset(j0_langs()[$lang])) fail('Unknown language');
    $list = rows("SELECT q.id,q.pos,q.title,q.level,q.description,q.input_format,q.xp, (s.student_id IS NOT NULL) solved
                  FROM interview_questions q LEFT JOIN interview_solved s ON s.question_id=q.id AND s.student_id=?
                  WHERE q.lang=? ORDER BY q.pos", [$u['id'], $lang]);
    foreach ($list as &$r) { $r['id'] = (int)$r['id']; $r['solved'] = (bool)$r['solved']; $r['xp'] = (int)$r['xp']; }
    unset($r);
    $sum = rows("SELECT q.lang, COUNT(*) total, SUM(s.student_id IS NOT NULL) solved, COALESCE(SUM(CASE WHEN s.student_id IS NOT NULL THEN q.xp END),0) xp, SUM(q.xp) xp_total
                 FROM interview_questions q LEFT JOIN interview_solved s ON s.question_id=q.id AND s.student_id=? GROUP BY q.lang", [$u['id']]);
    $summary = [];
    foreach ($sum as $r) $summary[$r['lang']] = ['total' => (int)$r['total'], 'solved' => (int)$r['solved'], 'xp' => (int)$r['xp'], 'xp_total' => (int)$r['xp_total']];
    return ['questions' => $list, 'summary' => $summary];
}

function interview_get(): array {
    $u = require_role('student');
    $q = row('SELECT * FROM interview_questions WHERE id=?', [n('id')]) ?: fail('Question not found', 404);
    $q['samples'] = rows('SELECT stdin,expected FROM interview_tests WHERE question_id=? AND is_sample=1 ORDER BY id', [$q['id']]);
    $q['solved'] = (bool)val('SELECT 1 FROM interview_solved WHERE student_id=? AND question_id=?', [$u['id'], $q['id']]);
    $q['total'] = (int)val('SELECT COUNT(*) FROM interview_questions WHERE lang=?', [$q['lang']]);
    return $q;
}
