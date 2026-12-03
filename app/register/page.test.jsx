import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { signIn } from 'next-auth/react';
import RegisterPage from './page';

jest.mock('next-auth/react', () => ({
  signIn: jest.fn(async () => ({ error: null })),
  getSession: jest.fn(async () => ({ user: { role: 'PLAYER' } })),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

const setQuery = (search) => {
  window.history.pushState({}, '', `/register${search}`);
};

beforeEach(() => {
  signIn.mockClear();
  document.cookie = 'sportferry_oauth_phone=; path=/; max-age=0';
  document.cookie = 'sportferry_oauth_role=; path=/; max-age=0';
});

afterEach(() => {
  cleanup();
  setQuery('');
});

describe('register page Google signup phone gate', () => {
  it('collects the mobile number before starting Google sign-in', () => {
    setQuery('');
    render(<RegisterPage />);
    fireEvent.click(screen.getByRole('button', { name: /continue as player with google/i }));
    const modalPhone = screen.getAllByPlaceholderText('98765 43210')[0];
    expect(modalPhone).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();

    fireEvent.change(modalPhone, { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm & continue/i }));
    expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/' });
    expect(document.cookie).toContain('sportferry_oauth_phone=%2B919876543210');
    expect(document.cookie).toContain('sportferry_oauth_role=PLAYER');
  });

  it('shows phone_required as a readable Google error', async () => {
    setQuery('?error=phone_required');
    render(<RegisterPage />);
    await waitFor(() => {
      expect(screen.getByText(/enter your mobile number before continuing with google/i)).toBeInTheDocument();
    });
  });
});
