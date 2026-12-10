---
"@apollo/client": patch
---

Prevent the timer created in Suspense hooks (used by the `autoDisposeTimeoutMs` option) from keeping the NodeJS process open in SSR environments so that the process can be terminated if necessary.
