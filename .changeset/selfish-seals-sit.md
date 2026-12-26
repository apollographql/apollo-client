---
"@apollo/client": patch
---

Fixes #13585### Summary- Lazily initialize a shared module-level `AutoCleanedWeakCache` (`defaultTransformCache`) for `QueryManager.getDocumentInfo` so separate `ApolloClient` instances created per SSR request reuse cached document info.- Lazily initialize a shared module-level `DocumentTransform` (`defaultAddTypenameTransform`) for `InMemoryCache.addTypenameTransform` so `__typename` transforms are shared across cache instances.- Preserve existing `cacheSizes` runtime overrides and weak-key (`DocumentNode`) eviction limits.- Add unit tests in `src/core/__tests__/QueryManager.ts` and `src/cache/inmemory/__tests__/inMemoryCache.ts` verifying reference equality across separate instances.### Checklist:- [x] If this PR contains changes to the library it
