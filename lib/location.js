import { useEffect, useState } from 'react';

export const CITY_KEY = 'sportferry_city';

// Loose city match — tolerates casing and "Ahmedabad" vs "Ahmedabad City" style
// differences between the stored browsing city and a venue's city field.
export function cityMatches(venueCity, selected) {
  const a = (venueCity || '').toLowerCase().trim();
  const b = (selected || '').toLowerCase().trim();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

export function useSelectedCity() {
  const [city, setCity] = useState(null);
  useEffect(() => {
    const read = () => localStorage.getItem(CITY_KEY);
    setCity(read());
    const onSet = (event) => setCity(event.detail?.city || read());
    const onReset = () => setCity(read());
    window.addEventListener('sportferry:citySet', onSet);
    window.addEventListener('sportferry:resetLocation', onReset);
    return () => {
      window.removeEventListener('sportferry:citySet', onSet);
      window.removeEventListener('sportferry:resetLocation', onReset);
    };
  }, []);
  return city;
}

export const USER_COORDS_KEY = 'sportferry_user_coords';

function validCoords(coords) {
  const lat = Number(coords?.lat);
  const lng = Number(coords?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

export function readUserCoords() {
  try {
    const raw = localStorage.getItem(USER_COORDS_KEY);
    return raw ? validCoords(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveUserCoords(coords) {
  const valid = validCoords(coords);
  if (!valid) return null;
  try { localStorage.setItem(USER_COORDS_KEY, JSON.stringify(valid)); } catch { /* storage blocked — ignore */ }
  window.dispatchEvent(new CustomEvent('sportferry:userCoords', { detail: valid }));
  return valid;
}

// Silently reuse a previously detected pin; only ask the browser when there
// isn't one. Denial is a normal state, so it must never surface as an error.
export function useUserCoords() {
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    const onSet = (event) => setCoords(validCoords(event.detail) || readUserCoords());
    setCoords(readUserCoords());
    const onStorage = (event) => { if (event.key === USER_COORDS_KEY) setCoords(readUserCoords()); };
    window.addEventListener('sportferry:userCoords', onSet);
    window.addEventListener('storage', onStorage);

    if (!readUserCoords() && navigator?.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => saveUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { timeout: 8000, maximumAge: 30 * 60 * 1000 }
      );
    }

    return () => {
      window.removeEventListener('sportferry:userCoords', onSet);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return coords;
}
