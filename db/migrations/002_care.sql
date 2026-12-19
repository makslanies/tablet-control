ALTER TABLE plans ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN starts INTEGER;
ALTER TABLE plans ADD COLUMN ends INTEGER;
ALTER TABLE plans ADD COLUMN drug TEXT;
ALTER TABLE plans ADD COLUMN units REAL;
ALTER TABLE doses ADD COLUMN reason TEXT;
ALTER TABLE doses ADD COLUMN alerted INTEGER;
ALTER TABLE doses ADD COLUMN drug TEXT;
ALTER TABLE doses ADD COLUMN closed INTEGER;
UPDATE plans SET drug=substr(label,1,instr(label,' — ')-1) WHERE instr(label,' — ')>0;
UPDATE doses SET drug=substr(label,1,instr(label,' — ')-1) WHERE instr(label,' — ')>0;
CREATE TABLE inventory(uid INTEGER,drug TEXT,balance REAL,threshold REAL,warn INTEGER,PRIMARY KEY(uid,drug));
CREATE TABLE reports(day INTEGER PRIMARY KEY,retry INTEGER);
CREATE TABLE skip_input(uid INTEGER PRIMARY KEY,dose INTEGER,expires INTEGER);
CREATE INDEX overdue ON doses(due) WHERE taken IS NULL AND reason IS NULL AND closed IS NULL AND alerted IS NULL;
DROP TRIGGER IF EXISTS clear_pending;
CREATE TRIGGER clear_pending AFTER UPDATE OF label,slot,days,paused,starts,ends ON plans
WHEN OLD.label<>NEW.label OR OLD.slot<>NEW.slot OR OLD.days<>NEW.days OR NEW.paused=1 OR OLD.starts IS NOT NEW.starts OR OLD.ends IS NOT NEW.ends
BEGIN
 UPDATE doses SET retry=NULL,closed=1 WHERE plan=NEW.id AND taken IS NULL AND reason IS NULL;
END;
CREATE TRIGGER debit AFTER UPDATE OF taken ON doses WHEN OLD.taken IS NULL AND NEW.taken IS NOT NULL
BEGIN
 UPDATE inventory SET balance=max(0,round(balance-(SELECT units FROM plans WHERE id=NEW.plan),4)),
 warn=CASE WHEN balance>threshold AND round(balance-(SELECT units FROM plans WHERE id=NEW.plan),4)<=threshold THEN 0 ELSE warn END
 WHERE uid=NEW.uid AND drug=NEW.drug AND (SELECT units FROM plans WHERE id=NEW.plan)>0;
END;
