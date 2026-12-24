const cache = new Map<string, { lat: number; lng: number } | null>();

const CITY_POINTS: Record<string, { lat: number; lng: number }> = {
  atlanta: { lat: 33.749, lng: -84.388 },
  austin: { lat: 30.2672, lng: -97.7431 },
  baltimore: { lat: 39.2904, lng: -76.6122 },
  boston: { lat: 42.3601, lng: -71.0589 },
  brooklyn: { lat: 40.6782, lng: -73.9442 },
  charlotte: { lat: 35.2271, lng: -80.8431 },
  chicago: { lat: 41.8781, lng: -87.6298 },
  cincinnati: { lat: 39.1031, lng: -84.512 },
  cleveland: { lat: 41.4993, lng: -81.6944 },
  columbus: { lat: 39.9612, lng: -82.9988 },
  dallas: { lat: 32.7767, lng: -96.797 },
  denver: { lat: 39.7392, lng: -104.9903 },
  detroit: { lat: 42.3314, lng: -83.0458 },
  houston: { lat: 29.7604, lng: -95.3698 },
  indianapolis: { lat: 39.7684, lng: -86.1581 },
  "kansas city": { lat: 39.0997, lng: -94.5786 },
  "las vegas": { lat: 36.1699, lng: -115.1398 },
  "los angeles": { lat: 34.0522, lng: -118.2437 },
  memphis: { lat: 35.1495, lng: -90.049 },
  miami: { lat: 25.7617, lng: -80.1918 },
  milwaukee: { lat: 43.0389, lng: -87.9065 },
  minneapolis: { lat: 44.9778, lng: -93.265 },
  nashville: { lat: 36.1627, lng: -86.7816 },
  "new orleans": { lat: 29.9511, lng: -90.0715 },
  "new york": { lat: 40.7128, lng: -74.006 },
  nyc: { lat: 40.7128, lng: -74.006 },
  oakland: { lat: 37.8044, lng: -122.2712 },
  orlando: { lat: 28.5383, lng: -81.3792 },
  philadelphia: { lat: 39.9526, lng: -75.1652 },
  phoenix: { lat: 33.4484, lng: -112.074 },
  pittsburgh: { lat: 40.4406, lng: -79.9959 },
  portland: { lat: 45.5152, lng: -122.6784 },
  sacramento: { lat: 38.5816, lng: -121.4944 },
  "san antonio": { lat: 29.4241, lng: -98.4936 },
  "san diego": { lat: 32.7157, lng: -117.1611 },
  "san francisco": { lat: 37.7749, lng: -122.4194 },
  seattle: { lat: 47.6062, lng: -122.3321 },
  "st louis": { lat: 38.627, lng: -90.1994 },
  "saint louis": { lat: 38.627, lng: -90.1994 },
  tampa: { lat: 27.9506, lng: -82.4572 },
  "washington": { lat: 38.9072, lng: -77.0369 },
  "washington dc": { lat: 38.9072, lng: -77.0369 },
  london: { lat: 51.5074, lng: -0.1278 },
  toronto: { lat: 43.6532, lng: -79.3832 },
};

function localPoint(place: string): { lat: number; lng: number } | null {
  const key = cityKey(place);
  if (CITY_POINTS[key]) return CITY_POINTS[key];
  const stripped = key.replace(/\b(il|ca|ny|tx|ga|fl|wa|or|az|pa|oh|mi|nc|tn|mo|co|nv|ma|md|dc|usa|us)\b/g, "").replace(/\s+/g, " ").trim();
  return CITY_POINTS[stripped] ?? null;
}

export function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (n: number) => (n * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function cityKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function geocodePlace(place: string): Promise<{ lat: number; lng: number } | null> {
  const key = cityKey(place);
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  const local = localPoint(place);
  if (local) {
    cache.set(key, local);
    return local;
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(place)}`;
    const res = await fetch(url, {
      headers: { "user-agent": "UDG-Basement/1.0 (show radius)" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      cache.set(key, local);
      return local;
    }
    const rows = (await res.json()) as { lat?: string; lon?: string }[];
    const lat = Number(rows[0]?.lat);
    const lng = Number(rows[0]?.lon);
    const point = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : local;
    cache.set(key, point);
    return point;
  } catch {
    cache.set(key, local);
    return local;
  }
}
