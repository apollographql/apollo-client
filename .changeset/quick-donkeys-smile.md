---
"@apollo/client": patch
---

Fix `useQuery` staying in a loading state after leaving `skipToken` or `skip` when `notifyOnNetworkStatusChange` is `false` and the refetch result is deeply equal to the previous result.
