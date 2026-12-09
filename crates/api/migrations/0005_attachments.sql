-- Images on a task, usually screenshots (ADR 0024). The bytes are sealed with
-- the same AES-256-GCM keyring as descriptions (ADR 0019); name, type and size
-- stay plain so a task's list loads without decrypting anything.
CREATE TABLE attachments (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id       uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    name          text NOT NULL,
    content_type  text NOT NULL,
    size          integer NOT NULL,
    data          bytea NOT NULL,
    created_by    text NOT NULL REFERENCES users(id),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX attachments_by_task ON attachments (task_id, created_at);
