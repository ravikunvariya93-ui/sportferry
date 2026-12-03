import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import GooglePhonePrompt from './GooglePhonePrompt';

afterEach(cleanup);

const renderPrompt = (props = {}) => {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  render(
    <GooglePhonePrompt open onConfirm={onConfirm} onClose={onClose} {...props} />,
  );
  return { onConfirm, onClose, input: screen.getByPlaceholderText('98765 43210') };
};

describe('GooglePhonePrompt', () => {
  it('renders nothing while closed', () => {
    const { container } = render(<GooglePhonePrompt open={false} onConfirm={jest.fn()} onClose={jest.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('prefills the phone and rejects an invalid number', () => {
    const { onConfirm, input } = renderPrompt({ initialPhone: '12345' });
    fireEvent.click(screen.getByRole('button', { name: /confirm & continue/i }));
    expect(screen.getByText(/valid mobile number for the selected country/i)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('passes a valid number to onConfirm', () => {
    const { onConfirm, input } = renderPrompt();
    fireEvent.change(input, { target: { value: '98765 43210' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm & continue/i }));
    expect(onConfirm).toHaveBeenCalledWith('+919876543210');
  });

  it('cancels without confirming', () => {
    const { onConfirm, onClose } = renderPrompt();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
