---
"@apollo/client": patch
---

Fix the return type of `refetch` returned from the React hooks to match `ObservableQuery.refetch`. It's now typed as `ObservableQuery.ResultPromise` so that the `retain` function can be called without a TypeScript error.
