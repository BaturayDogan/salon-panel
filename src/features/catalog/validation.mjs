// Decimal input is parsed as digits, never by rounding floating-point currency.
export function parsePriceKurus(value) {
  if (typeof value !== 'string' || !/^\d{1,6}([.,]\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return result <= 10000000 ? result : null;
}
export function parseDuration(value) {
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value)) return null;
  const result = Number(value);
  return result >= 5 && result <= 480 ? result : null;
}
