-- The product's tables (docs/backend-plan.md, phase 1). Better Auth keeps its
-- own tables (user, session, account, verification) in the same database and
-- owns them; nothing here references them (ADR 0018).

-- People as the product shows them: name, GitHub handle, avatar. The id is
-- Better Auth's user id from the verified JWT. The API upserts the row from
-- the token's claims, so member lists never read Better Auth's tables. No
-- email: the product never shows it (ADR 0019).
CREATE TABLE users (
    id          text PRIMARY KEY,
    name        text NOT NULL,
    handle      text NOT NULL,
    avatar_url  text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- GitHub handles are case-insensitive; invites match on them
CREATE UNIQUE INDEX users_handle_key ON users (lower(handle));

CREATE TABLE workspaces (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
    name        text NOT NULL CHECK (btrim(name) <> ''),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    user_id       text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role          text NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
    joined_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, user_id)
);
-- "my workspaces" is the first query of every session
CREATE INDEX memberships_user_idx ON memberships (user_id);

CREATE TABLE invites (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id   uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    kind           text NOT NULL CHECK (kind IN ('link', 'github')),
    github_handle  text,
    role           text NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
    -- looked up by hash; the encrypted copy lets an admin copy the link again
    token_hash     bytea NOT NULL UNIQUE,
    token_secret   bytea NOT NULL,
    expires_at     timestamptz,
    max_uses       integer CHECK (max_uses BETWEEN 1 AND 1000),
    uses           integer NOT NULL DEFAULT 0 CHECK (uses >= 0),
    created_by     text NOT NULL REFERENCES users (id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    CHECK ((kind = 'github') = (github_handle IS NOT NULL))
);
CREATE INDEX invites_workspace_idx ON invites (workspace_id);

CREATE TABLE projects (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    key           text NOT NULL CHECK (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
    name          text NOT NULL CHECK (btrim(name) <> ''),
    -- last task number handed out; bumped with UPDATE ... RETURNING in the
    -- insert's transaction, because max(number) + 1 races under concurrent creates
    task_counter  integer NOT NULL DEFAULT 0,
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, key)
);

CREATE TABLE labels (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    name          text NOT NULL CHECK (btrim(name) <> ''),
    color         text NOT NULL CHECK (color IN ('gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink'))
);
CREATE INDEX labels_workspace_idx ON labels (workspace_id);

CREATE TABLE tasks (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id   uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    number       integer NOT NULL,
    title        text NOT NULL CHECK (btrim(title) <> ''),
    -- AES-256-GCM ciphertext with AAD "tasks.description:<id>" (ADR 0019)
    description  bytea,
    status       text NOT NULL CHECK (status IN ('backlog', 'todo', 'in_progress', 'review', 'done')),
    priority     text NOT NULL DEFAULT 'none' CHECK (priority IN ('none', 'urgent', 'high', 'medium', 'low')),
    assignee_id  text REFERENCES users (id) ON DELETE SET NULL,
    -- fractional-index keys compare byte by byte; the default collation
    -- would reorder cards (ADR 0006)
    rank         text COLLATE "C" NOT NULL,
    version      integer NOT NULL DEFAULT 1,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    deleted_at   timestamptz,
    UNIQUE (project_id, number)
);
-- the board query: live tasks of one project in rank order
CREATE INDEX tasks_board_idx ON tasks (project_id, status, rank) WHERE deleted_at IS NULL;

CREATE TABLE task_labels (
    task_id   uuid NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
    label_id  uuid NOT NULL REFERENCES labels (id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, label_id)
);
CREATE INDEX task_labels_label_idx ON task_labels (label_id);

-- Personal access tokens (ADR 0007): stored as a hash, shown once
CREATE TABLE access_tokens (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name          text NOT NULL CHECK (btrim(name) <> ''),
    scope         text NOT NULL CHECK (scope IN ('read', 'write')),
    token_hash    bytea NOT NULL UNIQUE,
    expires_at    timestamptz,
    last_used_at  timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX access_tokens_user_idx ON access_tokens (user_id);
