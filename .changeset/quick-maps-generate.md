---
"@apollo/client-graphql-codegen": minor
---

Add a `field-types` plugin that generates the `fieldTypes` configuration for `InMemoryCache` from your schema.

```ts
// codegen.ts
import type { FieldTypesPluginConfig } from "@apollo/client-graphql-codegen/field-types";

const config: CodegenConfig = {
  // ...
  generates: {
    "./path/to/field-types.ts": {
      plugins: ["@apollo/client-graphql-codegen/field-types"],
      config: {
        // ...
      } satisfies FieldTypesPluginConfig,
    },
  },
};
```

```ts
import { fieldTypes } from "./path/to/field-types";

const cache = new InMemoryCache({ fieldTypes });
```

By default, the generated object includes only the fields that your GraphQL documents use. Set `filterByDocuments` to `false` to include every field in the schema.
