CREATE TABLE IF NOT EXISTS people (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'Ältester',          -- Ältester | DAG | Ohne Amt
  archived boolean NOT NULL DEFAULT false
);
-- Umbenennung: aus "Extern" wird "Ohne Amt" (alle gehören zur Versammlung)
UPDATE people SET role = 'Ohne Amt' WHERE role = 'Extern';

CREATE TABLE IF NOT EXISTS projects (
  id serial PRIMARY KEY,
  name text NOT NULL,
  end_date date,                                   -- optional: Enddatum, die Restzeit wird angezeigt
  archived boolean NOT NULL DEFAULT false
);
-- Umstellung älterer Datenbanken: die Art (Dauerhaft/Einmalig) entfällt, dafür gibt es ein Enddatum
ALTER TABLE projects ADD COLUMN IF NOT EXISTS end_date date;
ALTER TABLE projects DROP COLUMN IF EXISTS kind;

CREATE TABLE IF NOT EXISTS tags (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE
);

-- Eine Tabelle für alle Kartenarten: task | ann | agenda | article | info
CREATE TABLE IF NOT EXISTS cards (
  id serial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('task','ann','agenda','article','info')),
  title text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'offen',            -- Aufgabe: offen | gefragt | zugesagt | erledigt
  due_date date,                                   -- Aufgabe: Wiedervorlage
  announce_date date,                              -- Bekanntmachung: Ansage am
  mail_by date,                                    -- Bekanntmachung: E-Mail bis
  channel text NOT NULL DEFAULT 'Ansage',          -- Bekanntmachung: Ansage | E-Mail und Ansage | E-Mail
  ref text NOT NULL DEFAULT '',                    -- Agenda: Bezug
  url text NOT NULL DEFAULT '',                    -- Artikel: Link
  rubric text NOT NULL DEFAULT 'Anweisungen',      -- Info: Rubrik
  confidential boolean NOT NULL DEFAULT false,     -- Info: vertraulich
  project_id int REFERENCES projects(id) ON DELETE SET NULL,
  archived boolean NOT NULL DEFAULT false,
  done_on date,                                    -- erledigt / angesagt / besprochen am
  converted boolean NOT NULL DEFAULT false,        -- Agenda: als Aufgabe angelegt
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cards_kind_idx ON cards(kind, archived);

CREATE TABLE IF NOT EXISTS card_people (
  card_id int NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  person_id int NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, person_id)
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

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,                     -- SHA-256 des Cookie-Tokens, nie das Token selbst
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_ip text
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
