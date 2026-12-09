-- How a person's cursor looks to others on a board (ADR 0023): a label hue,
-- a shape and a size, all from fixed sets the API checks. Null: the default.
ALTER TABLE users ADD COLUMN cursor jsonb;
