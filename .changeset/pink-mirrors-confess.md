---
"@apollo/client": patch
---

Fix accidental widening of `TVariables` type in some APIs that inferred `TVariables` from the `variables` option. `TVariables` is now inferred only from the `TypedDocumentNode`.

Affected APIs include:

- `client.readFragment`
- `client.writeFragment`
- `client.watchFragment`
- `client.readQuery`
- `client.writeQuery`
- `cache.readFragment`
- `cache.writeFragment`
- `cache.updateFragment`
- `cache.watchFragment`
- `cache.readQuery`
- `cache.writeQuery`
- `cache.updateQuery`
