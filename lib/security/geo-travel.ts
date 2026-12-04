import { haversineDistanceKm, LatLng } from "@/lib/geo";

export type GeoSession = {
  lat: number;
  lng: number;
  timestamp: number;
  country?: string;
};

export type SessionLocation = {
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

export type TravelVerdict = {
  suspicious: boolean;
  reasons: string[];
};

const SUSPICIOUS_DISTANCE_KM = 100;
const SUSPICIOUS_TIME_MS = 3 * 60 * 1000;
const JET_SPEED_KMH = 850;
const COUNTRY_CHANGE_TIME_MS = 45 * 60 * 1000;

export function detectImpossibleTravel(
  prev: GeoSession,
  curr: GeoSession
): TravelVerdict {
  const reasons: string[] = [];
  const dtMs = Math.abs(curr.timestamp - prev.timestamp);
  const dtHours = dtMs / 3_600_000;
  const distanceKm = haversineDistanceKm(
    { lat: prev.lat, lng: prev.lng },
    { lat: curr.lat, lng: curr.lng }
  );

  if (
    distanceKm > SUSPICIOUS_DISTANCE_KM &&
    dtMs < SUSPICIOUS_TIME_MS
  ) {
    reasons.push(
      `Moved ${distanceKm.toFixed(0)}km in ${(dtMs / 1000).toFixed(0)}s`
    );
  }

  if (dtHours > 0 && distanceKm / dtHours > JET_SPEED_KMH) {
    reasons.push(
      `Speed ${(distanceKm / dtHours).toFixed(0)}km/h exceeds commercial jet limit`
    );
  }

  if (
    prev.country &&
    curr.country &&
    prev.country !== curr.country &&
    dtMs < COUNTRY_CHANGE_TIME_MS
  ) {
    reasons.push(
      `Country changed ${prev.country} → ${curr.country} in ${(
        dtMs / 60000
      ).toFixed(0)}min`
    );
  }

  return { suspicious: reasons.length > 0, reasons };
}

export function haversine(a: LatLng, b: LatLng): number {
  return haversineDistanceKm(a, b);
}