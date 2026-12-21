const fields = ['origin', 'destination', 'transit_mode', 'typical_fare', 'travel_time', 'peak_hour_note'];
const modes = ['Tro-tro', 'Shared Taxi', 'Bus'];

function validateRoute(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Send a JSON object.';
  if (Object.keys(body).some(key => !fields.includes(key))) {
    return 'Unexpected field. The server assigns the contributor and status.';
  }
  for (const field of fields) {
    if (!Object.hasOwn(body, field)) return `${field} is required.`;
  }
  for (const field of ['origin', 'destination', 'transit_mode', 'peak_hour_note']) {
    const text = body[field];
    const limit = field === 'peak_hour_note' ? 500 : 120;
    if (typeof text !== 'string' || !text.trim() || text.trim().length > limit || text.includes('\0')) {
      return `${field} must contain 1 to ${limit} characters.`;
    }
  }
  const place = text => text.trim().replace(/\s+/g, ' ').toLowerCase();
  if (place(body.origin) === place(body.destination)) return 'Origin and destination must differ.';
  if (!modes.includes(body.transit_mode.trim())) return 'Choose Tro-tro, Shared Taxi or Bus.';

  const fare = body.typical_fare;
  if (!['number', 'string'].includes(typeof fare) ||
      !/^\d{1,8}(\.\d{1,2})?$/.test(String(fare).trim()) || Number(fare) <= 0) {
    return 'Enter a fare from 0.01 to 99999999.99 GHS with at most two decimal places.';
  }
  const minutes = body.travel_time;
  if (!['number', 'string'].includes(typeof minutes) || !/^\d+$/.test(String(minutes).trim()) ||
      Number(minutes) < 1 || Number(minutes) > 2147483647) {
    return 'Travel time must be a positive whole number of minutes within the integer range.';
  }
}

module.exports = { fields, modes, validateRoute };
