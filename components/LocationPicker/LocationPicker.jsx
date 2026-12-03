'use client';

import React, { useEffect, useState } from 'react';
import { Crosshair, ExternalLink } from 'lucide-react';
import { parseLatLng, mapsEmbedUrl } from '@/lib/geo';

/**
 * Pick an exact venue location without a Maps API key: paste a Google Maps
 * link / "lat, lng", use the browser's location, or open Maps to right-click
 * the spot and copy its link. The chosen pin is previewed in an embed.
 */
export default function LocationPicker({ value = null, onChange, label, hint = '', inputStyle, helper }) {
  const [input, setInput] = useState(value ? `${value.lat}, ${value.lng}` : '');
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const lat = value?.lat ?? null;
  const lng = value?.lng ?? null;

  useEffect(() => {
    setInput(lat == null || lng == null ? '' : `${lat}, ${lng}`);
  }, [lat, lng]);

  const change = (text) => {
    setInput(text);
    setError('');
    if (!text.trim()) { onChange(null); return; }
    const parsed = parseLatLng(text);
    if (!parsed) {
      onChange(null);
      setError('Paste a Google Maps link or "lat, lng" (e.g. 23.0225, 72.5714).');
      return;
    }
    onChange(parsed);
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Location is not available in this browser — paste a link instead.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChange({ lat, lng });
        setLocating(false);
      },
      () => {
        setError('Could not get your location — paste a Google Maps link instead.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const mapsQuery = hint || input || (value ? `${value.lat}, ${value.lng}` : '');
  const buttonStyle = {
    display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap',
    padding: '12px 16px', borderRadius: '10px', cursor: locating ? 'wait' : 'pointer',
    border: '1px dashed var(--glass-border)', background: 'var(--glass-bg)',
    color: 'var(--foreground)', fontFamily: 'inherit', fontSize: '13px', fontWeight: '600',
  };

  return (
    <div>
      {label && <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{label}</div>}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <input
          value={input}
          onChange={e => change(e.target.value)}
          placeholder='Paste a Google Maps link or "23.0225, 72.5714"'
          style={{ ...(inputStyle || {}), flex: '1 1 220px' }}
        />
        <button type="button" onClick={useMyLocation} disabled={locating} style={buttonStyle}>
          <Crosshair size={14} /> {locating ? 'Locating…' : 'Use my location'}
        </button>
        {mapsQuery && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
            target="_blank"
            rel="noreferrer"
            style={buttonStyle}
          >
            <ExternalLink size={14} /> Open in Maps
          </a>
        )}
      </div>
      {error && <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '6px' }}>{error}</div>}
      <p style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '6px' }}>
        {helper || 'In Google Maps, long-press (or right-click) the exact spot, then copy its link. Players get a precise pin + Directions.'}
      </p>
      {value && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ height: '180px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <iframe title="Venue location preview" width="100%" height="100%" style={{ border: 0 }} loading="lazy" src={mapsEmbedUrl(value.lat, value.lng, 16)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
            <span style={{ fontSize: '11px', color: 'var(--muted)' }}>{value.lat}, {value.lng}</span>
            <button type="button" onClick={() => { onChange(null); setInput(''); setError(''); }}
              style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '12px', fontWeight: '600', fontFamily: 'inherit' }}>
              Clear location
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
