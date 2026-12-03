'use client';

import React, { useEffect, useState } from 'react';
import ModalShell from '@/components/ui/ModalShell';
import Field from '@/components/ui/Field';
import PhoneInput from '@/components/ui/PhoneInput';
import { isValidRequiredPhone } from '@/lib/validation';

const FORM_ID = 'google-phone-form';

export default function GooglePhonePrompt({ open, initialPhone = '', onConfirm, onClose, loading = false }) {
  const [phone, setPhone] = useState(initialPhone);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(initialPhone);
      setTouched(false);
    }
  }, [open, initialPhone]);

  if (!open) return null;

  const invalid = !isValidRequiredPhone(phone);
  const showError = touched && invalid;

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (invalid || loading) return;
    onConfirm(phone.trim());
  };

  return (
    <ModalShell
      title="Mobile number"
      onClose={loading ? () => {} : onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Cancel
          </button>
          <button type="submit" form={FORM_ID} className="btn-primary" disabled={loading}>
            {loading ? 'Redirecting…' : 'Confirm & continue'}
          </button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5, marginBottom: '16px' }}>
          Add a mobile number with its country code to finish creating your Google account.
        </p>
        <Field
          label="Mobile number"
          error={showError ? <span id="google-phone-error">Enter a valid mobile number for the selected country.</span> : null}
        >
          <PhoneInput
            value={phone}
            onChange={setPhone}
            onBlur={() => setTouched(true)}
            selectStyle={{ width: 118 }}
            ariaInvalid={showError ? 'true' : undefined}
            describedBy={showError ? 'google-phone-error' : undefined}
            disabled={loading}
            required
          />
        </Field>
      </form>
    </ModalShell>
  );
}
