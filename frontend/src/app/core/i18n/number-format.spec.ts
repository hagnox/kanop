// SPDX-License-Identifier: AGPL-3.0-only
import { numberFormat } from './number-format';

describe('numberFormat', () => {
  it('uses the language separators and no zero padding for inputs', () => {
    expect(numberFormat('en').input).toEqual({
      decimalSeparator: '.',
      thousandSeparator: ',',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    expect(numberFormat('fr').input).toEqual({
      decimalSeparator: ',',
      thousandSeparator: ' ',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  });

  it('formats read-only values with at most two decimals', () => {
    expect(numberFormat('en').format(999.5)).toBe('999.5');
    expect(numberFormat('fr').format(1.5)).toBe('1,5');
    expect(numberFormat('en').format(2)).toBe('2');
    expect(numberFormat('en').format(1000)).toBe('1,000');
    expect(numberFormat('fr').format(1038.5)).toBe('1 038,5');
  });
});
