import {
  ApolloClient,
  ApolloLink,
  enableExperimentalFragmentVariables,
  gql,
} from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { spyOnConsole } from "@apollo/client/testing/internal";
import { fragmentInfoSymbol } from "@apollo/client/utilities/internal";

enableExperimentalFragmentVariables();

test("uses variables in a root fragment that declares variables", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache().restore({
      "User:1": {
        __typename: "User",
        id: "1",
        avatar: "default.png",
        'avatar({"size":96})': "large.png",
      },
    }),
  });

  expect(
    client.readFragment({ fragment, id: "User:1", variables: { size: 96 } })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });
});

test("uses variables in a nested fragment that declares variables", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar
    }

    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache().restore({
      "User:1": {
        __typename: "User",
        id: "1",
        avatar: "default.png",
        'avatar({"size":96})': "large.png",
      },
    }),
  });

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      variables: { size: 96 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: { size: 96 },
      fragments: {},
    },
  });
});

test("warns and ignores fragmentVariables in a root fragment that declares variables", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  using _ = spyOnConsole("warn");

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache().restore({
      "User:1": {
        __typename: "User",
        id: "1",
        avatar: "default.png",
        'avatar({"size":32})': "small.png",
        'avatar({"size":96})': "large.png",
      },
    }),
  });

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 32 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "default.png" });

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      variables: { size: 96 },
      fragmentVariables: { size: 32 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });

  expect(console.warn).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenNthCalledWith(
    1,
    "`fragmentVariables` is ignored for the '%s' fragment because fragment arguments require GraphQL 17. Use `variables` instead.",
    "UserCard"
  );
  expect(console.warn).toHaveBeenNthCalledWith(
    2,
    "`fragmentVariables` is ignored for the '%s' fragment because fragment arguments require GraphQL 17. Use `variables` instead.",
    "UserCard"
  );
});
