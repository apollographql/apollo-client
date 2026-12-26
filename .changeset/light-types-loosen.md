---
"@apollo/client": minor
---

Add the `OptionalTypename` type overrides, which make `__typename` optional in data you write by hand when you use the `fieldTypes` option of `InMemoryCache`. This applies to `writeQuery` and `writeFragment` data, `updateQuery` and `updateFragment` functions, `optimisticResponse` and mock results.

```ts
// apollo.d.ts
import type { OptionalTypename } from "@apollo/client/cache";

declare module "@apollo/client" {
  export interface TypeOverrides extends OptionalTypename.TypeOverrides {}
}
```

`__typename` remains required on objects that can be one of several types, because it can't be inferred there.

You can provide your own type for written data by overriding the new `Writable` type.
