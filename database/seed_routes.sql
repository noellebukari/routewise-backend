-- Development only. All fares, travel times and traffic notes are fictional examples.
BEGIN;
LOCK TABLE routes IN SHARE ROW EXCLUSIVE MODE;

-- This dedicated contributor has no usable bcrypt password.
INSERT INTO users (full_name, email, password_hash)
VALUES ('RouteWise Demo', 'routes-demo@routewise.invalid', '!disabled-demo!')
ON CONFLICT (email) DO NOTHING;

DO $$
DECLARE
    contributor INTEGER;
BEGIN
    SELECT id INTO contributor FROM users
    WHERE email = 'routes-demo@routewise.invalid' AND password_hash = '!disabled-demo!';
    IF contributor IS NULL THEN
        RAISE EXCEPTION 'Demo email already belongs to another account. Seed cancelled.';
    END IF;

    INSERT INTO routes (origin, destination, transit_mode, typical_fare, travel_time,
                        peak_hour_note, submitted_by, status)
    SELECT d.origin, d.destination, d.mode, d.fare, d.minutes,
           '[DEMO - illustrative fare only] ' || d.note, contributor, 'approved'
    FROM (VALUES
        ('Circle', 'Legon', 'Tro-tro', 8.50, 45, 'Morning queues near 37 may add time.'),
        ('Madina', 'Accra Central', 'Bus', 10.00, 65, 'Allow for delays near the city centre.'),
        ('Kaneshie', 'Osu', 'Shared Taxi', 16.50, 40, 'Evening traffic builds near Osu.'),
        ('Adenta', 'Circle', 'Tro-tro', 9.00, 60, 'Expect morning delays at Madina.'),
        ('Tema', 'Accra Central', 'Bus', 18.00, 85, 'Motorway queues can slow the morning trip.'),
        ('Lapaz', 'Madina', 'Tro-tro', 8.00, 50, 'Allow extra time around Tetteh Quarshie.'),
        ('East Legon', 'Airport', 'Shared Taxi', 14.00, 25, 'The airport approach is busiest after work.'),
        ('Dansoman', 'Circle', 'Bus', 7.50, 55, 'School traffic may slow the early departure.'),
        ('Osu', 'Labadi', 'Shared Taxi', 11.00, 20, 'Evening queues may form along the coast.'),
        ('Achimota', 'Kaneshie', 'Tro-tro', 6.50, 35, 'Market traffic can slow the final stretch.')
    ) AS d(origin, destination, mode, fare, minutes, note)
    WHERE NOT EXISTS (
        SELECT 1 FROM routes r WHERE r.submitted_by = contributor
          AND r.origin = d.origin AND r.destination = d.destination AND r.transit_mode = d.mode
    );
END;
$$;
COMMIT;
