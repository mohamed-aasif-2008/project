# CodeQuest – Setup Guide (XAMPP / any PHP server)

**Stack:** HTML/CSS/JS (frontend) + PHP 8.0+ (API) + MySQL/MariaDB + Judge0 (code running) + Monaco (VS Code editor).

## 1. Folder layout
```
CodeQuest/
 ├─ index.html, student.html, admin.html, ...   ← pages (frontend)
 ├─ assets/    api.js app.js pages.js arena.js editor.js interview.js style.css
 ├─ api/       index.php (router) · config.php ← EDIT · lib/ · routes/ · uploads/
 ├─ sql/       schema.sql · interview_data.json (100 questions)
 └─ install.php   ← run ONCE, then delete
```

## 2. Install (XAMPP on Windows)
1. Install XAMPP (PHP 8.0 or newer). Start **Apache** and **MySQL** in the XAMPP panel.
2. Copy the whole `CodeQuest` folder into `C:\xampp\htdocs\`.
3. Check `php.ini` has these enabled (XAMPP default): `pdo_mysql`, `curl`, `mbstring`.
4. Open `api/config.php` → DB user/password (XAMPP default: `root` and empty password – already set).
5. Open **http://localhost/CodeQuest/install.php** → choose admin username + password → tick *demo data* if you want samples → **Install**.
6. **Delete `install.php`** from the folder.
7. Open **http://localhost/CodeQuest/** and login as the admin.

Terminal alternative: `php install.php --admin=admin --password=YourPass@123 --demo`

## 3. Connect Judge0 (so code really runs)
Edit `api/config.php` → `judge0`:

| Option | url | headers |
|---|---|---|
| RapidAPI (easiest) | `https://judge0-ce.p.rapidapi.com` | `['X-RapidAPI-Key'=>'YOUR_KEY','X-RapidAPI-Host'=>'judge0-ce.p.rapidapi.com']` |
| Self-hosted (best for a college) | `http://YOUR_SERVER:2358` | `['X-Auth-Token'=>'...']` only if you set one |
| Public CE (testing only, rate limited) | `https://ce.judge0.com` | none |

The API key stays on the server (PHP) – students never see it. Language IDs (C 50, C++ 54, Python 71, Java 62) are in `lang_ids`;
confirm them with `GET {url}/languages` if your Judge0 version differs.

### 3b. FREE demo mode (no Judge0, no signup) – for showing the project on your own laptop
Runs the code directly with compilers installed on your computer. **Demo only – never on a real server** (no sandbox).
1. Install: **Python 3**, **Java JDK** (so `javac` works) and **MinGW-w64 / GCC** (`gcc`, `g++`) and add them to the Windows PATH
   (check in Command Prompt: `python --version`, `javac -version`, `gcc --version`, `g++ --version`).
2. In `api/config.php` set `'local_runner' => ['enabled' => true, ...]`. Leave Judge0 `url` empty.
3. Open the site as `http://localhost/CodeQuest/` on the same computer. It refuses requests from other computers.
4. If `python` does not work on your PC, change `'python'` to `'py'` in the same block.
Before the real launch: set `enabled => false` and use Judge0.

## 4. How the system works
* **No public sign-up.** Admin creates teachers & students (one by one or **CSV import**). Everyone gets a temporary password and must change it at first login.
* **Admin** → teachers, students, classrooms, reports. **Teacher** → missions (with hidden test cases), reviews, reports. **Student** → missions, interview bank, rank board, rewards.
* **Rules enforced in the database (cannot be cheated from the browser):**
  * Daily chest: once per day per student (`chest_claims` primary key).
  * Every mission / interview question gives XP only once (`assignment_solved`, `interview_solved` primary keys).
  * Hidden test cases never leave the server.
* **Interview bank:** 25 different questions per language (C, C++, Python, Java), stored in the database.
* **Login safety:** bcrypt passwords, session cookie (HttpOnly, SameSite), CSRF token on every write, lock after 8 wrong attempts / 15 min, role checks on every API call.

## 4b. Test mode (anti-cheating) and XP rules
Inside the code editor (missions AND interview questions) the student **cannot cut, copy, paste, drag text or open the right-click menu**.
Every attempt, and every time the student leaves the tab/window (switch tab, minimise, Alt+Tab), is a **warning** counted per question in the database:

| Warnings on one question | What happens |
|---|---|
| 1-2 | Warning shown to the student |
| **3** | Every teacher of the student's classroom gets an alert (bell 🔔 in the top bar + red card on the Teacher dashboard, also in the admin live feed). If no teacher is assigned, the admins are alerted |
| **6** | **-100 XP** (once per question). A big "−100 XP" screen is shown to the student and the teacher is told again |

* Practising a question the student already solved is never penalised.
* The teacher sees the warning count when evaluating a submission.
* A web page **cannot prevent** minimising, using another device/phone, or typing the answer manually from memory. It can only block the clipboard and record what happens. Pair it with teacher supervision for serious exams.
* Old databases upgrade themselves automatically on the first request (3 new tables); nothing to run.

**File missions:** when the teacher gives marks, the student gets XP = mission XP × marks ÷ max marks (example: 2/50 marks on a 120 XP mission = 5 XP). If the teacher changes the marks later, the XP is corrected up or down. Programming missions give full XP when all tests pass.

## 5. CSV import format (Admin → Players → Import CSV)
```
name, reg_no, classroom
Karthik, CQ26001, II Computer · A
```
`reg_no` becomes the username. Classroom name must match exactly. Download the credentials file shown after import.

## 6. Going live checklist
* `api/config.php` → `'debug' => false`, strong DB password (not empty root).
* Use **HTTPS**. Delete `install.php`.
* Apache: keep the `.htaccess` files (they block `sql/`, `api/lib`, `api/uploads`, `config.php`). On Nginx, add equivalent `deny` rules.
* Back up the MySQL database regularly.
* Judge0: self-host for many students; RapidAPI free plans have daily limits.

## 7. Adding / changing questions
Edit `sql/interview_data.json` **before** installing, or insert rows into `interview_questions` + `interview_tests` (first test with `is_sample=1` is shown to students, the others are hidden).

## 8. Troubleshooting
| Problem | Fix |
|---|---|
| "Cannot reach the server" | Apache not running, or folder not under `htdocs` |
| Installer: cannot connect to MySQL | Start MySQL, check `api/config.php` |
| "Code execution is not configured" | Set the Judge0 `url` in `api/config.php` |
| "Judge0 error (HTTP 401/403)" | Wrong API key / headers |
| Editor looks plain | Monaco loads from the internet (CDN). Offline = simple editor is used automatically |
| Sound silent at first | Browsers need one click/tap before audio. Tap anywhere once |
