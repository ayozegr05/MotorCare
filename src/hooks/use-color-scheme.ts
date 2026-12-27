/**
 * MotorCare ships a single light theme — `app.json` pins
 * `userInterfaceStyle: "light"` for native builds, but Expo Go follows the
 * system scheme, so the scheme is fixed here at JS level. Kept as a hook so
 * callers keep the same signature if dark mode is ever added.
 */
export function useColorScheme() {
  return 'light';
}
