import type { ReactNode } from "react"
import useStrings from "@/constants/strings"
import { Stack } from "../../../router"
import { IconButton } from "../../../ui/Button"
import { useCanEdit } from "../../../ui/editing"
import Icon from "../../../ui/Icon"
import { router } from "../../../router"
import { t } from "../../../ui/i18n"

/** Pickers: a titled header with a back arrow. */
export default function SearchLayout() {
	const { getString } = useStrings()
	const canEdit = useCanEdit()
	return (
		<Stack
			screenOptions={{
				headerTitleAlign: "center",
				headerTitle: ({ children }: { children?: ReactNode }) => <h1 className="picker-title">{children}</h1>,
				headerStyle: { backgroundColor: "var(--bg)" },
				headerShadowVisible: false,
			}}>
			<Stack.Screen
				name="drinks"
				options={{
					title: getString("search.drinks.title"),
					headerRight: () => canEdit && (
						<IconButton
							label={t("New coffee")}
							icon={<Icon name="plus" />}
							onClick={() => router.replace("/drinks/new")}
						/>
					),
				}}
			/>
			<Stack.Screen
				name="menu"
				options={{ title: t("What do they serve?") }}
			/>
			<Stack.Screen
				name="drink-types"
				options={{ title: getString("search.drink_types.title") }}
			/>
			<Stack.Screen
				name="places"
				options={{
					title: getString("search.locations.title"),
					headerRight: () => canEdit && (
						<IconButton
							label={t("New location")}
							icon={<Icon name="plus" />}
							onClick={() => router.replace("/places/new")}
						/>
					),
				}}
			/>
			<Stack.Screen
				name="place-types"
				options={{ title: getString("search.location_types.title") }}
			/>
			<Stack.Screen
				name="people"
				options={{ title: getString("search.users.title") }}
			/>
		</Stack>
	)
}
