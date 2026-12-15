import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OfflineBookingClient from './OfflineBookingClient';
import { SLOT_LABELS } from '@/lib/ist';
import { apiFetch } from '@/lib/clientApi';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));

jest.mock('@/lib/clientApi', () => ({
  apiFetch: jest.fn(),
}));

jest.mock('@/lib/ist', () => {
  const actual = jest.requireActual('@/lib/ist');
  return { ...actual, istTodayISO: () => '2026-12-15', isSlotLabelPast: () => false };
});

const venues = [{
  id: 'v1', name: 'Venue A', numberOfTurfs: 2, sportTypes: ['Box Cricket'],
  turfs: [{ id: 't1', order: 1, name: 'Marvel1' }, { id: 't2', order: 2, name: 'Marvel2' }],
}];

const slot = SLOT_LABELS[0];
const slotStats = {
  [slot]: {
    total: 12,
    turfs: [{ turf: 1, total: 12, team1Slots: [{ count: 12, type: 'GROUP' }], team2Slots: [] }],
  },
};

let submitted;

beforeEach(() => {
  submitted = null;
  apiFetch.mockReset();
  apiFetch.mockImplementation((url, options) => {
    if (String(url).includes('/availability')) {
      return Promise.resolve({ ok: true, json: async () => ({ slotStats }) });
    }
    if (options?.method === 'POST') {
      submitted = JSON.parse(options.body);
      return Promise.resolve({ ok: true, json: async () => ({ slotsBooked: 1, turf: submitted.turf }) });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });
});

const slotButton = () => screen.getByText(slot.replace(' – ', ' > ')).closest('button');
const turfSelect = () => screen.getAllByRole('combobox')[1];

describe('OfflineBookingClient turf selection', () => {
  test('offers venue turfs and disables a slot busy on the selected turf', async () => {
    render(<OfflineBookingClient venues={venues} />);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/availability'), expect.anything()));

    expect(screen.getByRole('option', { name: 'Marvel1' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Marvel2' })).toBeInTheDocument();
    await waitFor(() => expect(slotButton()).toHaveTextContent('TURF BUSY'));
    expect(slotButton()).toBeDisabled();

    fireEvent.change(turfSelect(), { target: { value: '2' } });
    expect(slotButton()).toBeEnabled();
    expect(slotButton()).toHaveTextContent('0/12');
  });

  test('submits the selected turf for every slot', async () => {
    render(<OfflineBookingClient venues={venues} />);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/availability'), expect.anything()));

    fireEvent.change(turfSelect(), { target: { value: '2' } });
    fireEvent.click(slotButton());
    fireEvent.change(screen.getByPlaceholderText('e.g. Rahul (walk-in)'), { target: { value: 'Test Walk-in' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Offline Booking/i }));

    await waitFor(() => expect(submitted).not.toBeNull());
    expect(submitted).toMatchObject({ turf: 2, slots: [slot], bookingType: 'OFFLINE' });
  });

  test('clears the slot selection when the turf changes', async () => {
    render(<OfflineBookingClient venues={venues} />);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/availability'), expect.anything()));

    fireEvent.change(turfSelect(), { target: { value: '2' } });
    fireEvent.click(slotButton());
    expect(screen.getByText(/1 selected/)).toBeInTheDocument();

    fireEvent.change(turfSelect(), { target: { value: '1' } });
    expect(screen.getByText(/None selected/)).toBeInTheDocument();
  });
});
