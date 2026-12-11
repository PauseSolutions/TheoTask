CREATE TABLE IF NOT EXISTS people (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'Ältester',          -- Ältester | DAG | Verkündiger
  archived boolean NOT NULL DEFAULT false
);
-- Umbenennung: aus "Extern" und "Ohne Amt" wird "Verkündiger"
UPDATE people SET role = 'Verkündiger' WHERE role IN ('Extern', 'Ohne Amt');

CREATE TABLE IF NOT EXISTS projects (
  id serial PRIMARY KEY,
  name text NOT NULL,
  end_date date,                                   -- optional: Enddatum, die Restzeit wird angezeigt
  archived boolean NOT NULL DEFAULT false
);
-- Umstellung älterer Datenbanken: die Art (Dauerhaft/Einmalig) entfällt, dafür gibt es ein Enddatum
ALTER TABLE projects ADD COLUMN IF NOT EXISTS end_date date;
ALTER TABLE projects DROP COLUMN IF EXISTS kind;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date date; -- optional: Beginn des Projekts (Kalender)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'briefcase'; -- Symbol des Projekts (Filter, Karten)

CREATE TABLE IF NOT EXISTS tags (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE
);

-- Rubriken für Infos: frei anlegen, umbenennen, löschen, sortieren
CREATE TABLE IF NOT EXISTS rubrics (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  icon text NOT NULL DEFAULT 'folder',
  tone int NOT NULL DEFAULT 0,                     -- 0 bis 5: Farbe aus der Palette
  position int NOT NULL DEFAULT 0
);

-- Eine Tabelle für alle Kartenarten: task | ann | agenda | article | info | event (Termin)
CREATE TABLE IF NOT EXISTS cards (
  id serial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('task','ann','agenda','article','info')),
  title text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'offen',            -- Aufgabe: offen | gefragt (Nachgefragt) | erledigt (Done)
  due_date date,                                   -- Aufgabe: Wiedervorlage
  announce_date date,                              -- Bekanntmachung: Ansage am
  event_date date,                                 -- Termin: Beginn (immer ganztägig)
  event_end date,                                  -- Termin: letzter Tag, leer = eintägig
  mail_by date,                                    -- Bekanntmachung: E-Mail bis
  channel text NOT NULL DEFAULT 'Ansage',          -- Bekanntmachung: Ansage | E-Mail und Ansage | E-Mail
  ref text NOT NULL DEFAULT '',                    -- Agenda: Bezug
  url text NOT NULL DEFAULT '',                    -- Artikel: Link
  rubric_id int REFERENCES rubrics(id) ON DELETE SET NULL,  -- Info: Rubrik (leer = ohne Rubrik)
  confidential boolean NOT NULL DEFAULT false,     -- Info: vertraulich
  project_id int REFERENCES projects(id) ON DELETE SET NULL,
  archived boolean NOT NULL DEFAULT false,
  done_on date,                                    -- erledigt / angesagt / besprochen am
  converted boolean NOT NULL DEFAULT false,        -- Agenda: als Aufgabe angelegt
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cards_kind_idx ON cards(kind, archived);

-- Der Stand "Zugesagt" gibt es nicht mehr: gilt jetzt als "Nachgefragt"
UPDATE cards SET status = 'gefragt' WHERE status = 'zugesagt';

-- Umstellung älterer Datenbanken: feste Rubrik-Namen werden zu eigenen Rubriken
ALTER TABLE cards ADD COLUMN IF NOT EXISTS rubric_id int REFERENCES rubrics(id) ON DELETE SET NULL;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cards' AND column_name = 'rubric') THEN
    INSERT INTO rubrics(name, icon, tone, position)
      SELECT r,
        CASE r WHEN 'Listen' THEN 'list' WHEN 'Anweisungen' THEN 'book' WHEN 'Zugänge' THEN 'key' WHEN 'Sicherheit' THEN 'shield' WHEN 'Finanzen' THEN 'wallet' ELSE 'folder' END,
        CASE r WHEN 'Listen' THEN 0 WHEN 'Anweisungen' THEN 1 WHEN 'Zugänge' THEN 3 WHEN 'Sicherheit' THEN 2 WHEN 'Finanzen' THEN 4 ELSE 5 END,
        CASE r WHEN 'Listen' THEN 1 WHEN 'Anweisungen' THEN 2 WHEN 'Zugänge' THEN 3 WHEN 'Sicherheit' THEN 4 WHEN 'Finanzen' THEN 5 ELSE 9 END
      FROM (SELECT DISTINCT rubric AS r FROM cards WHERE kind = 'info') x
      ON CONFLICT (name) DO NOTHING;
    UPDATE cards c SET rubric_id = (SELECT id FROM rubrics WHERE name = c.rubric) WHERE c.kind = 'info';
    ALTER TABLE cards DROP COLUMN rubric;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS card_people (
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  person_id int NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, person_id)
);

-- Teilaufgaben (Schritte): geordnet, jeder Schritt gehört einer oder mehreren Personen. Der nächste Schritt ist erst dran,
-- wenn der vorherige erledigt ist.
CREATE TABLE IF NOT EXISTS subtasks (
  id serial PRIMARY KEY,
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  position int NOT NULL DEFAULT 0,
  title text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  done_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subtasks_card_idx ON subtasks(card_id, position);
CREATE TABLE IF NOT EXISTS subtask_people (
  subtask_id int NOT NULL REFERENCES subtasks(id) ON DELETE CASCADE,
  person_id int NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (subtask_id, person_id)
);

CREATE TABLE IF NOT EXISTS card_tags (
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  tag_id int NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, tag_id)
);

CREATE TABLE IF NOT EXISTS attachments (
  id serial PRIMARY KEY,
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  filename text NOT NULL,
  stored_name text NOT NULL,
  mime text NOT NULL DEFAULT 'application/octet-stream',
  size bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Kommentare und automatischer Verlauf (kind = 'comment' | 'history')
CREATE TABLE IF NOT EXISTS comments (
  id serial PRIMARY KEY,
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'comment',
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

-- Zugänge. Es gibt bewusst KEINEN Standard-Benutzer: Zugänge legt man auf dem Server per CLI an.
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login timestamptz
);
-- Welche Person in der Liste ist dieser Zugang? ("Das bin ich")
ALTER TABLE users ADD COLUMN IF NOT EXISTS person_id int REFERENCES people(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,                     -- SHA-256 des Cookie-Tokens, nie das Token selbst
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_ip text
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

-- Indizes für die Listen: jede Karte zählt Anhänge, Kommentare und Schritte, jede Person ihre Aufgaben
CREATE INDEX IF NOT EXISTS attachments_card_idx ON attachments(card_id);
CREATE INDEX IF NOT EXISTS comments_card_idx ON comments(card_id, kind);
CREATE INDEX IF NOT EXISTS card_people_person_idx ON card_people(person_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

-- Termine (Kartenart event): ganztägig, mit Beginn und optional letztem Tag. Ältere Datenbanken bekommen Spalten und Kartenart nachgerüstet.
ALTER TABLE cards ADD COLUMN IF NOT EXISTS event_date date;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS event_end date;
ALTER TABLE cards DROP CONSTRAINT IF EXISTS cards_kind_check;
ALTER TABLE cards ADD CONSTRAINT cards_kind_check CHECK (kind IN ('task','ann','agenda','article','info','event'));
CREATE INDEX IF NOT EXISTS cards_event_idx ON cards(event_date) WHERE kind = 'event';
