---
"@apollo/client": minor
---

Require the `variables` option in all APIs when the document contains required variables. This ensures consistency everywhere. The following APIs were affected:

- `cache.readQuery`
- `cache.writeQuery`
- `cache.updateQuery`
- `cache.readFragment`
- `cache.writeFragment`
- `cache.updateFragment`
- `cache.watchFragment`
- `client.watchFragment`
