import { parseLatLng, normalizeCoords, hasCoords, mapsEmbedUrl, mapsDirectionsUrl, distanceLabelFor, formatDistance, haversineKm, venueDistanceCoords } from './geo';

describe('parseLatLng', () => {
  test('plain "lat, lng"', () => {
    expect(parseLatLng('23.0225, 72.5714')).toEqual({ lat: 23.0225, lng: 72.5714 });
  });
  test('google maps /@lat,lng,zoom link', () => {
    expect(parseLatLng('https://www.google.com/maps/@23.0225,72.5714,15z')).toEqual({ lat: 23.0225, lng: 72.5714 });
  });
  test('google maps place link with !3d!4d', () => {
    expect(parseLatLng('https://www.google.com/maps/place/Foo/data=!4m2!3m1!1s0x0:0x0!8m2!3d23.0225!4d72.5714')).toEqual({ lat: 23.0225, lng: 72.5714 });
  });
  test('?q= link', () => {
    expect(parseLatLng('https://maps.google.com/?q=23.0225,72.5714')).toEqual({ lat: 23.0225, lng: 72.5714 });
  });
  test('rejects junk, blanks and out-of-range', () => {
    expect(parseLatLng('Ahmedabad')).toBeNull();
    expect(parseLatLng('')).toBeNull();
    expect(parseLatLng(null)).toBeNull();
    expect(parseLatLng('99.0123, 72.5123')).toBeNull();
  });
});

describe('normalizeCoords', () => {
  test('keeps valid numbers', () => {
    expect(normalizeCoords('23.02', '72.57')).toEqual({ lat: 23.02, lng: 72.57 });
  });
  test('nulls missing/invalid/out-of-range', () => {
    expect(normalizeCoords('', '')).toEqual({ lat: null, lng: null });
    expect(normalizeCoords('x', 'y')).toEqual({ lat: null, lng: null });
    expect(normalizeCoords(91, 20)).toEqual({ lat: null, lng: null });
  });
});

describe('hasCoords + map urls', () => {
  test('hasCoords', () => {
    expect(hasCoords({ lat: 1, lng: 2 })).toBe(true);
    expect(hasCoords({})).toBe(false);
    expect(hasCoords({ lat: null, lng: null })).toBe(false);
    expect(hasCoords(null)).toBe(false);
  });
  test('embed + directions urls carry the coords', () => {
    expect(mapsEmbedUrl(23.02, 72.57)).toContain('q=23.02,72.57');
    expect(mapsDirectionsUrl(23.02, 72.57)).toContain('destination=23.02,72.57');
    expect(mapsDirectionsUrl(23.02, 72.57, { lat: 21.5, lng: 72.14 }))
      .toContain('origin=21.5,72.14&destination=23.02,72.57');
    expect(mapsDirectionsUrl(23.02, 72.57, { lat: null, lng: null })).not.toContain('origin=');
  });
});

describe('distance helpers', () => {
  test('haversine measures great-circle distance in km', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111.19, 1);
    expect(haversineKm({ lat: 21.4974, lng: 72.1399 }, { lat: 21.4974, lng: 72.1399 })).toBe(0);
    expect(haversineKm(null, { lat: 0, lng: 0 })).toBeNull();
  });

  test('a venue pin wins over the city-centre fallback', () => {
    expect(venueDistanceCoords({ city: 'Bhavnagar', location: { lat: 21.77, lng: 72.14 } })).toEqual({
      coords: { lat: 21.77, lng: 72.14 },
      approximate: false,
    });
  });

  test('venues without a pin use a marked approximate city centre', () => {
    expect(venueDistanceCoords({ city: 'Bhavnagar', location: { lat: null, lng: null } })).toEqual({
      coords: { lat: 21.4974, lng: 72.1399 },
      approximate: true,
    });
    expect(venueDistanceCoords({ city: 'Nowhere' })).toBeNull();
  });

  test('formats km, metres and approximate distances', () => {
    expect(formatDistance(4.25)).toBe('4.3 km away');
    expect(formatDistance(0.42)).toBe('420 m away');
    expect(formatDistance(4.25, true)).toBe('~4.3 km away');
    expect(formatDistance(null)).toBeNull();
  });

  test('distanceLabelFor combines the pin/fallback with the user position', () => {
    const user = { lat: 21.5, lng: 72.14 };
    expect(distanceLabelFor({ city: 'Bhavnagar', location: { lat: null, lng: null } }, user)).toMatch(/^~\d+ m away$/);
    expect(distanceLabelFor({ city: 'Bhavnagar', location: { lat: 21.6, lng: 72.14 } }, user)).toMatch(/^\d+\.\d km away$/);
    expect(distanceLabelFor({ city: 'Bhavnagar' }, null)).toBeNull();
  });
});
