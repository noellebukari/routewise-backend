-- Run after setup.sql and routes.sql.
CREATE TABLE IF NOT EXISTS saved_routes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, route_id)
);

CREATE INDEX IF NOT EXISTS saved_routes_route_idx ON saved_routes (route_id);
