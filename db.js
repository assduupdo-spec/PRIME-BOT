const Database = require('better-sqlite3');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dir, { recursive: true });
const db = new Database(path.join(dir, 'prime.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
 guild_id TEXT PRIMARY KEY, welcome_channel TEXT, welcome_text TEXT DEFAULT 'ياهلا {user} في {server}',
 goodbye_channel TEXT, goodbye_text TEXT DEFAULT 'مع السلامة {user}', log_channel TEXT,
 ticket_category TEXT, ticket_staff_role TEXT, rating_channel TEXT,
 application_channel TEXT, application_staff_role TEXT, suggestion_channel TEXT,
 suggestion_review_channel TEXT, rules_channel TEXT, rules_role TEXT,
 dashboard_enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS tickets (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL UNIQUE,
 owner_id TEXT NOT NULL, type TEXT DEFAULT 'عام', status TEXT DEFAULT 'open',
 claimed_by TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, closed_at TEXT
);
CREATE TABLE IF NOT EXISTS ticket_ratings (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, ticket_id INTEGER NOT NULL,
 user_id TEXT NOT NULL, staff_id TEXT, rating INTEGER NOT NULL, comment TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(ticket_id,user_id)
);
CREATE TABLE IF NOT EXISTS applications (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 form_name TEXT NOT NULL, answers TEXT NOT NULL, status TEXT DEFAULT 'pending',
 reviewer_id TEXT, review_note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS suggestions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 message_id TEXT, title TEXT NOT NULL, details TEXT NOT NULL, status TEXT DEFAULT 'pending',
 upvotes TEXT DEFAULT '[]', downvotes TEXT DEFAULT '[]', staff_reply TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS rules (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, position INTEGER NOT NULL,
 body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rule_acceptances (
 guild_id TEXT NOT NULL, user_id TEXT NOT NULL, accepted_at TEXT DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(guild_id,user_id)
);
CREATE TABLE IF NOT EXISTS staff_points (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 amount INTEGER NOT NULL, reason TEXT NOT NULL, actor_id TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS violations (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 reason TEXT NOT NULL, points_deducted INTEGER DEFAULT 0, actor_id TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS leave_requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 start_date TEXT NOT NULL, end_date TEXT NOT NULL, reason TEXT NOT NULL,
 status TEXT DEFAULT 'pending', reviewer_id TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS attendance (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 check_in TEXT NOT NULL, check_out TEXT, duration_seconds INTEGER
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, actor_id TEXT,
 action TEXT NOT NULL, details TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS forms (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, name TEXT NOT NULL,
 questions TEXT NOT NULL, active INTEGER DEFAULT 1, cooldown_hours INTEGER DEFAULT 168,
 max_pending INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS application_drafts (
 id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, form_id INTEGER NOT NULL,
 user_id TEXT NOT NULL, page INTEGER DEFAULT 0, answers TEXT DEFAULT '[]',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS application_reviews (
 id INTEGER PRIMARY KEY AUTOINCREMENT, application_id INTEGER NOT NULL,
 guild_id TEXT NOT NULL, reviewer_id TEXT NOT NULL, action TEXT NOT NULL,
 note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
module.exports = db;

// Safe additive migrations for databases created by earlier PRIME builds.
try { db.prepare("ALTER TABLE forms ADD COLUMN cooldown_hours INTEGER DEFAULT 168").run(); } catch {}
try { db.prepare("ALTER TABLE forms ADD COLUMN max_pending INTEGER DEFAULT 1").run(); } catch {}
