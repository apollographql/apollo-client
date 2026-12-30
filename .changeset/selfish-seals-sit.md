---
"@apollo/client": patch
---

Share the `QueryManager` document-info cache and the `InMemoryCache` `__typename` document transform cache across client and cache instances to avoid repeating document transforms in SSR.
