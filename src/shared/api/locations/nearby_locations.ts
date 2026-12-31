import {  useMemo } from "react"
import { orderByDistance, getDistance } from "geolib"
import { useLocation, useMappedLocations } from "."
import { useCoordinates } from "../geolocalisation/coords"


/** This close, in metres, you're probably in it. The phone has to be as sure of where it is. */
const THERE = 100;

export const useNearbyLocations = (maxLocations = 10, ask = true) => {
  const { coords: userCoordinates, isLoading: locating, isDefault, retry } = useCoordinates(ask);
  const { data: geoLocations, isLoading, error: geoLocationsError } = useMappedLocations();

  const nearestLocations = useMemo(() => {
    if (!userCoordinates || !geoLocations) return [];

    // A plain object: geolib can't read the browser's own coordinates one.
    const from = { latitude: userCoordinates.latitude, longitude: userCoordinates.longitude };
    const orderedLocations = orderByDistance(from, geoLocations);

    return orderedLocations
      .slice(0, maxLocations)
      .map((location) => {
        const distance = getDistance(from, {
          latitude: (location as any).latitude!,
          longitude: (location as any).longitude!,
        });
        return { ...location, distance };
      });
  }, [userCoordinates, geoLocations, maxLocations]);

  // The one you seem to be at, if any: the nearest can be streets away.
  const [first] = nearestLocations;
  const at = !isDefault && first && first.distance <= THERE && (userCoordinates?.accuracy ?? 0) <= THERE ? first : null;

  // `isDefault`: measured from the Vieux-Port, since the phone didn't say where it is.
  return { data: nearestLocations, at, isLoading, locating, isDefault, retry, error: geoLocationsError };
};


export const useNearbyLocationsByLocation = (locationId: number, maxLocations = 10) => {

  const { data: locationData, isLoading: locationIsLoading, error: locationError } = useLocation(locationId);
  const { data: geoLocations, isLoading: geoLocationsLoading, error: geoLocationsError } = useMappedLocations();

  const nearestLocations = useMemo(() => {
    if (!locationData || !locationData.latitude || !locationData.longitude || !geoLocations) return [];

    const orderedLocations = orderByDistance(
      { latitude: locationData.latitude!, longitude: locationData.longitude! },
      geoLocations.filter((loc) => loc.id !== locationId)
    );

    return orderedLocations
      .slice(0, maxLocations)
      .map((location) => {
        const distance = getDistance(
          { latitude: locationData.latitude!, longitude: locationData.longitude! },
          { latitude: (location as any).latitude!, longitude: (location as any).longitude! }
        );
        return { ...location, distance };
      });
  }, [locationData, geoLocations, maxLocations]);

  return { data: nearestLocations, isLoading: locationIsLoading || geoLocationsLoading, error: locationError || geoLocationsError };
};