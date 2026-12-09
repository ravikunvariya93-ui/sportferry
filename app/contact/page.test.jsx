import React from 'react';
import { render, screen, within } from '@testing-library/react';
import ContactPage from './page';
import Footer from '@/components/Footer/Footer';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';

jest.mock('next/image', () => ({
  __esModule: true,
  default: () => <span />,
}));

describe('contact page and footer link', () => {
  it('shows the support email and phone', () => {
    render(<ContactPage />);
    expect(screen.getByRole('heading', { name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: SUPPORT_EMAIL })).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
    expect(screen.getByRole('link', { name: SUPPORT_PHONE })).toHaveAttribute('href', `tel:${SUPPORT_PHONE.replace(/\s/g, '')}`);
  });

  it('links Contact in the footer Support list to the contact page', () => {
    render(<Footer />);
    const support = screen.getByRole('navigation', { name: 'Support' });
    expect(within(support).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
  });
});
