<?php
declare(strict_types=1);
/* CodeQuest API router.  Call:  api/index.php?r=module/action  */
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/judge0.php';
start_session();
ensure_schema();

$r = (string)($_GET['r'] ?? '');
if (!preg_match('#^([a-z]+)/([a-z_]+)$#', $r, $m)) fail('Unknown route', 404);
[$_, $mod, $act] = $m;
if (!in_array($mod, ['auth', 'admin', 'teacher', 'student', 'judge', 'interview', 'common', 'integrity'], true)) fail('Unknown route', 404);

if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $r !== 'auth/login') check_csrf();

require __DIR__ . "/routes/$mod.php";
$fn = "{$mod}_{$act}";
if (!function_exists($fn)) fail('Unknown route', 404);
json_out($fn());
