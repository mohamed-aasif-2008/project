# CodeQuest end-to-end tests

This standalone Playwright suite covers the main CodeQuest journey across its admin, teacher, and student roles. It creates uniquely named test records in the app, runs through each role in the browser, and removes the database records at the end.

## Included coverage

- Login with invalid credentials, role mismatch, and valid credentials
- Admin creation of a classroom, teacher, and student, plus CSV import and account enable/disable
- Required first-login password changes
- Teacher publishing programming, file-upload, and draft missions
- Student visibility rules and hidden test-case protection
- Daily chest award and duplicate-claim protection
- Coding arena and interview question bank navigation
- Student role protection against admin API and page access
- File upload validation, submission, teacher integrity alert, and evaluation
- XP award, review feedback, leaderboard, profile, and CSV report download
- Optional successful programming submission against sample and hidden tests

## Requirements

- A separate, disposable CodeQuest test installation with a working MySQL/MariaDB database
- An active admin account for that installation
- Node.js 20 or newer
- Chromium installed for Playwright
- PHP and MySQL running in XAMPP or the server used for the test installation

Use a separate test database and app copy. The suite creates and deletes database fixtures; it uploads one file, and CodeQuest currently leaves uploaded files in `api/uploads` after their database rows are deleted. Do not point this at production or a database containing valuable data.

The supplied project archive contains `api/installed.lock`. If the test copy has not been installed, remove that lock file from the test copy, run the CodeQuest installer with demo data enabled, and then log in with the admin account created during installation. Do not change the original copy just to prepare the test environment.

## Install and run

From this folder:

```powershell
npm install
npx playwright install chromium
$env:CQ_BASE_URL = 'http://localhost/Codequest_M/'
$env:CQ_E2E_ADMIN_USER = 'admin'
$env:CQ_E2E_ADMIN_PASSWORD = 'your-test-admin-password'
npm test
```

Set `CQ_BASE_URL` to the URL of the test app root, including its trailing slash. For example, if the copied app folder is `C:\xampp\htdocs\CodeQuest`, use `http://localhost/CodeQuest/`.

The programming mission is always checked in the browser. To also run the submitted Python code through the configured Judge0 or local runner, set:

```powershell
$env:CQ_E2E_CODE_EXECUTION = '1'
npm test
```

That optional path submits `print(input())` against one visible and one hidden test case. It requires Python execution to be configured and available to the CodeQuest API.

## Reports

Playwright writes an HTML report under `playwright-report/` and retains traces, screenshots, and video for failures under `test-results/`. View the report with:

```powershell
npm run report
```

The suite is intentionally serial because each journey uses one browser session and shares its temporary classroom and accounts. If a run is interrupted before cleanup, search the app for the `E2E` classroom or `e2e` usernames and remove those records from the disposable test database.
