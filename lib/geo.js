// Exact venue location helpers. Coordinates only — no external API key needed.

export function hasCoords(location) {
  const rawLat = location?.lat;
  const rawLng = location?.lng;
  if (rawLat == null || rawLng == null || rawLat === '' || rawLng === '') return false;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  return Number.isFinite(lat) && Number.isFinite(lng);
}

// Normalise a { lat, lng } pair from request input; invalid → both null.
export function normalizeCoords(lat, lng) {
  const la = lat === '' || lat == null ? null : Number(lat);
  const ln = lng === '' || lng == null ? null : Number(lng);
  if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
    return { lat: la, lng: ln };
  }
  return { lat: null, lng: null };
}

// Accepts a Google Maps link or a raw "lat, lng" string and returns { lat, lng }.
export function parseLatLng(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const patterns = [
    /^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/,           // "23.0225, 72.5714"
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,                       // .../place/...!3d23.02!4d72.57
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,                           // .../@23.02,72.57,15z
    /[?&](?:q|query|ll|center|destination|daddr)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i, // ?q=23.02,72.57
    /(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/,                     // any "lat,lng" pair
  ];

  for (const re of patterns) {
    const m = s.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }
  return null;
}

export function mapsEmbedUrl(lat, lng, zoom = 16) {
  return `https://maps.google.com/maps?hl=en&q=${lat},${lng}&z=${zoom}&output=embed`;
}

export function mapsDirectionsUrl(lat, lng, origin) {
  const from = hasCoords(origin) ? `&origin=${origin.lat},${origin.lng}` : '';
  return `https://www.google.com/maps/dir/?api=1${from}&destination=${lat},${lng}`;
}

// City centres used only when a venue has no pin. The "~" prefix marks these
// distances as approximate; an exact pin always wins.
const CITY_CENTERS = {
  ahmedabad: [23.0225, 72.5714],
  bengaluru: [12.9716, 77.5946],
  bhavnagar: [21.4974, 72.1399],
  chennai: [13.0827, 80.2707],
  delhi: [28.7041, 77.1025],
  hyderabad: [17.3850, 78.4867],
  indore: [22.7196, 75.8577],
  jaipur: [26.9124, 75.7873],
  jamnagar: [22.4707, 70.0577],
  kochi: [9.9312, 76.2673],
  kolkata: [22.5726, 88.3639],
  lucknow: [26.8467, 80.9462],
  mumbai: [19.0760, 72.8777],
  pune: [18.5204, 73.8567],
  rajkot: [22.3039, 70.8022],
  surat: [21.1702, 72.8311],
  vadodara: [22.3072, 73.1812],
};

export function venueDistanceCoords(venue) {
  if (hasCoords(venue?.location)) {
    return { coords: { lat: Number(venue.location.lat), lng: Number(venue.location.lng) }, approximate: false };
  }
  const center = CITY_CENTERS[String(venue?.city || '').trim().toLowerCase()];
  return center ? { coords: { lat: center[0], lng: center[1] }, approximate: true } : null;
}

export function haversineKm(from, to) {
  if (!from || !to || !Number.isFinite(from.lat) || !Number.isFinite(from.lng) || !Number.isFinite(to.lat) || !Number.isFinite(to.lng)) return null;
  const toRad = (deg) => deg * Math.PI / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(km, approximate = false) {
  if (km == null || !Number.isFinite(km)) return null;
  const prefix = approximate ? '~' : '';
  return km < 1
    ? `${prefix}${Math.max(1, Math.round(km * 1000))} m away`
    : `${prefix}${km.toFixed(1)} km away`;
}

export function distanceLabelFor(venue, userCoords) {
  const venuePoint = venueDistanceCoords(venue);
  if (!userCoords || !venuePoint) return null;
  return formatDistance(haversineKm(userCoords, venuePoint.coords), venuePoint.approximate);
}
