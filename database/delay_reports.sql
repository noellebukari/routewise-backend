-- Run after setup.sql and routes.sql.
CREATE TABLE IF NOT EXISTS delay_reports (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_type TEXT NOT NULL CHECK (report_type IN ('Traffic', 'Queue', 'Delay')),
    estimated_delay INTEGER CHECK (estimated_delay > 0),
    description VARCHAR(500) NOT NULL CHECK (description ~ '[^[:space:]]'),
    is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS delay_reports_route_time_idx ON delay_reports (route_id, created_at DESC);
CREATE INDEX IF NOT EXISTS delay_reports_recent_idx ON delay_reports (created_at DESC, id DESC) WHERE NOT is_flagged;
CREATE INDEX IF NOT EXISTS delay_reports_user_idx ON delay_reports (user_id);
