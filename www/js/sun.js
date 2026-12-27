// Where the sun is, worked out on the phone: no location permission and nothing asked of a server.
// The place comes from the region the person already chose in Me. Times are epoch milliseconds, so the phone's
// own time zone does not matter. Standard low-precision formulas, right to a minute or two.

const RAD = Math.PI / 180, DAY = 86400000, J1970 = 2440588, J2000 = 2451545;
const PLACES = {
  Lahore: [31.55, 74.34], Karachi: [24.86, 67.01], Islamabad: [33.69, 73.06], Rawalpindi: [33.6, 73.05], Faisalabad: [31.42, 73.08],
  Multan: [30.2, 71.47], Peshawar: [34.01, 71.58], Quetta: [30.18, 66.98], Hyderabad: [25.4, 68.37], Sialkot: [32.49, 74.53], Gilgit: [35.92, 74.31],
  'Elsewhere in Pakistan': [30.5, 71.5],
};
// No region chosen yet: the middle of Pakistan. Outside Pakistan only the phone's time zone is known, so usual
// hours: sunrise about 6 and sunset about 18.
export function place(region, now = Date.now()) {
  if (region === 'Outside Pakistan') return [0, -new Date(now).getTimezoneOffset() / 4];
  return PLACES[region] || PLACES['Elsewhere in Pakistan'];
}

// The sun's day whose noon is nearest to `ms`, moved by `shift` days.
export function sunDay(ms, [lat, lon], shift = 0) {
  const n = Math.round(ms / DAY - 0.5 + J1970 - J2000 - 0.0009 + lon / 360) + shift;
  const transit = 0.0009 - lon / 360 + n;
  const M = RAD * (357.5291 + 0.98560028 * transit);
  const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(RAD * 23.4397));
  const noon = (J2000 + transit + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L) + 0.5 - J1970) * DAY;
  // how long before and after noon the sun stands at this height
  const half = (deg) => Math.acos(Math.max(-1, Math.min(1, (Math.sin(RAD * deg) - Math.sin(RAD * lat) * Math.sin(dec)) / (Math.cos(RAD * lat) * Math.cos(dec))))) / (2 * Math.PI) * DAY;
  const day = half(-0.833), turn = half(-4.5), dark = half(-18);
  return { noon, sunrise: noon - day, sunset: noon + day, light: noon - turn, dusk: noon + turn, firstLight: noon - dark, isha: noon + dark };
}
