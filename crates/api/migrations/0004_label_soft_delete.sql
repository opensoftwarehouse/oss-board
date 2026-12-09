-- Deleting a label hides it instead of dropping the row, so Undo brings it
-- back with every task it was on: task_labels rows stay, and reads skip
-- labels with deleted_at set.
ALTER TABLE labels ADD COLUMN deleted_at timestamptz;
