---
"@apollo/client": patch
---

Fix a `TypeError` when formatting missing-field diagnostics for embedded (unkeyed) cache objects containing `bigint` or other non-JSON-serializable values.
