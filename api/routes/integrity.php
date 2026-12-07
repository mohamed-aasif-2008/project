<?php
/* ===== Exam integrity: report cut / copy / paste / right-click / tab-switch attempts =====
   Per student and per question (mission or interview question):
     3 attempts  -> every teacher of the student's classroom gets an alert
     6 attempts  -> 100 XP is removed (once for that question) and the teacher is told again
   The counters live in the database, so refreshing the page does not reset them. */

const INTEGRITY_ALERT_AT = 3;
const INTEGRITY_PENALTY_AT = 6;
const INTEGRITY_PENALTY_XP = 100;

function integrity_notify(array $u, string $title, string $detail): void {
    $ids = array_column(rows('SELECT teacher_id FROM classroom_teachers WHERE classroom_id=?', [(int)$u['classroom_id']]), 'teacher_id');
    if (!$ids) $ids = array_column(rows("SELECT id FROM users WHERE role='admin' AND status='active'"), 'id');   // no teacher assigned → admins
    foreach ($ids as $tid) q('INSERT INTO teacher_alerts(teacher_id,student_id,title,detail) VALUES(?,?,?,?)', [(int)$tid, $u['id'], mb_substr($title, 0, 160), mb_substr($detail, 0, 300)]);
    log_activity((int)$u['id'], $title, $detail);
}

function integrity_report(): array {
    $u = require_role('student');
    throttle('integrity', 80, 60);
    $ctx = s('context', 12); $id = n('id'); $kind = s('kind', 20);
    if (!in_array($kind, ['copy', 'cut', 'paste', 'contextmenu', 'tab_switch', 'drag'], true)) fail('Invalid event');
    if ($ctx === 'assignment') {
        $a = row("SELECT id,title,classroom_id FROM assignments WHERE id=? AND status='published'", [$id]) ?: fail('Mission not found', 404);
        if ((int)$a['classroom_id'] !== (int)$u['classroom_id']) fail('Not allowed', 403);
        $title = $a['title'];
        $solved = (bool)val('SELECT 1 FROM assignment_solved WHERE assignment_id=? AND student_id=?', [$id, $u['id']]);
    } elseif ($ctx === 'interview') {
        $qn = row('SELECT id,title,lang FROM interview_questions WHERE id=?', [$id]) ?: fail('Question not found', 404);
        $title = strtoupper($qn['lang']) . ' · ' . $qn['title'];
        $solved = (bool)val('SELECT 1 FROM interview_solved WHERE question_id=? AND student_id=?', [$id, $u['id']]);
    } else fail('Invalid context');
    if ($solved) return ['ignored' => true, 'count' => 0];          // practising an already solved question is never penalised

    q('INSERT INTO integrity_events(student_id,context,ref_id,kind) VALUES(?,?,?,?)', [$u['id'], $ctx, $id, $kind]);
    q('INSERT INTO integrity_flags(student_id,context,ref_id,cnt) VALUES(?,?,?,1) ON DUPLICATE KEY UPDATE cnt=cnt+1', [$u['id'], $ctx, $id]);
    $cnt = (int)val('SELECT cnt FROM integrity_flags WHERE student_id=? AND context=? AND ref_id=?', [$u['id'], $ctx, $id]);
    $out = ['count' => $cnt, 'alert_at' => INTEGRITY_ALERT_AT, 'penalty_at' => INTEGRITY_PENALTY_AT, 'alerted' => false, 'penalty' => 0];

    $summary = function () use ($u, $ctx, $id) {
        $k = rows('SELECT kind, COUNT(*) c FROM integrity_events WHERE student_id=? AND context=? AND ref_id=? GROUP BY kind', [$u['id'], $ctx, $id]);
        return implode(', ', array_map(fn($r) => str_replace('_', ' ', $r['kind']) . ' ×' . $r['c'], $k));
    };
    $who = $u['name'] . ($u['reg_no'] ? ' (' . $u['reg_no'] . ')' : '');

    if ($cnt >= INTEGRITY_ALERT_AT &&
        q('UPDATE integrity_flags SET alerted=1 WHERE student_id=? AND context=? AND ref_id=? AND alerted=0', [$u['id'], $ctx, $id])->rowCount() === 1) {
        integrity_notify($u, 'Possible malpractice: ' . $u['name'], "$who tried cut/copy/paste or left the page $cnt times on \"$title\" — " . $summary());
        $out['alerted'] = true;
    }
    if ($cnt >= INTEGRITY_PENALTY_AT &&
        q('UPDATE integrity_flags SET penalized=1 WHERE student_id=? AND context=? AND ref_id=? AND penalized=0', [$u['id'], $ctx, $id])->rowCount() === 1) {
        $cur = (int)val('SELECT xp FROM users WHERE id=?', [$u['id']]);
        $take = min(INTEGRITY_PENALTY_XP, $cur);
        if ($take > 0) {
            q('UPDATE users SET xp=xp-? WHERE id=?', [$take, $u['id']]);
            q("INSERT INTO xp_log(student_id,source,ref_id,xp) VALUES(?,'penalty',?,?)", [$u['id'], $id, -$take]);
        }
        integrity_notify($u, 'XP penalty applied: ' . $u['name'], "$who lost " . INTEGRITY_PENALTY_XP . " XP for repeated cut/copy/paste or tab switching on \"$title\" — " . $summary());
        $out['penalty'] = INTEGRITY_PENALTY_XP;
    }
    $out['user'] = public_user(row('SELECT * FROM users WHERE id=?', [$u['id']]));
    return $out;
}
