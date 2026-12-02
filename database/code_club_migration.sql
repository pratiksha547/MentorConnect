
-- MentorConnect: Events, Announcements and Club Lead Management
-- Safe to run on an existing MentorConnect database.

-- 1. Club leads: links existing registered users to clubs they manage.
CREATE TABLE IF NOT EXISTS club_leads (
    club_lead_id SERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(club_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    assigned_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (club_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_club_leads_user
ON club_leads(user_id);

CREATE INDEX IF NOT EXISTS idx_club_leads_club
ON club_leads(club_id);


-- 2. Club events
CREATE TABLE IF NOT EXISTS club_events (
    event_id SERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(club_id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    event_type VARCHAR(50) DEFAULT 'Other',
    description TEXT NOT NULL,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ,
    venue VARCHAR(250) DEFAULT '',
    registration_url TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published', 'cancelled')),
    created_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (end_at IS NULL OR end_at >= start_at)
);

CREATE INDEX IF NOT EXISTS idx_club_events_club
ON club_events(club_id);

CREATE INDEX IF NOT EXISTS idx_club_events_start
ON club_events(start_at);

CREATE INDEX IF NOT EXISTS idx_club_events_status
ON club_events(status);


-- 3. Club announcements
CREATE TABLE IF NOT EXISTS club_announcements (
    announcement_id SERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(club_id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published', 'archived')),
    created_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_club_announcements_club
ON club_announcements(club_id);

CREATE INDEX IF NOT EXISTS idx_club_announcements_status
ON club_announcements(status);

-- Migration complete.
