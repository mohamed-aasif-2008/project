<?php
function auth_me(): array {
    $u = me();
    if (!$u) json_out(['error' => 'Please login', 'csrf' => $_SESSION['csrf']], 401);
    return ['user' => public_user($u), 'csrf' => $_SESSION['csrf']];
}

function auth_login(): array {
    must('username', 'password');
    $name = s('username', 60); $pass = (string)in('password'); $role = s('role', 10);
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $fails = (int)val("SELECT COUNT(*) FROM login_attempts WHERE (username=? OR ip=?) AND created_at > (NOW() - INTERVAL 15 MINUTE)", [$name, $ip]);
    if ($fails >= 8) fail('Too many failed attempts. Try again after 15 minutes.', 429);

    $u = row('SELECT * FROM users WHERE username=? OR (reg_no=? AND reg_no<>\'\') OR (email=? AND email<>\'\') LIMIT 1', [$name, $name, $name]);
    if (!$u || !password_verify($pass, $u['password_hash'])) {
        q('INSERT INTO login_attempts(ip,username) VALUES(?,?)', [$ip, $name]);
        fail('Wrong username or password', 401);
    }
    if ($u['status'] !== 'active') fail('This account is disabled. Contact the admin.', 403);
    if ($role !== '' && $role !== $u['role']) fail('This is a ' . strtoupper($u['role']) . ' account. Pick the ' . strtoupper($u['role']) . ' tab.', 403);

    q('DELETE FROM login_attempts WHERE username=?', [$name]);
    if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT))
        q('UPDATE users SET password_hash=? WHERE id=?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['last'] = time();
    if ($u['role'] === 'student') touch_streak((int)$u['id']);
    $u = row('SELECT * FROM users WHERE id=?', [$u['id']]);
    return ['user' => public_user($u), 'csrf' => $_SESSION['csrf']];
}

function auth_logout(): array {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) { $p = session_get_cookie_params(); setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']); }
    session_destroy();
    return ['ok' => true];
}

function auth_change_password(): array {
    $u = require_login();
    must('old_password', 'new_password');
    $new = (string)in('new_password');
    if (!password_verify((string)in('old_password'), $u['password_hash'])) fail('Current password is wrong');
    if (strlen($new) < 8) fail('New password must be at least 8 characters');
    if ($new === (string)in('old_password')) fail('New password must be different');
    q('UPDATE users SET password_hash=?, must_change_password=0 WHERE id=?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
    return ['ok' => true];
}

function auth_avatar(): array {
    $u = require_login();
    $a = n('avatar');
    if ($a < 0 || $a > 11) fail('Invalid avatar');
    q('UPDATE users SET avatar=? WHERE id=?', [$a, $u['id']]);
    return ['ok' => true];
}
