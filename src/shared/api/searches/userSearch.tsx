import { useState, useMemo } from "react"
import { useFindPeople, useNamed } from "@/api/users"
import { normalizeString } from "@/helpers/normalizeString"
import { useBuddies } from "@/api/friends"
import { useSelectedUsersQuery } from "../selected"

interface User {
	user_id: string
	f_name: string
	l_name: string
	username: string
}

/** `initial`: who starts picked, instead of what another screen left selected. */
const useUserSearch = (userId: string, initial?: string[]) => {
	const { data } = useSelectedUsersQuery()

	const [selectedUserIds, setSelectedUserIds] = useState<string[]>(initial ?? data ?? [])
	const [query, setQuery] = useState("")

	const { buddies: friendsData, error, isPending: isLoading } = useBuddies(userId)
	const { found, looking } = useFindPeople(query)
	const { data: named } = useNamed(selectedUserIds)

	const handleAddUserId = (id: string) => {
		setSelectedUserIds((prev) => [...prev, id])
	}

	const handleRemoveUserId = (id: string) => {
		setSelectedUserIds((prev) => prev.filter((uid) => uid !== id))
	}

	const { searchResults, buddies, selectedUsers } = useMemo(() => {
		const mates: User[] = friendsData.map((p) => p.user)
		const buddyIds = new Set(mates.map((u) => u.user_id))
		const free = (u: User) => u.user_id !== userId && !selectedUserIds.includes(u.user_id)
		const wanted = normalizeString(query).replace(/^@/, "")
		const matches = (u: User) => [u.username, u.f_name + u.l_name, u.l_name].some((x) => normalizeString(x).includes(wanted))
		// As they were picked: someone just tapped is named at once, from the list they were in.
		const known = new Map([...(named ?? []), ...found, ...mates].map((u) => [u.user_id, u as User]))
		return {
			// Your friends first. Anyone else only comes up by name.
			searchResults: wanted ? [...mates, ...found.filter((u) => !buddyIds.has(u.user_id))].filter((u) => free(u) && matches(u)).slice(0, 10).map((u) => ({ ...u, isFriends: buddyIds.has(u.user_id) })) : [],
			buddies: mates.filter(free),
			selectedUsers: selectedUserIds.map((id) => known.get(id)).filter((u): u is User => !!u),
		}
	}, [friendsData, found, named, query, selectedUserIds, userId])

	return {
		query,
		setQuery,
		selectedUserIds,
		setSelectedUserIds,
		handleAddUserId,
		handleRemoveUserId,
		searchResults,
		buddies,
		selectedUsers,
		isLoading,
		looking,
		error,
	}
}

export default useUserSearch
