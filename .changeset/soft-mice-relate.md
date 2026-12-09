---
"@apollo/client": patch
---

Fix an error thrown when reading from the cache if a field is missing on an object that isn't normalized and that object contains values that aren't JSON-serializable, such as `bigint`. Previously, building the missing field error threw a `TypeError` that caused `cache.readQuery`, `cache.readFragment`, `cache.diff`, and queries that read from the cache to fail.

The object in the missing field error message is now serialized using its configured custom scalars, so the message shows the same values as `cache.extract()`. `bigint` values without a custom scalar are converted to strings. If the object still fails to serialize, a fallback is now applied so that the cache read doesn't fail due to the missing field message.
