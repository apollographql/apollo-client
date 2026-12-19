---
"@apollo/client": patch
---

Fix a memory leak in `InMemoryCache`. The cache kept internal entries (cache keys and field `storage` objects) for each entity ID that it had read, even after `cache.evict` or `cache.gc` removed the entity. These entries are now released with the entity. As a result, the `storage` object of a field policy starts empty again when a removed entity is written to the cache again.
