import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import PhoneInput from './PhoneInput';

afterEach(cleanup);

const renderInput = (props = {}) => {
  const onChange = jest.fn();
  render(<PhoneInput value="+919876543210" onChange={onChange} {...props} />);
  return {
    onChange,
    select: screen.getByLabelText('Country code'),
    input: screen.getByPlaceholderText('98765 43210'),
  };
};

describe('PhoneInput', () => {
  it('splits a stored international number into code and national digits', () => {
    const { select, input } = renderInput();
    expect(select).toHaveValue('+91');
    expect(input).toHaveValue('9876543210');
  });

  it('keeps the national digits when the country changes', () => {
    const { onChange, select } = renderInput();
    fireEvent.change(select, { target: { value: '+1' } });
    expect(onChange).toHaveBeenCalledWith('+19876543210');
  });

  it('re-normalizes digits with the selected country code', () => {
    const onChange = jest.fn();
    render(<PhoneInput value="+14155552671" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText('415 555 2671'), { target: { value: '(415) 555-2672' } });
    expect(onChange).toHaveBeenCalledWith('+14155552672');
  });

  it('defaults to India when no number is stored', () => {
    render(<PhoneInput value="" onChange={jest.fn()} />);
    expect(screen.getByLabelText('Country code')).toHaveValue('+91');
    expect(screen.getByPlaceholderText('98765 43210')).toHaveValue('');
  });

  it('keeps the chosen code before any digits are entered', () => {
    const onChange = jest.fn();
    render(<PhoneInput value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Country code'), { target: { value: '+44' } });
    expect(onChange).toHaveBeenCalledWith('+44');
  });
});
