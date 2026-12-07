<?php
/* ===========================================================
   CodeQuest configuration  –  EDIT THIS FILE FOR YOUR SERVER
   =========================================================== */
return [

  /* ---- MySQL / MariaDB (XAMPP default: user root, empty password) ---- */
  'db' => [
    'host' => getenv('CQ_DB_HOST') ?: '127.0.0.1',
    'port' => 3306,
    'name' => getenv('CQ_DB_NAME') ?: 'codequest',
    'user' => getenv('CQ_DB_USER') ?: 'root',
    'pass' => getenv('CQ_DB_PASS') ?: '',
  ],

  /* ---- Judge0 (code execution) ----
     Option A  RapidAPI : url 'https://judge0-ce.p.rapidapi.com'
                          headers ['X-RapidAPI-Key'=>'YOUR_KEY','X-RapidAPI-Host'=>'judge0-ce.p.rapidapi.com']
     Option B  Self-host : url 'http://YOUR_SERVER:2358'  (headers ['X-Auth-Token'=>'...'] if you set AUTHN_TOKEN)
     Option C  Public CE instance for quick testing only: url 'https://ce.judge0.com'  (rate limited)
     Keep url '' to disable running code. */
  'judge0' => [
    'url'      => getenv('CQ_JUDGE0_URL') ?: '',
    'headers'  => [],
    'timeout'  => 30,       // seconds to wait for one run
    'cpu_time' => 5,        // seconds per test
    'memory_kb'=> 256000,
  ],

  /* ---- LOCAL RUNNER (free, for a DEMO on your own computer only) ----
     Runs the student's code directly with the compilers installed on THIS computer.
     Needs: Python, Java JDK (javac), and GCC/MinGW (gcc, g++) in your PATH.
     It only works when you open the site from the same computer (localhost).
     NEVER enable this on a real server: it runs code without a sandbox. Use Judge0 there. */
  'local_runner' => [
    'enabled'  => true,   // set true ONLY for a demo on your own computer
    'timeout'  => 5,
    'commands' => [
      'python' => getenv('CQ_PY') ?: 'python',   // Windows: 'python' or 'py'
      'gcc'    => 'gcc',
      'gpp'    => 'g++',
      'javac'  => 'javac',
      'java'   => 'java',
    ],
  ],

  /* Judge0 language ids (Judge0 CE). Check GET {url}/languages if you use another version. */
  'lang_ids' => ['c' => 50, 'cpp' => 54, 'py' => 71, 'java' => 62],

  'app' => [
    'timezone' => 'Asia/Kolkata',
    'debug'    => false,    // true = show real error messages (only while developing)
    'idle_minutes' => 480,  // auto logout after inactivity
  ],

  'xp' => [
    'chest'     => 50,      // daily chest reward
    'per_level' => 250,     // XP needed for each level
  ],

  'limits' => [
    'runs_per_minute' => 20,   // per user (Run + Submit)
    'upload_mb'       => 5,
    'upload_ext'      => ['pdf','zip','doc','docx','txt','png','jpg','jpeg','html','css','js','py','java','c','cpp'],
  ],
];
