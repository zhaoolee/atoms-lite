CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY, expires timestamptz NOT NULL
);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS skill_digest text;
CREATE UNIQUE INDEX IF NOT EXISTS session_skill ON sessions(skill_digest) WHERE skill_digest IS NOT NULL;
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY, name text NOT NULL, current_no integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY, project_id uuid REFERENCES projects(id) NOT NULL,
  request_id uuid NOT NULL UNIQUE, fingerprint text NOT NULL,
  base_no integer, state text NOT NULL, outcome text,
  steps text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS one_running ON tasks(project_id)
  WHERE state IN ('running','checking');
CREATE TABLE IF NOT EXISTS messages (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id), task_id uuid NOT NULL REFERENCES tasks(id),
  role text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS versions (
  project_id uuid NOT NULL REFERENCES projects(id),
  number integer NOT NULL, task_id uuid UNIQUE NOT NULL REFERENCES tasks(id),
  parent integer, source text NOT NULL, title text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, number),
  FOREIGN KEY (project_id, parent) REFERENCES versions(project_id, number)
);
CREATE INDEX IF NOT EXISTS project_messages ON messages(project_id,seq);
CREATE INDEX IF NOT EXISTS project_tasks ON tasks(project_id,created_at);

-- Keep the original index.html column so existing versions need no rewrite.
ALTER TABLE versions ADD COLUMN IF NOT EXISTS assets jsonb NOT NULL DEFAULT '{}';
ALTER TABLE versions ADD COLUMN IF NOT EXISTS built_html text;
ALTER TABLE versions ADD COLUMN IF NOT EXISTS npm_lock jsonb;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS stack text NOT NULL DEFAULT 'static';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS icon_path text;

-- A checkpoint can survive a stop, a failed check or an API restart.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS draft_files jsonb;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS input_draft uuid REFERENCES tasks(id);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'edit';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS draft_id uuid REFERENCES tasks(id);
