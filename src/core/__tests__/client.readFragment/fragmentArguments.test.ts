import type { TypedDocumentNode } from "@apollo/client";
import {
  ApolloClient,
  ApolloLink,
  enableExperimentalFragmentVariables,
  gql,
} from "@apollo/client";
import { createFragmentRegistry, InMemoryCache } from "@apollo/client/cache";
import type { WithFragmentInfo } from "@apollo/client/testing/internal";
import { dateScalar } from "@apollo/client/testing/internal";
import { fragmentInfoSymbol } from "@apollo/client/utilities/internal";

enableExperimentalFragmentVariables();

function createClient() {
  return new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache().restore({
      "User:1": {
        __typename: "User",
        id: "1",
        avatar: "default.png",
        'avatar({"size":32})': "small.png",
        'avatar({"size":48})': "medium.png",
        'avatar({"size":96})': "large.png",
        'avatar({"size":null})': "null.png",
      },
    }),
  });
}

test("binds fragmentVariables to the fragment arguments of the root fragment", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 32 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "small.png" });

  expect(
    client.readFragment({ fragment, id: "User:1", variables: { size: 96 } })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "default.png" });
});

test("applies fragment argument defaults of the root fragment when fragmentVariables omit them", () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(client.readFragment({ fragment, id: "User:1" })).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "medium.png",
  });

  expect(
    client.readFragment({ fragment, id: "User:1", fragmentVariables: {} })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "medium.png" });

  expect(
    client.readFragment({ fragment, id: "User:1", variables: { size: 96 } })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "medium.png" });
});

test("uses fragmentVariables instead of the fragment argument defaults of the root fragment", () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });
});

test("uses a null fragment variable instead of the fragment argument default of the root fragment", () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: null },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "null.png" });
});

test("reads a field without arguments when the root fragment argument has no value or default", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(client.readFragment({ fragment, id: "User:1" })).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "default.png",
  });
});

test("returns null when the cache has no data for the root fragment argument", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 64 },
    })
  ).toBeNull();
});

test("uses a root fragment argument in @include", () => {
  const fragment = gql`
    fragment UserCard($includeAvatar: Boolean!) on User {
      id
      avatar @include(if: $includeAvatar)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { includeAvatar: true },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "default.png" });

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { includeAvatar: false },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1" });
});

test("passes a root fragment argument through a nested fragment spread", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }

    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: {},
      fragments: { UserAvatar: { variables: { size: 96 } } },
    },
  });
});

test("binds fragmentVariables to the root fragment selected by fragmentName", () => {
  // UserAvatar is first so the root fragment is not the first definition.
  const fragment = gql`
    fragment UserAvatar($avatarSize: Int) on User {
      avatar(size: $avatarSize)
    }

    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(avatarSize: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: {},
      fragments: { UserAvatar: { variables: { avatarSize: 96 } } },
    },
  });

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserAvatar",
      id: "User:1",
      fragmentVariables: { avatarSize: 32 },
    })
  ).toStrictEqualTyped({ __typename: "User", avatar: "small.png" });
});

test("binds a literal fragment argument on a nested spread instead of fragmentVariables", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
      ...UserAvatar(size: 32)
    }

    fragment UserAvatar($size: Int) on User {
      smallAvatar: avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    smallAvatar: "small.png",
    [fragmentInfoSymbol]: {
      operationVariables: {},
      fragments: { UserAvatar: { variables: { size: 32 } } },
    },
  });
});

test("binds fragment arguments of a nested spread when the root fragment declares no variables", () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      ...UserAvatar(size: 96)
    }

    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({ fragment, fragmentName: "UserCard", id: "User:1" })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: {},
      fragments: { UserAvatar: { variables: { size: 96 } } },
    },
  });
});

test("uses variables directly when the root fragment declares no variables", () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({ fragment, id: "User:1", variables: { size: 96 } })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });
});

test("uses variables in a nested fragment that declares no variables when the root fragment declares a variable with the same name", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
      ...UserAvatar
    }

    fragment UserAvatar on User {
      nestedAvatar: avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      variables: { size: 96 },
      fragmentVariables: { size: 32 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "small.png",
    nestedAvatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: { size: 96 },
      fragments: {},
    },
  });
});

test("ignores fragmentVariables that the root fragment does not declare", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = createClient();

  expect(
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 96, theme: "dark" },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });
});

test("serializes custom scalar fragmentVariables bound to root fragment arguments", () => {
  const fragment = gql`
    fragment EventFields($since: Date!) on Event {
      id
      attendees(since: $since)
    }
  `;

  const query = gql`
    query Events($date: Date!) {
      event {
        ...EventFields(since: $date)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache({ scalars: { Date: dateScalar } }),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { date: new Date(2026, 0, 1) },
    data: { event: { __typename: "Event", id: "1", attendees: 10 } },
  });

  expect(
    client.readFragment({
      fragment,
      id: "Event:1",
      fragmentVariables: { since: new Date(2026, 0, 1) },
    })
  ).toStrictEqualTyped({ __typename: "Event", id: "1", attendees: 10 });
});

test("applies custom scalar fragment argument defaults of the root fragment", () => {
  const fragment = gql`
    fragment EventFields($since: Date = "2026-01-01") on Event {
      id
      attendees(since: $since)
    }
  `;

  const query = gql`
    query Events($date: Date!) {
      event {
        ...EventFields(since: $date)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache({ scalars: { Date: dateScalar } }),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { date: new Date(2026, 0, 1) },
    data: { event: { __typename: "Event", id: "1", attendees: 10 } },
  });

  expect(client.readFragment({ fragment, id: "Event:1" })).toStrictEqualTyped({
    __typename: "Event",
    id: "1",
    attendees: 10,
  });
});

test("passes a root fragment argument through a nested fragment spread from the fragment registry", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache({
      fragments: createFragmentRegistry(gql`
        fragment UserAvatar($size: Int) on User {
          avatar(size: $size)
        }
      `),
    }).restore({
      "User:1": {
        __typename: "User",
        id: "1",
        'avatar({"size":32})': "small.png",
        'avatar({"size":96})': "large.png",
      },
    }),
  });

  expect(
    client.readFragment({
      fragment,
      fragmentName: "UserCard",
      id: "User:1",
      fragmentVariables: { size: 96 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large.png",
    [fragmentInfoSymbol]: {
      operationVariables: {},
      fragments: { UserAvatar: { variables: { size: 96 } } },
    },
  });
});

test("binds fragment arguments from a query result passed to from", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: { __typename: "User"; id: string; avatar: string };
    }>,
    Record<string, never>
  > = gql`
    query Example {
      user {
        id
        ...UserCard(size: 96)
      }
    }

    ${fragment}
  `;

  const client = createClient();

  client.writeQuery({
    query,
    data: { user: { __typename: "User", id: "1", avatar: "large.png" } },
  });

  const data = client.readQuery({ query });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserCard: { variables: { size: 96 } } },
      },
    },
  });

  expect(
    client.readFragment({ fragment, from: data!.user })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "large.png" });
});

test("uses explicit fragmentVariables instead of the fragment info of a query result passed to from", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: { __typename: "User"; id: string; avatar: string };
    }>,
    Record<string, never>
  > = gql`
    query Example {
      user {
        id
        ...UserCard(size: 96)
      }
    }

    ${fragment}
  `;

  const client = createClient();

  client.writeQuery({
    query,
    data: { user: { __typename: "User", id: "1", avatar: "large.png" } },
  });

  const data = client.readQuery({ query });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserCard: { variables: { size: 96 } } },
      },
    },
  });

  expect(
    client.readFragment({
      fragment,
      from: data!.user,
      fragmentVariables: { size: 32 },
    })
  ).toStrictEqualTyped({ __typename: "User", id: "1", avatar: "small.png" });
});

test("reads operation variables of a nested fragment shadowed by a parent fragment argument from a query result passed to from", () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: {
        __typename: "User";
        id: string;
        fooValue: number;
        value: number;
      };
    }>,
    { x: number }
  > = gql`
    query Example($x: Int) {
      user {
        id
        ...Foo(x: 1)
      }
    }

    ${fooFragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  const data = client.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 1 } } },
      },
    },
  });

  expect(
    client.readFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 1,
    value: 99,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });
});

test("uses explicit variables with the fragment info of a query result passed to from", () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: {
        __typename: "User";
        id: string;
        fooValue: number;
        value: number;
      };
    }>,
    { x: number }
  > = gql`
    query Example($x: Int) {
      user {
        id
        ...Foo(x: 1)
      }
    }

    ${fooFragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  client.writeQuery({
    query,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 55 },
    },
  });

  const data = client.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 1 } } },
      },
    },
  });

  expect(
    client.readFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 1,
    value: 55,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });
});

test("uses explicit fragmentVariables with the operation variables of a query result passed to from", () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: {
        __typename: "User";
        id: string;
        fooValue: number;
        value: number;
      };
    }>,
    { x: number }
  > = gql`
    query Example($x: Int) {
      user {
        id
        ...Foo(x: 1)
      }
    }

    ${fooFragment}
  `;

  const otherQuery = gql`
    query Other($x: Int) {
      user {
        id
        ...Foo(x: 2)
      }
    }

    ${fooFragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  client.writeQuery({
    query: otherQuery,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 22, value: 99 },
    },
  });

  const data = client.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 1 } } },
      },
    },
  });

  expect(
    client.readFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      fragmentVariables: { x: 2 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 22,
    value: 99,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });
});

test("uses explicit variables and fragmentVariables instead of the fragment info of a query result passed to from", () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      user: {
        __typename: "User";
        id: string;
        fooValue: number;
        value: number;
      };
    }>,
    { x: number }
  > = gql`
    query Example($x: Int) {
      user {
        id
        ...Foo(x: 1)
      }
    }

    ${fooFragment}
  `;

  const otherQuery = gql`
    query Other($x: Int) {
      user {
        id
        ...Foo(x: 2)
      }
    }

    ${fooFragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  client.writeQuery({
    query: otherQuery,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 22, value: 55 },
    },
  });

  const data = client.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 1 } } },
      },
    },
  });

  expect(
    client.readFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
      fragmentVariables: { x: 2 },
    })
  ).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 22,
    value: 55,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });
});
