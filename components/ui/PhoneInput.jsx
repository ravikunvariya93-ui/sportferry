'use client';

import React from 'react';
import {
  COUNTRY_CODES, DEFAULT_COUNTRY_CODE, countryForCode, parsePhone,
} from '@/lib/phone';
import styles from './ui.module.css';

export default function PhoneInput({
  id,
  value = '',
  onChange,
  onBlur,
  disabled = false,
  required = false,
  ariaInvalid,
  describedBy,
  inputClassName = styles.field,
  inputStyle,
  selectClassName = styles.field,
  selectStyle,
}) {
  const parsed = parsePhone(value);
  const country = countryForCode(parsed.code) || countryForCode(DEFAULT_COUNTRY_CODE);
  const national = country.code === parsed.code ? parsed.national : '';

  const changeCountry = (e) => {
    const nextCode = e.target.value;
    onChange(`${nextCode}${national}`);
  };

  const changeNational = (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    onChange(digits ? `${country.code}${digits}` : '');
  };

  return (
    <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
      <select
        aria-label="Country code"
        value={country.code}
        onChange={changeCountry}
        disabled={disabled}
        className={selectClassName}
        style={{ width: 'auto', flexShrink: 0, ...selectStyle }}
      >
        {COUNTRY_CODES.map(c => (
          <option key={c.code} value={c.code}>{c.label}</option>
        ))}
      </select>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        value={national}
        onChange={changeNational}
        onBlur={onBlur}
        placeholder={country.placeholder}
        disabled={disabled}
        required={required}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
        className={inputClassName}
        style={{ minWidth: 0, flex: 1, ...inputStyle }}
      />
    </div>
  );
}
