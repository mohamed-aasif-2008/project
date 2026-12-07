-- CodeQuest database schema (MySQL 5.7+ / MariaDB 10.3+)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;

CREATE TABLE IF NOT EXISTS classrooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  year_label VARCHAR(30) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT '',
  status ENUM('active','archived') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('admin','teacher','student') NOT NULL,
  username VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NULL,
  password_hash VARCHAR(255) NOT NULL,
  reg_no VARCHAR(40) NULL,
  department VARCHAR(80) NOT NULL DEFAULT '',
  classroom_id INT NULL,
  avatar TINYINT NOT NULL DEFAULT 0,
  xp INT NOT NULL DEFAULT 0,
  streak INT NOT NULL DEFAULT 0,
  best_streak INT NOT NULL DEFAULT 0,
  last_active DATE NULL,
  status ENUM('active','disabled') NOT NULL DEFAULT 'active',
  must_change_password TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_role (role), INDEX idx_class (classroom_id), INDEX idx_xp (xp),
  FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS classroom_teachers (
  classroom_id INT NOT NULL, teacher_id INT NOT NULL,
  PRIMARY KEY (classroom_id, teacher_id),
  FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Teacher-made missions (programming = auto-judged, file = teacher reviews)
CREATE TABLE IF NOT EXISTS assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  classroom_id INT NOT NULL,
  teacher_id INT NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  type ENUM('programming','file') NOT NULL DEFAULT 'programming',
  level ENUM('EASY','MEDIUM','HARD') NOT NULL DEFAULT 'EASY',
  language VARCHAR(10) NOT NULL DEFAULT 'py',
  xp INT NOT NULL DEFAULT 100,
  max_marks INT NOT NULL DEFAULT 100,
  due_date DATE NULL,
  starter_code MEDIUMTEXT NULL,
  input_format VARCHAR(200) NOT NULL DEFAULT '',
  status ENUM('draft','published') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_a_class (classroom_id),
  FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_tests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  assignment_id INT NOT NULL,
  stdin MEDIUMTEXT NOT NULL,
  expected MEDIUMTEXT NOT NULL,
  is_sample TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  assignment_id INT NOT NULL,
  student_id INT NOT NULL,
  language VARCHAR(10) NULL,
  code MEDIUMTEXT NULL,
  file_name VARCHAR(200) NULL,
  file_path VARCHAR(255) NULL,
  status ENUM('pending','accepted','failed','evaluated') NOT NULL DEFAULT 'pending',
  passed INT NOT NULL DEFAULT 0,
  total INT NOT NULL DEFAULT 0,
  marks INT NULL,
  feedback TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  evaluated_at TIMESTAMP NULL,
  INDEX idx_s_assign (assignment_id), INDEX idx_s_student (student_id),
  FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A mission can give XP only ONCE per student (enforced by the primary key)
CREATE TABLE IF NOT EXISTS assignment_solved (
  assignment_id INT NOT NULL, student_id INT NOT NULL,
  xp INT NOT NULL, solved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (assignment_id, student_id),
  FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Interview bank: every language has its OWN 25 questions
CREATE TABLE IF NOT EXISTS interview_questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lang VARCHAR(10) NOT NULL,
  pos TINYINT NOT NULL,
  title VARCHAR(160) NOT NULL,
  level ENUM('EASY','MEDIUM','HARD') NOT NULL,
  description TEXT NOT NULL,
  input_format VARCHAR(200) NOT NULL DEFAULT '',
  xp INT NOT NULL,
  UNIQUE KEY uq_lang_pos (lang,pos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interview_tests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  stdin MEDIUMTEXT NOT NULL,
  expected MEDIUMTEXT NOT NULL,
  is_sample TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (question_id) REFERENCES interview_questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interview_solved (
  student_id INT NOT NULL, question_id INT NOT NULL,
  xp INT NOT NULL, solved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, question_id),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES interview_questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Daily chest: one claim per student per day (enforced by the primary key)
CREATE TABLE IF NOT EXISTS chest_claims (
  student_id INT NOT NULL, day DATE NOT NULL, xp INT NOT NULL,
  PRIMARY KEY (student_id, day),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS xp_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  source ENUM('chest','assignment','interview','bonus','penalty') NOT NULL,
  ref_id INT NULL, xp INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_x_student (student_id), INDEX idx_x_date (created_at),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS activity_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL, title VARCHAR(160) NOT NULL, detail VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(64) NOT NULL, username VARCHAR(60) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_la (username, ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Exam integrity: cut/copy/paste/right-click/tab-switch attempts inside the code editor
CREATE TABLE IF NOT EXISTS integrity_flags (
  student_id INT NOT NULL, context ENUM('assignment','interview') NOT NULL, ref_id INT NOT NULL,
  cnt INT NOT NULL DEFAULT 0, alerted TINYINT(1) NOT NULL DEFAULT 0, penalized TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, context, ref_id),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS integrity_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL, context ENUM('assignment','interview') NOT NULL, ref_id INT NOT NULL,
  kind VARCHAR(20) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ie (student_id, context, ref_id),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS teacher_alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT NOT NULL, student_id INT NOT NULL,
  title VARCHAR(160) NOT NULL, detail VARCHAR(300) NOT NULL DEFAULT '',
  seen TINYINT(1) NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ta (teacher_id, seen),
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS=1;
