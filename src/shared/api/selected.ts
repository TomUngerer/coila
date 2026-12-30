import { type LanguageValues } from "@/constants/Data";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export const useSelectedLocationQuery = () => {
	return useQuery<{ id: number; name: string; label?: string } | null>({
		queryKey: ["selected", "location"],
		queryFn: () => null, // Initially, no location is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSetSelectedLocation = () => {
	const queryClient = useQueryClient();
	return (location: { id: number; name: string; label?: string } | null) => {
		queryClient.setQueryData(["selected", "location"], location);
	};
};

export const useSelectedLocationTypeQuery = () => {
	return useQuery<{ id: number; name: string } | null>({
		queryKey: ["selected", "location_type"],
		queryFn: () => null, // Initially, no location type is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedUsersQuery = () => {
	return useQuery({
		queryKey: ["selected", "users"],
		queryFn: () => [], // Initially, no users are selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedLanguageQuery = () => {
	return useQuery<LanguageValues>({
		queryKey: ["selected", "language"],
		queryFn: () => "fr", // Initially, French is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedDrinkQuery = () => {
	return useQuery<any | null>({
		queryKey: ["selected", "drink"],
		queryFn: () => null, // Initially, no drink is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedDrinkTypeQuery = () => {
	return useQuery({
		queryKey: ["selected", "drink_type"],
		queryFn: () => null, // Initially, no drink type is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedDateQuery = () => {
	return useQuery({
		queryKey: ["selected", "date"],
		queryFn: () => null, // Initially, no date is selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedVisitDrinksQuery = () => {
	return useQuery({
		queryKey: ["selected", "visit_drinks"],
		queryFn: () => [], // Initially, no visit drinks are selected
		enabled: false, // This query won't run automatically
	});
};

export const useSelectedOpeningHoursQuery = () => {
	return useQuery({
		queryKey: ["selected", "opening", "hours"],
		queryFn: () => [], // Initially, no date is selected
		enabled: false, // This query won't run automatically
	});
};

