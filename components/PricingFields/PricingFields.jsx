'use client';

import React from 'react';
import { PRICE_BANDS } from '@/lib/constants';

const GROUPS = [
  { key: 'weekday', title: 'Weekday (Monday - Friday)' },
  { key: 'weekend', title: 'Weekend (Saturday, Sunday)' },
];

const BASE_BAND_ID = PRICE_BANDS[0].id;

export default function PricingFields({ value, onChange, fieldStyle, labelStyle, required }) {
  const setBand = (groupKey, bandId, text) => {
    const field = `${groupKey}Bands`;
    const bands = { ...value?.[field], [bandId]: text };
    if (bandId === BASE_BAND_ID) PRICE_BANDS.forEach(b => { bands[b.id] = text; });
    onChange({ ...value, [field]: bands });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
      {GROUPS.map(group => (
        <div key={group.key} style={{ padding: '14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
          <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '10px' }}>
            {group.title}{required ? ' *' : ''}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px', fontWeight: 600 }}>
            Rates (₹ per hour)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {PRICE_BANDS.map(band => (
              <div key={band.id}>
                <label style={labelStyle}>{band.label}</label>
                <input
                  style={fieldStyle}
                  inputMode="numeric"
                  value={value?.[`${group.key}Bands`]?.[band.id] ?? ''}
                  onChange={e => setBand(group.key, band.id, e.target.value)}
                  placeholder={band.id === BASE_BAND_ID ? '1500' : 'auto'}
                />
              </div>
            ))}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '10px', lineHeight: 1.5 }}>
            Changing 06 AM - 10 AM fills the other bands; edit any band to override. One rate covers every 1-hour slot starting in it. Bookable starts are currently 6 AM–11 PM; the 02 AM - 06 AM rate is stored for later.
          </div>
        </div>
      ))}
    </div>
  );
}
