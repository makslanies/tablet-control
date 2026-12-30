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
-- Переименование препарата (меняется только название в label) приёмы не закрывает.
DROP TRIGGER IF EXISTS clear_pending;
CREATE TRIGGER clear_pending AFTER UPDATE OF label,slot,days,paused,starts,ends ON plans
WHEN (OLD.label<>NEW.label AND NOT coalesce(OLD.drug<>NEW.drug AND substr(OLD.label,length(OLD.drug)+1)=substr(NEW.label,length(NEW.drug)+1),0)) OR OLD.slot<>NEW.slot OR OLD.days<>NEW.days OR NEW.paused=1 OR OLD.starts IS NOT NEW.starts OR OLD.ends IS NOT NEW.ends
BEGIN
 UPDATE doses SET retry=NULL,closed=1 WHERE plan=NEW.id AND taken IS NULL AND reason IS NULL;
END;
DROP TRIGGER IF EXISTS debit;
CREATE TRIGGER debit AFTER UPDATE OF taken ON doses WHEN OLD.taken IS NULL AND NEW.taken IS NOT NULL
BEGIN
 UPDATE inventory SET balance=max(0,round(balance-(SELECT units FROM plans WHERE id=NEW.plan),4))
 WHERE uid=NEW.uid AND drug=NEW.drug AND (SELECT units FROM plans WHERE id=NEW.plan)>0;
END;
-- Запас с расходом в день по активным назначениям. threshold — порог в днях,
-- days_left — на сколько дней хватит остатка (NULL, если расхода нет).
DROP VIEW IF EXISTS stock;
CREATE VIEW stock AS SELECT i.uid,i.drug,i.balance,i.threshold,i.warn,r.rate,
 CASE WHEN r.rate>0 THEN round(i.balance/r.rate,1) END AS days_left
FROM inventory i LEFT JOIN (
 SELECT uid,drug,sum(units*((days&1>0)+(days&2>0)+(days&4>0)+(days&8>0)+(days&16>0)+(days&32>0)+(days&64>0)))/7.0 AS rate
 FROM plans WHERE paused=0 AND units>0 AND (ends IS NULL OR ends+1440>unixepoch()/60) GROUP BY uid,drug
) r ON r.uid=i.uid AND r.drug=i.drug;
CREATE TABLE IF NOT EXISTS web_access (digest TEXT PRIMARY KEY, admin TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS access_expiry ON web_access(expires);
-- Справочник препаратов. Пополняется сам из назначений; переименование
-- в кабинете меняет название в назначениях, запасах и истории.
CREATE TABLE IF NOT EXISTS drugs(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
INSERT OR IGNORE INTO drugs(name) SELECT drug FROM plans WHERE drug IS NOT NULL UNION SELECT drug FROM inventory;
DROP TRIGGER IF EXISTS plan_drug;
CREATE TRIGGER plan_drug AFTER INSERT ON plans WHEN NEW.drug IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO drugs(name) VALUES(NEW.drug);
END;
DROP TRIGGER IF EXISTS plan_drug_change;
CREATE TRIGGER plan_drug_change AFTER UPDATE OF drug ON plans WHEN NEW.drug IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO drugs(name) VALUES(NEW.drug);
END;
