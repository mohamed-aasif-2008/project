<?php
/* Judge0 client + output comparison */

function j0_langs(): array { return cfg('lang_ids', []); }

/** Run ONE program. Returns normalized result array. */
function j0_run(string $lang, string $code, string $stdin): array {
    if (cfg('local_runner.enabled', false)) return j0_run_local($lang, $code, $stdin);
    $url = rtrim((string)cfg('judge0.url', ''), '/');
    if ($url === '') fail('Code execution is not configured yet. Ask the admin to set the Judge0 URL in api/config.php.', 503);
    $ids = j0_langs();
    if (!isset($ids[$lang])) fail('Unsupported language');
    if (strlen($code) > 100000) fail('Code is too long');
    $payload = json_encode([
        'language_id' => $ids[$lang],
        'source_code' => base64_encode($code),
        'stdin' => base64_encode($stdin),
        'cpu_time_limit' => (float)cfg('judge0.cpu_time', 5),
        'memory_limit' => (int)cfg('judge0.memory_kb', 256000),
    ]);
    $headers = ['Content-Type: application/json', 'Accept: application/json'];
    foreach ((array)cfg('judge0.headers', []) as $k => $v) $headers[] = "$k: $v";
    $ch = curl_init("$url/submissions?base64_encoded=true&wait=true&fields=stdout,stderr,compile_output,message,time,memory,status");
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => (int)cfg('judge0.timeout', 30), CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $res = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($res === false) fail('Judge0 is not reachable: ' . $err, 502);
    $j = json_decode($res, true);
    if (!is_array($j) || $http >= 400 || !isset($j['status'])) {
        error_log("[CodeQuest] Judge0 HTTP $http: " . substr((string)$res, 0, 300));
        fail($http === 429 ? 'Judge0 limit reached. Try again in a minute.' : 'Judge0 error (HTTP ' . $http . ')', 502);
    }
    $d = fn($k) => isset($j[$k]) && $j[$k] !== null ? (string)base64_decode((string)$j[$k]) : '';
    return [
        'status_id' => (int)$j['status']['id'], 'status' => (string)$j['status']['description'],
        'stdout' => $d('stdout'), 'stderr' => $d('stderr'), 'compile' => $d('compile_output'),
        'message' => $d('message'), 'time' => $j['time'] ?? null, 'memory' => $j['memory'] ?? null,
    ];
}

function norm_out(string $s): string {
    $s = str_replace("\r\n", "\n", $s);
    $lines = array_map('rtrim', explode("\n", $s));
    return rtrim(implode("\n", $lines));
}
function j0_same(string $out, string $expected): bool { return norm_out($out) === norm_out($expected); }

/** Short human text for a failed run. */
function j0_error_text(array $r): string {
    if ($r['status_id'] === 6) return trim($r['compile']) ?: 'Compilation error';
    $t = trim($r['stderr'] . "\n" . $r['message']);
    return $t !== '' ? $t : $r['status'];
}

/**
 * Run all tests. Hidden tests never reveal input/expected to the student.
 * @return array [passed,total,results[],all_ok,compile_error]
 */
function j0_all(string $lang, string $code, array $tests): array {
    $results = []; $passed = 0; $compile = null;
    foreach ($tests as $i => $t) {
        $r = j0_run($lang, $code, (string)$t['stdin']);
        $ok = $r['status_id'] === 3 && j0_same($r['stdout'], (string)$t['expected']);
        if ($ok) $passed++;
        $item = ['n' => $i + 1, 'ok' => $ok, 'status' => $r['status'], 'time' => $r['time'], 'sample' => (bool)$t['is_sample']];
        if ($t['is_sample']) { $item['input'] = $t['stdin']; $item['expected'] = $t['expected']; $item['actual'] = $r['stdout']; }
        if (!$ok && $r['status_id'] !== 3) $item['error'] = j0_error_text($r);
        if ($r['status_id'] === 6) { $compile = j0_error_text($r); $results[] = $item; break; }   // no point running more
        $results[] = $item;
    }
    return ['passed' => $passed, 'total' => count($tests), 'results' => $results, 'all_ok' => $passed === count($tests) && count($tests) > 0, 'compile_error' => $compile];
}


/* ===================== LOCAL RUNNER (demo on localhost only) ===================== */

/** Run one command (argv array, no shell). Returns [stdout, stderr, exitcode, timedOut]. */
function lr_proc(array $argv, string $cwd, string $stdin, float $timeout): array {
    $p = @proc_open($argv, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $cwd);
    if (!is_resource($p)) return ['', 'Cannot start: ' . $argv[0] . ' (is it installed and in PATH?)', 127, false];
    @fwrite($pipes[0], $stdin); fclose($pipes[0]);
    stream_set_blocking($pipes[1], false); stream_set_blocking($pipes[2], false);
    $out = $err = ''; $start = microtime(true); $timed = false; $exit = null;
    while (true) {
        $out .= (string)stream_get_contents($pipes[1]); $err .= (string)stream_get_contents($pipes[2]);
        $st = proc_get_status($p);
        if (!$st['running']) { $exit = $st['exitcode']; break; }
        if (microtime(true) - $start > $timeout) { proc_terminate($p); if (PHP_OS_FAMILY === 'Windows') @exec('taskkill /F /T /PID ' . (int)$st['pid'] . ' 2>NUL'); $timed = true; break; }
        if (strlen($out) > 200000) { proc_terminate($p); break; }
        usleep(8000);
    }
    $out .= (string)stream_get_contents($pipes[1]); $err .= (string)stream_get_contents($pipes[2]);
    fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
    return [substr($out, 0, 100000), substr($err, 0, 20000), $exit ?? -1, $timed];
}
function lr_rmdir(string $d): void {
    if (!is_dir($d)) return;
    foreach (scandir($d) as $f) if ($f !== '.' && $f !== '..') { $x = $d . DIRECTORY_SEPARATOR . $f; is_dir($x) ? lr_rmdir($x) : @unlink($x); }
    @rmdir($d);
}

function j0_run_local(string $lang, string $code, string $stdin): array {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    if (!in_array($ip, ['127.0.0.1', '::1'], true)) fail('The local runner works only on the same computer (localhost).', 403);
    if (strlen($code) > 100000) fail('Code is too long');
    $c = cfg('local_runner.commands', []); $to = (float)cfg('local_runner.timeout', 5);
    $win = PHP_OS_FAMILY === 'Windows'; $exe = $win ? '.exe' : '';
    $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cq_' . bin2hex(random_bytes(6));
    if (!mkdir($dir, 0700)) fail('Cannot create a temp folder', 500);
    $res = fn(int $id, string $name, string $out = '', string $err = '', string $comp = '', $time = null) =>
        ['status_id' => $id, 'status' => $name, 'stdout' => $out, 'stderr' => $err, 'compile' => $comp, 'message' => '', 'time' => $time, 'memory' => null];
    try {
        $files = ['c' => 'main.c', 'cpp' => 'main.cpp', 'py' => 'main.py', 'java' => 'Main.java'];
        if (!isset($files[$lang])) fail('Unsupported language');
        file_put_contents($dir . DIRECTORY_SEPARATOR . $files[$lang], $code);
        $run = null;
        if ($lang === 'py') $run = [$c['python'] ?? 'python', 'main.py'];
        else {
            $cmp = match ($lang) {
                'c' => [$c['gcc'] ?? 'gcc', 'main.c', '-O2', '-o', 'main'],
                'cpp' => [$c['gpp'] ?? 'g++', 'main.cpp', '-O2', '-o', 'main'],
                'java' => [$c['javac'] ?? 'javac', 'Main.java'],
            };
            [$o, $e, $x, $t] = lr_proc($cmp, $dir, '', 30);
            if ($x !== 0) return $res(6, 'Compilation Error', '', '', trim($e . $o) ?: 'Compiler not found or failed');
            $run = $lang === 'java' ? [$c['java'] ?? 'java', '-Xmx256m', '-cp', $dir, 'Main'] : [$dir . DIRECTORY_SEPARATOR . 'main' . $exe];
        }
        $t0 = microtime(true);
        [$o, $e, $x, $timed] = lr_proc($run, $dir, $stdin, $to);
        $time = number_format(microtime(true) - $t0, 3, '.', '');
        if ($timed) return $res(5, 'Time Limit Exceeded', $o, $e, '', $time);
        if ($x === 127 || ($x !== 0 && $lang === 'py' && stripos($e, 'not found') !== false && $o === '')) return $res(13, 'Internal Error', '', $e ?: 'Interpreter not found', '', $time);
        if ($x !== 0) return $res(11, 'Runtime Error (NZEC)', $o, $e, '', $time);
        return $res(3, 'Accepted', $o, $e, '', $time);
    } finally { lr_rmdir($dir); }
}
