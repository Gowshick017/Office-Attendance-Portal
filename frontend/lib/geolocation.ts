/**
 * TRIVIK TECHNOLOGIES - ATTENDFLOW AI
 * Geofencing & Location Detection Client Utilities
 * 
 * Official Authorized Office Location:
 * 602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India
 */

export interface OfficeGeofenceConfig {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export const OFFICIAL_OFFICE_CONFIG: OfficeGeofenceConfig = {
  id: "office_brigade_rubix",
  name: "Brigade Rubix - Corporate Office",
  address: "602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India",
  latitude: 13.03754,
  longitude: 77.53582,
  radiusMeters: 200.0,
};

export interface GeolocationResult {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  status: "SUCCESS" | "PERMISSION_DENIED" | "POSITION_UNAVAILABLE" | "TIMEOUT" | "UNSUPPORTED";
  errorMessage?: string;
  timestamp?: number;
}

export interface GeofenceClientResult {
  workLocation: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
  label: "Work From Office" | "Work From Home" | "Location Not Verified" | "Location Unavailable";
  isInside: boolean;
  distanceMeters: number | null;
  formattedDistance: string;
  geofenceStatus: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
  officeAddress: string;
  officeCoordinates: { latitude: number; longitude: number };
  radiusMeters: number;
  remarks: string;
}

/**
 * Calculates Great-Circle Haversine distance in meters between two coordinates.
 */
export function calculateClientHaversine(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evaluates whether given coordinates fall inside the authorized Brigade Rubix geofence.
 * Enforces strict verification:
 * - Inside 200m perimeter with acceptable accuracy -> WFO
 * - Outside 200m perimeter -> WFH
 * - Missing GPS, permission denied, or insufficient accuracy -> LOCATION_NOT_VERIFIED ("Location Not Verified")
 */
export function evaluateClientGeofence(
  lat?: number | null,
  lon?: number | null,
  accuracy?: number | null,
  config: OfficeGeofenceConfig = OFFICIAL_OFFICE_CONFIG
): GeofenceClientResult {
  if (
    lat === null ||
    lat === undefined ||
    isNaN(Number(lat)) ||
    lon === null ||
    lon === undefined ||
    isNaN(Number(lon))
  ) {
    return {
      workLocation: "LOCATION_NOT_VERIFIED",
      label: "Location Not Verified",
      isInside: false,
      distanceMeters: null,
      formattedDistance: "Not Verified",
      geofenceStatus: "UNVERIFIED",
      officeAddress: config.address,
      officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
      radiusMeters: config.radiusMeters,
      remarks: "GPS coordinates could not be detected or permission was denied. Location Not Verified.",
    };
  }

  const latNum = Number(lat);
  const lonNum = Number(lon);
  const dist = calculateClientHaversine(config.latitude, config.longitude, latNum, lonNum);
  const roundedDist = Math.round(dist * 10) / 10;
  const isInside = roundedDist <= config.radiusMeters;

  // Validate GPS accuracy sufficiency (reject only absurdly broad regional/cellular estimates > 50km)
  const accNum = accuracy != null ? Number(accuracy) : null;
  const isAccuracyInsufficient =
    accNum !== null &&
    !isNaN(accNum) &&
    accNum > 50000;

  if (isAccuracyInsufficient) {
    return {
      workLocation: "LOCATION_NOT_VERIFIED",
      label: "Location Not Verified",
      isInside: false,
      distanceMeters: roundedDist,
      formattedDistance:
        roundedDist >= 1000
          ? `${(roundedDist / 1000).toFixed(2)} km`
          : `${Math.round(roundedDist)} meters`,
      geofenceStatus: "UNVERIFIED",
      officeAddress: config.address,
      officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
      radiusMeters: config.radiusMeters,
      remarks: `GPS accuracy (±${Math.round(accNum!)}m) exceeds regional threshold (>50km). Location Not Verified.`,
    };
  }

  const formattedDistance =
    roundedDist >= 1000
      ? `${(roundedDist / 1000).toFixed(2)} km`
      : `${Math.round(roundedDist)} meters`;

  return {
    workLocation: isInside ? "WFO" : "WFH",
    label: isInside ? "Work From Office" : "Work From Home",
    isInside,
    distanceMeters: roundedDist,
    formattedDistance,
    geofenceStatus: isInside ? "INSIDE" : "OUTSIDE",
    officeAddress: config.address,
    officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
    radiusMeters: config.radiusMeters,
    remarks: isInside
      ? `Physically verified within Brigade Rubix office perimeter (${formattedDistance} from office, allowed radius: ${config.radiusMeters}m).`
      : `Located outside authorized office perimeter (${formattedDistance} away from Brigade Rubix, threshold: ${config.radiusMeters}m).`,
  };
}

/**
 * Automatically acquire device GPS coordinates via HTML5 Geolocation API with robust timeout.
 * Does NOT assume WFH on failure; returns clear status flags.
 */
export async function getClientLocation(timeoutMs = 8000): Promise<GeolocationResult> {
  if (typeof window === "undefined" || !navigator.geolocation) {
    return {
      latitude: null,
      longitude: null,
      accuracy: null,
      status: "UNSUPPORTED",
      errorMessage: "Geolocation API is not supported by this browser environment.",
    };
  }

  return new Promise((resolve) => {
    let resolved = false;

    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          status: "TIMEOUT",
          errorMessage: "GPS location request timed out after 8 seconds.",
        });
      }
    }, timeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            status: "SUCCESS",
            timestamp: pos.timestamp,
          });
        }
      },
      (err) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          let status: GeolocationResult["status"] = "POSITION_UNAVAILABLE";
          if (err.code === 1) status = "PERMISSION_DENIED";
          else if (err.code === 3) status = "TIMEOUT";

          resolve({
            latitude: null,
            longitude: null,
            accuracy: null,
            status,
            errorMessage: err.message || "Failed to retrieve device GPS position.",
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs - 500,
        maximumAge: 0, // Strict zero-cache: always query fresh device GPS coordinates
      }
    );
  });
}
