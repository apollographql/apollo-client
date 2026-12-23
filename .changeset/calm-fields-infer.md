---
"@apollo/client": minor
---

Add a `fieldTypes` option to `InMemoryCache` that maps the fields of each object type to the object type they return. When an object without a `__typename` is written to the cache, such as in a mock, `optimisticResponse` or `writeQuery` call, its `__typename` is inferred from the field that returned it.

```ts
new InMemoryCache({
  fieldTypes: {
    Query: { person: "Person" },
    Person: { homeworld: "Planet" },
  },
});
```

The type of an object written with `writeFragment` is inferred from the type condition of the fragment.

A `__typename` that is included in the data always takes precedence. Fields that return an interface or union type can't be inferred, so objects returned by those fields still need to include their `__typename`. The same applies to data written with a fragment on an interface or union type.
