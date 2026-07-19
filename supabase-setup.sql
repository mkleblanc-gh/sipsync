-- ============================================================
-- SipSync - Happy Hour Planner
-- Run this in your Supabase SQL editor to set up the database
-- ============================================================

-- Events table
CREATE TABLE IF NOT EXISTS events (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  date       DATE        NOT NULL,
  time       TIME        NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Votes table
-- user_name is stored as "FirstName LastInitial" (e.g. "John S")
-- vote: true = yes / thumbs up, false = no / thumbs down
CREATE TABLE IF NOT EXISTS votes (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id   UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_name  TEXT        NOT NULL,
  vote       BOOLEAN     NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT votes_event_user_unique UNIQUE (event_id, user_name)
);

-- ── Row Level Security ────────────────────────────────────────
-- The Supabase anon key is public-facing; RLS controls what it can do.
-- This app is intentionally open (no user auth), so we allow full
-- read/write for everyone via the anon role.

ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes  ENABLE ROW LEVEL SECURITY;

-- Events: public read & insert
CREATE POLICY "Public can read events"
  ON events FOR SELECT USING (true);

CREATE POLICY "Public can insert events"
  ON events FOR INSERT WITH CHECK (true);

-- Votes: public read, insert, and update
CREATE POLICY "Public can read votes"
  ON votes FOR SELECT USING (true);

CREATE POLICY "Public can insert votes"
  ON votes FOR INSERT WITH CHECK (true);

CREATE POLICY "Public can update votes"
  ON votes FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Public can delete votes"
  ON votes FOR DELETE USING (true);
