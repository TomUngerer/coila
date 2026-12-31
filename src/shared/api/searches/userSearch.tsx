import { useState, useMemo } from "react"
import { useUserList } from "@/api/users"
import { useBuddies } from "@/api/friends"
import { useSelectedUsersQuery } from "../selected"

interface User {
	user_id: string
	f_name: string
	l_name: string
	username: string
	isFriends: boolean
}

/** `initial`: who starts picked, instead of what another screen left selected. */
const useUserSearch = (userId: string, initial?: string[]) => {
	const { data } = useSelectedUsersQuery()

	const [selectedUserIds, setSelectedUserIds] = useState<string[]>(initial ?? data ?? [])
	const [query, setQuery] = useState("")

	const {
		data: allUsers,
		isError: allUsersIsError,
		isPending: allUsersIsPending,
		error: allUsersError,
	} = useUserList()

	const { buddies: friendsData, error: friendsError, isPending: friendsIsPending } = useBuddies(userId)

	const isLoading = allUsersIsPending || friendsIsPending

	const error = allUsersIsError
		? allUsersError
		: friendsError ?? undefined

	const handleAddUserId = (id: string) => {
		setSelectedUserIds((prev) => [...prev, id])
	}

	const handleRemoveUserId = (id: string) => {
		setSelectedUserIds((prev) => prev.filter((uid) => uid !== id))
	}

	const { searchResults, buddies, selectedUsers } = useMemo(() => {
		if (isLoading || error) return { searchResults: [], buddies: [], selectedUsers: [] }

		const buddyIds = new Set(friendsData.map((u) => u.user_id))
		const free: User[] = (allUsers ?? [])
			.filter((u) => u.user_id !== userId && !selectedUserIds.includes(u.user_id))
			.map((u) => ({ user_id: u.user_id, f_name: u.f_name, l_name: u.l_name, username: u.username, isFriends: buddyIds.has(u.user_id) }))
		// Only your friends are offered; anyone else is found by name.
		const mates = free.filter((u) => u.isFriends)
		const others = free.filter((u) => !u.isFriends)

		const wanted = query.trim().toLowerCase()
		const found = (u: User) => [u.f_name, u.l_name, u.username].some((x) => (x ?? "").toLowerCase().includes(wanted))
		return {
			searchResults: wanted ? [...mates.filter(found), ...others.filter(found)].slice(0, 10) : [],
			buddies: mates,
			selectedUsers: (allUsers ?? []).filter((u) => selectedUserIds.includes(u.user_id)),
		}
	}, [allUsers, friendsData, isLoading, error, query, selectedUserIds, userId])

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
		error,
	}
}

export default useUserSearch
