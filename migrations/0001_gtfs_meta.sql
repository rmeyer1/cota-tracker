-- Static GTFS version marker used to detect feed changes without clearing data manually.
CREATE TABLE IF NOT EXISTS "gtfs_meta" (
  "key" text PRIMARY KEY NOT NULL,
  "value" text NOT NULL
);
