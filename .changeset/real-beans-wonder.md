---
"@apollo/client": minor
---

Add a `fragmentVariables` option to all fragment APIs (`useFragment`, `useSuspenseFragment`, `readFragment`, `writeFragment`, `watchFragment`, and `updateFragment`). Use it to provide values for the variables declared by the root fragment.

```ts
import type { TypedFragmentDocumentNode } from "@apollo/client";

const fragment: TypedFragmentDocumentNode<
  UserCardData,
  UserCardFragmentVariables
> = gql`
  fragment UserCard($avatarSize: Int) on User {
    id
    avatar(size: $avatarSize)
  }
`;

useFragment({
  fragment,
  from: { __typename: "User", id: "1" },
  fragmentVariables: { avatarSize: 32 },
});
```

When you pass an object from a query result to `from`, `fragmentVariables` overrides the fragment arguments from that object and `variables` overrides its operation variables. Each option overrides only its own values.

> [!NOTE]
> This changes the behavior of the `variables` option from previous alpha versions when using GraphQL 17. `variables` no longer provides values for the root fragment variables and sets operation variables only. If you use `variables` to provide values for root fragment variables, use `fragmentVariables` instead.
