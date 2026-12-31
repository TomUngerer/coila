import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { type PropsWithChildren } from "react"
import { keepCopies, savedSession } from "../../web/offline/saved"
import { holdCalls } from "@/lib/gate"

// What's loaded stays for the whole visit: with no signal it couldn't be fetched again.
const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: (n, e) => n < 3 && !/not found|no \w+ found|NOT_FOUND/i.test(String((e as any)?.data?.message ?? e?.message ?? e)) } } })
// The last visit's data, before the first screen draws; new calls wait for the session (AuthProviderView).
keepCopies(client)
if (typeof window !== "undefined" && savedSession()) holdCalls()

export default function QueryProvider({ children }: PropsWithChildren) {
	return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
