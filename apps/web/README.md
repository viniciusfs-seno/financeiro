# Interface web — prevista para S1

S0 intentionally does not ship a fake connected frontend. The next deliverable is the
React + Vite + TypeScript responsive PWA, using only a Supabase publishable key,
Google OAuth, and operations restricted by RLS/RPC.

The domain package and Supabase migration must pass real integration tests before
account balances or financial events are exposed in the interface.
