-- Run after setup.sql. Fares are in Ghana cedis and travel times are in minutes.
CREATE TABLE IF NOT EXISTS routes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    origin VARCHAR(120) NOT NULL CHECK (origin ~ '[^[:space:]]'),
    destination VARCHAR(120) NOT NULL CHECK (destination ~ '[^[:space:]]'),
    transit_mode TEXT NOT NULL CHECK (transit_mode IN ('Tro-tro', 'Shared Taxi', 'Bus')),
    -- Check scale before rounding so extra decimal places are rejected.
    typical_fare NUMERIC NOT NULL CHECK (
        typical_fare > 0 AND typical_fare < 100000000 AND scale(typical_fare) <= 2
    ),
    travel_time INTEGER NOT NULL CHECK (travel_time > 0),
    peak_hour_note VARCHAR(500) NOT NULL CHECK (peak_hour_note ~ '[^[:space:]]'),
    submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (lower(trim(regexp_replace(origin, '[[:space:]]+', ' ', 'g'))) <>
           lower(trim(regexp_replace(destination, '[[:space:]]+', ' ', 'g'))))
);

CREATE OR REPLACE FUNCTION routewise_set_route_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER routes_updated_at
BEFORE UPDATE ON routes
FOR EACH ROW EXECUTE FUNCTION routewise_set_route_updated_at();
