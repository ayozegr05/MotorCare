/**
 * Common SAE J300 viscosity grades — autocomplete suggestions for the vehicle
 * "oil type" field. The field stays free text: manufacturer specs, brands and
 * less common grades can always be typed.
 */

export const OIL_VISCOSITIES = [
  '0W-16',
  '0W-20',
  '0W-30',
  '0W-40',
  '5W-20',
  '5W-30',
  '5W-40',
  '10W-30',
  '10W-40',
  '10W-50',
  '10W-60',
  '15W-40',
  '15W-50',
  '20W-40',
  '20W-50',
  '25W-50',
] as const;
