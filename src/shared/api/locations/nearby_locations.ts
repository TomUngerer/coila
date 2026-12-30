import { api, q } from "@/lib/convex"
import { useQuery } from "@tanstack/react-query"
import {  useMemo } from "react"
import { orderByDistance, getDistance } from "geolib"
import { useLocation } from "."
import { useCoordinates } from "../geolocalisation/coords"
import useStrings from "@/constants/strings"


export const useNearbyLocations = (maxLocations = 10, ask = true) => {
  const { coords: userCoordinates, isLoading: locating, isDefault, retry } = useCoordinates(ask);
  const { language } = useStrings();
	
  const { data: geoLocations, isLoading, error: geoLocationsError } = useQuery({
    queryKey: ["geolocations", language],
    queryFn: () => q(api.places.locationList, { language, withCoordsOnly: true }) as Promise<any[]>,
  });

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

  // `isDefault`: measured from the Vieux-Port, since the phone didn't say where it is.
  return { data: nearestLocations, isLoading, locating, isDefault, retry, error: geoLocationsError };
};


export const useNearbyLocationsByLocation = (locationId: number, maxLocations = 10) => {
  const { language } = useStrings();
	
  const { data: locationData, isLoading: locationIsLoading, error: locationError } = useLocation(locationId);
  const { data: geoLocations, isLoading: geoLocationsLoading, error: geoLocationsError } = useQuery({
    queryKey: ["geolocations", language],
    queryFn: () => q(api.places.locationList, { language, withCoordsOnly: true }) as Promise<any[]>,
  });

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