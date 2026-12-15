import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OnboardingWizard from './OnboardingWizard';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

jest.mock('@/lib/clientApi', () => ({
  apiFetch: jest.fn(async () => ({ ok: true, json: async () => ({}) })),
  apiErrorMessage: () => 'Upload failed.',
}));

jest.mock('@/components/LocationPicker/LocationPicker', () => () => null);

const initial = {
  venueId: 'v1',
  venue: {
    name: 'QA Turf', city: 'Ahmedabad', area: 'Bopal', address: 'Bopal, Ahmedabad',
    sportTypes: ['Box Cricket'], amenities: [], images: [], location: null,
    discountPercent: 0,
    pricing: { weekdayBands: { '06-10': 1000 }, weekendBands: {} },
    documents: {},
  },
  turfs: [{
    name: 'Turf 1', sport: 'Box Cricket', size: { length: 80, width: 40, unit: 'Feet' },
    surface: 'Synthetic Turf', playingFormat: '', lighting: true,
  }],
};

const next = () => screen.getByRole('button', { name: 'Continue →' });

describe('OnboardingWizard documents step', () => {
  test('reaches Review with no documents uploaded', async () => {
    render(<OnboardingWizard userName="QA Owner" userEmail="qa@example.com" initial={initial} />);

    fireEvent.click(next());
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Venue & Turfs' })).toBeInTheDocument());

    fireEvent.click(next());
    expect(screen.getByRole('heading', { name: 'Amenities & Facilities' })).toBeInTheDocument();

    fireEvent.click(next());
    expect(screen.getByRole('heading', { name: 'Documents & Payout' })).toBeInTheDocument();
    expect(screen.getByText('Business / Owner ID Proof (optional)')).toBeInTheDocument();
    expect(screen.getByText('Venue Proof (optional)')).toBeInTheDocument();
    expect(screen.getByText(/Documents are optional/)).toBeInTheDocument();

    fireEvent.click(next());
    expect(screen.getByRole('heading', { name: 'Review & Submit' })).toBeInTheDocument();
    expect(screen.queryByText(/Upload your business/i)).not.toBeInTheDocument();
  });
});
