CREATE TABLE IF NOT EXISTS users(uid INTEGER PRIMARY KEY,name TEXT);
CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,label TEXT,slot TEXT,due INTEGER, days INTEGER NOT NULL DEFAULT 127 CHECK(days BETWEEN 1 AND 127), paused INTEGER NOT NULL DEFAULT 0,starts INTEGER,ends INTEGER,drug TEXT,units REAL, UNIQUE(uid,label,slot));
CREATE TABLE IF NOT EXISTS doses(id INTEGER PRIMARY KEY AUTOINCREMENT,plan INTEGER,uid INTEGER,label TEXT,due INTEGER,retry INTEGER,taken INTEGER,notice INTEGER,reason TEXT,alerted INTEGER,drug TEXT,closed INTEGER,UNIQUE(plan,due));
CREATE INDEX IF NOT EXISTS pending ON doses(retry) WHERE taken IS NULL;
CREATE INDEX IF NOT EXISTS notifications ON doses(notice) WHERE taken IS NOT NULL AND notice IS NOT NULL;
CREATE TABLE IF NOT EXISTS dialogs(uid INTEGER PRIMARY KEY, token TEXT, state TEXT, expires INTEGER);
CREATE INDEX IF NOT EXISTS dose_history ON doses(uid,due DESC,id DESC);
CREATE TABLE IF NOT EXISTS inventory(uid INTEGER,drug TEXT,balance REAL,threshold REAL,warn INTEGER,PRIMARY KEY(uid,drug));
CREATE TABLE IF NOT EXISTS reports(day INTEGER PRIMARY KEY,retry INTEGER);
CREATE TABLE IF NOT EXISTS skip_input(uid INTEGER PRIMARY KEY,dose INTEGER,expires INTEGER);
CREATE INDEX IF NOT EXISTS overdue ON doses(due) WHERE taken IS NULL AND reason IS NULL AND closed IS NULL AND alerted IS NULL;
DROP TRIGGER IF EXISTS clear_pending;
CREATE TRIGGER clear_pending AFTER UPDATE OF label,slot,days,paused,starts,ends ON plans
WHEN OLD.label<>NEW.label OR OLD.slot<>NEW.slot OR OLD.days<>NEW.days OR NEW.paused=1 OR OLD.starts IS NOT NEW.starts OR OLD.ends IS NOT NEW.ends
BEGIN
 UPDATE doses SET retry=NULL,closed=1 WHERE plan=NEW.id AND taken IS NULL AND reason IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS debit AFTER UPDATE OF taken ON doses WHEN OLD.taken IS NULL AND NEW.taken IS NOT NULL
BEGIN
 UPDATE inventory SET balance=max(0,round(balance-(SELECT units FROM plans WHERE id=NEW.plan),4)),
 warn=CASE WHEN balance>threshold AND round(balance-(SELECT units FROM plans WHERE id=NEW.plan),4)<=threshold THEN 0 ELSE warn END
 WHERE uid=NEW.uid AND drug=NEW.drug AND (SELECT units FROM plans WHERE id=NEW.plan)>0;
END;
CREATE TABLE IF NOT EXISTS web_access (digest TEXT PRIMARY KEY, admin TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS access_expiry ON web_access(expires);
