-- Development only. These journeys, fares, times and notes are illustrative.
BEGIN;
LOCK TABLE routes IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO users (full_name, email, password_hash)
VALUES ('RouteWise Demo', 'routes-demo@routewise.invalid', '!disabled-demo!')
ON CONFLICT (email) DO NOTHING;

DO $$
DECLARE
    contributor INTEGER;
BEGIN
    SELECT id INTO STRICT contributor FROM users
    WHERE email = 'routes-demo@routewise.invalid' AND password_hash = '!disabled-demo!';

    INSERT INTO routes (origin, destination, transit_mode, typical_fare, travel_time,
                        peak_hour_note, submitted_by, status)
    SELECT d.origin, d.destination, d.mode, d.fare, d.minutes,
           '[DEMO - illustrative fare and time] ' || d.note, contributor, 'approved'
    FROM (VALUES
        ('Airport', 'East Legon', 'Tro-tro', 8.00, 30, 'Evening queues build at the airport exit.'),
        ('East Legon', 'Airport', 'Tro-tro', 8.00, 32, 'Morning merging traffic slows the airport approach.'),
        ('Airport', 'East Legon', 'Shared Taxi', 14.00, 23, 'After-work pickups slow the turn towards East Legon.'),
        ('Circle', 'Legon', 'Bus', 10.00, 42, 'Morning buses may queue near 37.'),
        ('Legon', 'Circle', 'Bus', 10.00, 44, 'Evening traffic backs up on the Circle approach.'),
        ('Madina', 'Accra Central', 'Tro-tro', 11.00, 70, 'Market pickups stretch the morning departure.'),
        ('Accra Central', 'Madina', 'Tro-tro', 11.00, 72, 'Outbound traffic thickens near the centre after work.'),
        ('Airport', '37', 'Shared Taxi', 9.00, 16, 'Office traffic slows the junction at 37.'),
        ('37', 'Airport', 'Shared Taxi', 9.00, 18, 'Evening airport pickups can block the turning lane.'),
        ('Airport', 'Accra Mall', 'Tro-tro', 6.00, 18, 'Friday shoppers slow the mall approach.'),
        ('Accra Mall', 'Airport', 'Tro-tro', 6.00, 20, 'Morning traffic funnels into the airport junction.'),
        ('Airport', 'Cantonments', 'Shared Taxi', 13.00, 24, 'School drop-offs slow local turns in Cantonments.'),
        ('Cantonments', 'Airport', 'Shared Taxi', 13.00, 26, 'Allow time for the morning merge onto Airport Road.'),
        ('East Airport', 'Spintex', 'Shared Taxi', 10.00, 22, 'Evening queues form outside the retail entrances.'),
        ('Spintex', 'East Airport', 'Shared Taxi', 10.00, 24, 'Morning side-road traffic can delay the exit from Spintex.'),
        ('East Airport', 'Accra Mall', 'Tro-tro', 6.50, 25, 'The mall roundabout gets busy at closing time.'),
        ('Accra Mall', 'East Airport', 'Tro-tro', 6.50, 27, 'Spintex-bound traffic backs up after work.'),
        ('East Legon', 'Shiashie', 'Shared Taxi', 8.00, 16, 'School traffic slows the morning exit.'),
        ('Shiashie', 'East Legon', 'Shared Taxi', 8.00, 18, 'The East Legon turn is busy at evening rush hour.'),
        ('East Legon', 'Ashaley Botwe', 'Tro-tro', 8.00, 34, 'Evening traffic builds around the Botwe junction.'),
        ('Ashaley Botwe', 'East Legon', 'Tro-tro', 8.00, 36, 'Morning school runs slow the approach to East Legon.'),
        ('East Legon', 'Legon', 'Shared Taxi', 10.00, 22, 'Campus entrances back up before morning lectures.'),
        ('Legon', 'East Legon', 'Shared Taxi', 10.00, 24, 'Afternoon lecture changes can delay campus departures.'),
        ('Legon', 'Madina', 'Tro-tro', 4.50, 15, 'Trading activity slows the market approach at dusk.'),
        ('Madina', 'Legon', 'Tro-tro', 4.50, 17, 'Morning queues form near the university gate.'),
        ('Legon', 'Madina', 'Shared Taxi', 8.00, 12, 'Late shoppers slow the final turn into Madina.'),
        ('Madina', 'Legon', 'Shared Taxi', 8.00, 14, 'Class start times bring more traffic to the main gate.'),
        ('Legon', '37', 'Bus', 7.00, 29, 'Southbound traffic slows near the mall before work.'),
        ('37', 'Legon', 'Bus', 7.00, 31, 'Evening traffic bunches near Shiashie.'),
        ('Legon', 'Haatso', 'Tro-tro', 5.00, 21, 'Campus departures meet evening traffic at Haatso.'),
        ('Haatso', 'Legon', 'Tro-tro', 5.00, 23, 'School buses can slow the morning approach to campus.'),
        ('North Legon', 'Atomic Junction', 'Shared Taxi', 7.00, 14, 'The morning junction queue can extend into local streets.'),
        ('Atomic Junction', 'North Legon', 'Shared Taxi', 7.00, 16, 'Evening turns towards North Legon take longer during school terms.'),
        ('North Legon', 'Madina', 'Tro-tro', 5.00, 23, 'Rush-hour stops near the market add boarding time.'),
        ('Madina', 'North Legon', 'Tro-tro', 5.00, 25, 'Market departures can be slow just before sunset.'),
        ('Madina', 'Adenta', 'Tro-tro', 5.00, 22, 'Outbound minibuses queue after the evening rush starts.'),
        ('Adenta', 'Madina', 'Tro-tro', 5.00, 24, 'Inbound traffic narrows near the market in the morning.'),
        ('Madina', 'Adenta', 'Bus', 6.00, 19, 'Evening boarding queues grow at Madina station.'),
        ('Adenta', 'Madina', 'Bus', 6.00, 21, 'Early commuters fill buses quickly on school days.'),
        ('Adenta', 'Oyarifa', 'Tro-tro', 6.00, 26, 'Uphill evening traffic builds beyond the barrier.'),
        ('Oyarifa', 'Adenta', 'Tro-tro', 6.00, 28, 'Morning queues stretch towards Adenta before work.'),
        ('Adenta', 'Ashaley Botwe', 'Shared Taxi', 10.00, 24, 'School pickup traffic blocks some afternoon turns.'),
        ('Ashaley Botwe', 'Adenta', 'Shared Taxi', 10.00, 26, 'Joining the main road takes longer in the morning.'),
        ('Oyarifa', 'Madina', 'Bus', 9.00, 44, 'Traffic through Adenta peaks before office hours.'),
        ('Madina', 'Oyarifa', 'Bus', 9.00, 46, 'Allow for the evening climb beyond Adenta.'),
        ('Madina', 'Atomic Junction', 'Tro-tro', 4.00, 14, 'The junction exit slows during the morning commute.'),
        ('Atomic Junction', 'Madina', 'Tro-tro', 4.00, 16, 'Evening market stops can add several minutes.'),
        ('Atomic Junction', 'Kwabenya', 'Tro-tro', 6.00, 27, 'Evening traffic builds on the road to Kwabenya.'),
        ('Kwabenya', 'Atomic Junction', 'Tro-tro', 6.00, 29, 'Morning vehicles queue to join the junction.'),
        ('Kwabenya', 'Ashongman', 'Shared Taxi', 9.00, 20, 'Estate turns get busy around school pickup.'),
        ('Ashongman', 'Kwabenya', 'Shared Taxi', 9.00, 22, 'Early school traffic slows the Kwabenya approach.'),
        ('Ashongman', 'Haatso', 'Tro-tro', 7.00, 32, 'Haatso junction can back up before nine.'),
        ('Haatso', 'Ashongman', 'Tro-tro', 7.00, 34, 'Estate-bound traffic is heavier after office hours.'),
        ('Haatso', 'Dome', 'Shared Taxi', 8.00, 19, 'Dome market loading slows afternoon arrivals.'),
        ('Dome', 'Haatso', 'Shared Taxi', 8.00, 21, 'School traffic can delay the morning exit from Dome.'),
        ('Dome', 'Achimota', 'Tro-tro', 5.00, 24, 'Morning traffic funnels towards the interchange.'),
        ('Achimota', 'Dome', 'Tro-tro', 5.00, 26, 'Evening roadside stops slow the stretch into Dome.'),
        ('Taifa', 'Achimota', 'Tro-tro', 6.00, 27, 'Commuter queues build on the morning highway approach.'),
        ('Achimota', 'Taifa', 'Tro-tro', 6.00, 29, 'Evening traffic gathers at the Taifa turnoff.'),
        ('Amasaman', 'Achimota', 'Bus', 10.00, 50, 'Morning queues can stretch through Pokuase.'),
        ('Achimota', 'Amasaman', 'Bus', 10.00, 52, 'Outbound traffic slows near Ofankor at dusk.'),
        ('Amasaman', 'Circle', 'Tro-tro', 13.00, 72, 'Leave time for morning congestion around Achimota.'),
        ('Circle', 'Amasaman', 'Tro-tro', 13.00, 74, 'The evening highway queue builds north of Tesano.'),
        ('Achimota', 'Tesano', 'Shared Taxi', 8.00, 17, 'School drop-offs slow the Tesano stretch.'),
        ('Tesano', 'Achimota', 'Shared Taxi', 8.00, 19, 'After work the interchange approach can crawl.'),
        ('Tesano', 'Circle', 'Tro-tro', 5.00, 22, 'Station traffic near Circle peaks before work.'),
        ('Circle', 'Tesano', 'Tro-tro', 5.00, 24, 'Northbound queues build near the industrial area at closing time.'),
        ('Abeka', 'Lapaz', 'Shared Taxi', 7.00, 15, 'Late afternoon trading slows the final junction.'),
        ('Lapaz', 'Abeka', 'Shared Taxi', 7.00, 17, 'Morning minibuses compete for space at the exit.'),
        ('Abeka', 'Kaneshie', 'Tro-tro', 6.00, 28, 'Market deliveries crowd the morning approach.'),
        ('Kaneshie', 'Abeka', 'Tro-tro', 6.00, 30, 'Afternoon loading at Kaneshie slows departures.'),
        ('Lapaz', 'Circle', 'Bus', 7.00, 35, 'Peak traffic builds along the approach to Circle station.'),
        ('Circle', 'Lapaz', 'Bus', 7.00, 37, 'Evening queues form at the Lapaz lights.'),
        ('Lapaz', 'Accra Mall', 'Tro-tro', 8.00, 42, 'Eastbound queues build near Dzorwulu in the morning.'),
        ('Accra Mall', 'Lapaz', 'Tro-tro', 8.00, 44, 'After work the highway slows near Achimota.'),
        ('Dzorwulu', 'Accra Mall', 'Shared Taxi', 10.00, 21, 'Evening commuters share the mall exit with shoppers.'),
        ('Accra Mall', 'Dzorwulu', 'Shared Taxi', 10.00, 23, 'Morning weaving near Tetteh Quarshie slows the merge.'),
        ('Dzorwulu', 'Airport', 'Shared Taxi', 12.00, 24, 'Office arrivals slow the airport area before nine.'),
        ('Airport', 'Dzorwulu', 'Shared Taxi', 12.00, 26, 'After-work traffic queues on the Dzorwulu turn.'),
        ('Shiashie', 'Accra Mall', 'Tro-tro', 4.00, 13, 'Closing-time pickups slow the mall entrance.'),
        ('Accra Mall', 'Shiashie', 'Tro-tro', 4.00, 15, 'Northbound vehicles queue near the interchange at dusk.'),
        ('Spintex', 'Accra Mall', 'Bus', 8.00, 38, 'Retail entrances slow the morning run towards the mall.'),
        ('Accra Mall', 'Spintex', 'Bus', 8.00, 40, 'Evening queues build on the first stretch of Spintex Road.'),
        ('Spintex', 'Tema', 'Tro-tro', 10.00, 48, 'Factory shift changes can slow the Tema approach.'),
        ('Tema', 'Spintex', 'Tro-tro', 10.00, 50, 'City-bound traffic queues early near the Spintex turn.'),
        ('Tema', 'Nungua', 'Bus', 9.00, 42, 'Morning coastal traffic thickens near Sakumono.'),
        ('Nungua', 'Tema', 'Bus', 9.00, 44, 'Evening vehicles queue on the approach to Tema.'),
        ('Nungua', 'Teshie', 'Tro-tro', 5.00, 24, 'Market crossings slow the morning journey west.'),
        ('Teshie', 'Nungua', 'Tro-tro', 5.00, 26, 'Eastbound queues build near Nungua after work.'),
        ('Teshie', 'Osu', 'Tro-tro', 8.00, 43, 'Labadi traffic slows the coastal approach before work.'),
        ('Osu', 'Teshie', 'Tro-tro', 8.00, 45, 'Evening beach traffic can extend the trip east.'),
        ('Teshie', 'Accra Central', 'Bus', 10.00, 56, 'The morning rush builds along the coast near Osu.'),
        ('Accra Central', 'Teshie', 'Bus', 10.00, 58, 'Allow time to clear central bus stops after work.'),
        ('Osu', 'Labone', 'Shared Taxi', 8.00, 15, 'Oxford Street pickups slow evening departures.'),
        ('Labone', 'Osu', 'Shared Taxi', 8.00, 17, 'School runs delay morning turns into Osu.'),
        ('Labone', 'Cantonments', 'Shared Taxi', 7.00, 14, 'School gates draw extra morning traffic.'),
        ('Cantonments', 'Labone', 'Shared Taxi', 7.00, 16, 'Afternoon pickup queues narrow the road into Labone.'),
        ('Osu', 'Ridge', 'Tro-tro', 5.00, 20, 'Office arrivals slow the Ridge junctions.'),
        ('Ridge', 'Osu', 'Tro-tro', 5.00, 22, 'After-work traffic gathers near the Osu lights.'),
        ('Ridge', 'Accra Central', 'Shared Taxi', 9.00, 21, 'Morning delivery vehicles slow central streets.'),
        ('Accra Central', 'Ridge', 'Shared Taxi', 9.00, 23, 'Office closing times bring queues back towards Ridge.'),
        ('37', 'Circle', 'Tro-tro', 6.00, 29, 'Morning arrivals crowd the Circle interchange.'),
        ('Circle', '37', 'Tro-tro', 6.00, 31, 'Eastbound traffic builds near 37 at shift change.'),
        ('37', 'Accra Central', 'Bus', 7.00, 34, 'Morning office traffic builds around Ridge.'),
        ('Accra Central', '37', 'Bus', 7.00, 36, 'Evening buses can queue leaving the central terminal.'),
        ('Kaneshie', 'Accra Central', 'Tro-tro', 5.00, 29, 'Market loading slows the morning station exit.'),
        ('Accra Central', 'Kaneshie', 'Tro-tro', 5.00, 31, 'Evening vehicles queue approaching Kaneshie market.'),
        ('Dansoman', 'Kaneshie', 'Tro-tro', 6.00, 31, 'Morning commuters queue near First Light.'),
        ('Kaneshie', 'Dansoman', 'Tro-tro', 6.00, 33, 'School pickup traffic slows the afternoon run into Dansoman.'),
        ('Dansoman', 'Mallam', 'Shared Taxi', 10.00, 26, 'Evening turns near Mallam take longer at rush hour.'),
        ('Mallam', 'Dansoman', 'Shared Taxi', 10.00, 28, 'Morning school traffic slows residential junctions.'),
        ('Mallam', 'Weija', 'Tro-tro', 6.00, 27, 'Westbound evening traffic builds near the shopping centre.'),
        ('Weija', 'Mallam', 'Tro-tro', 6.00, 29, 'Morning vehicles queue before Mallam interchange.'),
        ('Weija', 'Kasoa', 'Bus', 9.00, 41, 'Evening traffic backs up near the tollbooth area.'),
        ('Kasoa', 'Weija', 'Bus', 9.00, 43, 'Inbound queues build before West Hills in the morning.'),
        ('Kasoa', 'Kaneshie', 'Tro-tro', 14.00, 77, 'The morning run often slows at both Weija and Mallam.'),
        ('Kaneshie', 'Kasoa', 'Tro-tro', 14.00, 79, 'Evening traffic can stretch west from the interchange.'),
        ('Kasoa', 'Accra Central', 'Bus', 17.00, 88, 'Morning delays near Kaneshie can extend the final leg.'),
        ('Accra Central', 'Kasoa', 'Bus', 17.00, 90, 'Friday departures face heavy traffic towards Weija.')
    ) AS d(origin, destination, mode, fare, minutes, note)
    WHERE NOT EXISTS (
        SELECT 1 FROM routes r
        WHERE lower(trim(r.origin)) = lower(d.origin)
          AND lower(trim(r.destination)) = lower(d.destination)
          AND r.transit_mode = d.mode
    );
END;
$$;
COMMIT;
