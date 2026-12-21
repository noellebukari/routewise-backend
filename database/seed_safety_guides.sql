-- Preserve existing tips when this file is run again.
INSERT INTO safety_guides (category, title, content) VALUES
('Boarding Safety', 'Wait for a full stop',
 'Let the tro-tro or bus stop completely before stepping on or off. If it starts moving, wait for the next one.'),
('Boarding Safety', 'Wait away from moving traffic',
 'At a busy junction, use the designated stop or station. Stay off the road while checking which vehicle is yours.'),
('Boarding Safety', 'Check the road before crossing',
 'After getting off, let the bus move away so you can see both directions. Use a pedestrian crossing where available.'),

('Personal Belongings', 'Keep your bag in sight',
 'In a crowded station queue, zip up your bag and hold it in front of you. Keep your phone out of open back pockets.'),
('Personal Belongings', 'Separate your fare money',
 'Put the cedis you need for the trip in a separate pocket so you can pay without opening your wallet in a crowd.'),
('Personal Belongings', 'Check your seat before leaving',
 'As you approach your stop, gather your phone, keys and parcels. Check under the seat for any shopping bags.'),

('Fares and Change', 'Confirm the fare per passenger',
 'Before entering a shared taxi, name your stop and ask the driver for the fare for one seat. Confirm that the ride is shared.'),
('Fares and Change', 'Carry smaller cedi notes',
 'Keep small notes and coins handy. If you only have a large note, ask the tro-tro mate about change before boarding.'),
('Fares and Change', 'Keep track of change owed',
 'If the mate needs time to find change, remember the amount you paid and ask for the balance before reaching your stop.'),

('First-Time Riders', 'Ask for the right station queue',
 'At a busy station like Circle, tell the dispatcher your destination and ask which queue serves it. Confirm with the mate before boarding.'),
('First-Time Riders', 'Name a landmark near your stop',
 'If you are heading to Legon, for example, ask whether the vehicle passes your campus entrance. Ask the mate to alert you as you approach.'),
('First-Time Riders', 'Plan your connection',
 'If you need to change vehicles, ask where to get off and where the next tro-tro loads. Set aside enough cash for both legs.'),

('Commuter Etiquette', 'Let passengers get off first',
 'Stand to one side of the door while passengers leave. Join the queue and wait your turn to board.'),
('Commuter Etiquette', 'Make space for others',
 'Keep bags off spare seats and out of the aisle. Offer your seat to someone who needs it if you can do so safely.'),
('Commuter Etiquette', 'Keep calls and music quiet',
 'Use earphones for audio and keep calls brief. Leave the volume low enough to hear stop announcements.')
ON CONFLICT (category, title) DO NOTHING;
