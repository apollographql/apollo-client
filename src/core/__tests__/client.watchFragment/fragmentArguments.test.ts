import assert from "node:assert";

import { delay, of } from "rxjs";

import type { TypedDocumentNode } from "@apollo/client";
import {
  ApolloClient,
  ApolloLink,
  enableExperimentalFragmentVariables,
  gql,
  NetworkStatus,
} from "@apollo/client";
import { createFragmentRegistry, InMemoryCache } from "@apollo/client/cache";
import { MockLink } from "@apollo/client/testing";
import type { WithFragmentInfo } from "@apollo/client/testing/internal";
import {
  dateScalar,
  ObservableStream,
  withProdMode,
} from "@apollo/client/testing/internal";
import { fragmentInfoSymbol } from "@apollo/client/utilities/internal";

enableExperimentalFragmentVariables();

type MaskedUser = {
  __typename: "User";
  id: string;
};

test("binds fragmentVariables to the fragment arguments of the root fragment", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 96 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  using variablesStream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { size: 96 },
    })
  );

  await expect(variablesStream).toEmitTypedValue({
    data: { __typename: "User", id: "1" },
    dataState: "partial",
    complete: false,
    missing: {
      avatar: "Can't find field 'avatar' on User:1 object",
    },
  });

  await expect(stream).not.toEmitAnything();
  await expect(variablesStream).not.toEmitAnything();
});

test("only emits when the data for its own root fragment arguments changes", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 96 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("watches the same entity with different root fragment arguments", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  using largeStream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 96 },
    })
  );

  using smallStream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
    })
  );

  await expect(largeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(smallStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(smallStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(largeStream).not.toEmitAnything();
  await expect(smallStream).not.toEmitAnything();
});

test("applies fragment argument defaults of the root fragment when fragmentVariables omit them", async () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 48 },
    data: { __typename: "User", id: "1", avatar: "medium.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "medium.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("emits partial data until data for the root fragment arguments is written", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1" },
    dataState: "partial",
    complete: false,
    missing: {
      avatar: "Can't find field 'avatar' on User:1 object",
    },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("passes a root fragment argument through a nested fragment spread", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }

    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentName: "UserCard",
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      fragmentName: "UserCard",
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 96 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentName: "UserAvatar",
    id: "User:1",
    fragmentVariables: { size: 96 },
    data: { __typename: "User", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      avatar: "large-updated.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds root fragment arguments for each item when from is an array", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "user-1-large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "2", avatar: "user-2-large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "2", avatar: "user-2-small.png" },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: [
        { __typename: "User", id: "1" },
        { __typename: "User", id: "2" },
      ],
      fragmentVariables: { size: 96 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "user-1-large.png" },
      { __typename: "User", id: "2", avatar: "user-2-large.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "2", avatar: "user-2-small-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "2", avatar: "user-2-large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "user-1-large.png" },
      { __typename: "User", id: "2", avatar: "user-2-large-updated.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("masks nested fragment spreads with arguments when data masking is enabled", async () => {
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

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentName: "UserCard",
    id: "User:1",
    fragmentVariables: { size: 96 },
    data: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      smallAvatar: "small.png",
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      fragmentName: "UserCard",
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 96 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 32 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentName: "UserAvatar",
    id: "User:1",
    fragmentVariables: { size: 32 },
    data: { __typename: "User", smallAvatar: "small-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentName: "UserCard",
    id: "User:1",
    fragmentVariables: { size: 96 },
    data: {
      __typename: "User",
      id: "1",
      avatar: "large-updated.png",
      smallAvatar: "small-updated.png",
    },
  });

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      avatar: "large-updated.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 32 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments from a query result passed to from without data masking", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        avatar: string;
      };
    }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: false,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        avatar: "large.png",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments set from operation variables from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { avatarSize: number }
  > = gql`
    query Team($avatarSize: Int) {
      lead {
        id
        ...UserCard(size: $avatarSize)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { avatarSize: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { avatarSize: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 96 },
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables used by a fragment from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { size: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("applies fragment argument defaults instead of operation variables with the same name from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        largeAvatar: string;
      };
    }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        largeAvatar: avatar(size: $size)
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              largeAvatar: "large.png",
              avatar: "medium.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { size: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        largeAvatar: "large.png",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: { UserCard: { variables: { size: 48 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "medium.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("does not bind operation variables to unset fragment arguments with the same name from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        largeAvatar: string;
      };
    }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        largeAvatar: avatar(size: $size)
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              largeAvatar: "large.png",
              avatar: "default.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { size: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        largeAvatar: "large.png",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {
            UserCard: { variables: {} },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  expect(client.extract()).toStrictEqualTyped({
    ROOT_QUERY: {
      __typename: "Query",
      lead: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":96})': "large.png",
      avatar: "default.png",
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "default.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments for each item from query results passed to from as an array", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
        }
        member {
          id
          ...UserCard(size: 32)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
            member: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
      member: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: [data.lead, data.member] })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "large.png" },
      { __typename: "User", id: "1", avatar: "small.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 48 },
    data: { __typename: "User", id: "1", avatar: "medium.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "large.png" },
      { __typename: "User", id: "1", avatar: "small-updated.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments for each list item from a query result passed to from as an array", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ members: MaskedUser[] }>,
    Record<string, never>
  > = gql`
      query Team {
        members {
          id
          ...UserCard(size: 32)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            members: [
              { __typename: "User", id: "1", avatar: "user-1-small.png" },
              { __typename: "User", id: "2", avatar: "user-2-small.png" },
            ],
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      members: [
        {
          __typename: "User",
          id: "1",
          [fragmentInfoSymbol]: {
            operationVariables: {},
            fragments: { UserCard: { variables: { size: 32 } } },
          },
        },
        {
          __typename: "User",
          id: "2",
          [fragmentInfoSymbol]: {
            operationVariables: {},
            fragments: { UserCard: { variables: { size: 32 } } },
          },
        },
      ],
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.members })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "user-1-small.png" },
      { __typename: "User", id: "2", avatar: "user-2-small.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a nested fragment from a fragment result passed to from", async () => {
  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<WithFragmentInfo<MaskedUser>> = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }

    ${avatarFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
    }

    ${cardFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: queryData.lead,
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");
  const cardData = cardResult.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: avatarFragment, from: cardData })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a nested fragment from a fragment result passed to from in production", async () => {
  using _ = withProdMode();

  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<WithFragmentInfo<MaskedUser>> = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }

    ${avatarFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
    }

    ${cardFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: queryData.lead,
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");
  const cardData = cardResult.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: avatarFragment, from: cardData })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a nested fragment from a fragment result passed to from without data masking", async () => {
  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<
    WithFragmentInfo<{
      __typename: "User";
      id: string;
      avatar: string;
    }>
  > = gql`
      fragment UserCard($size: Int) on User {
        id
        ...UserAvatar(size: $size)
      }

      ${avatarFragment}
    `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        avatar: string;
      };
    }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
        }
      }

      ${cardFragment}
    `;

  const client = new ApolloClient({
    dataMasking: false,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        avatar: "large.png",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserAvatar: { variables: { size: 96 } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: queryData.lead,
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      avatar: "large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");
  const cardData = cardResult.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: avatarFragment, from: cardData })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables of a nested fragment shadowed by a parent fragment argument from a query result passed to from", async () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment: TypedDocumentNode<
    WithFragmentInfo<{
      __typename: "User";
      id: string;
      fooValue: number;
      value: number;
    }>
  > = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar @unmask
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ user: MaskedUser }>,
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
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { x: 99 } },
        result: {
          data: {
            user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { x: 99 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      user: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: { Foo: { variables: { x: 1 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: queryData.user,
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables of a masked nested fragment shadowed by a parent fragment argument from a fragment result passed to from", async () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment: TypedDocumentNode<
    WithFragmentInfo<{
      __typename: "User";
      id: string;
      fooValue: number;
    }>
  > = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ user: MaskedUser }>,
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
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { x: 99 } },
        result: {
          data: {
            user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { x: 99 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      user: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: { Foo: { variables: { x: 1 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using fooStream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: queryData.user,
    })
  );

  const fooResult = await fooStream.takeNext();

  expect(fooResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(fooResult.dataState === "complete");
  const fooData = fooResult.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: barFragment, from: fooData })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", value: 99 },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds new fragment arguments from a query result after refetch with new variables", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { avatarSize: number }
  > = gql`
      query Team($avatarSize: Int) {
        lead {
          id
          ...UserCard(size: $avatarSize)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { avatarSize: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
      {
        request: { query, variables: { avatarSize: 32 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const observable = client.watchQuery({
    query,
    variables: { avatarSize: 96 },
  });
  using queryStream = new ObservableStream(observable);

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const largeResult = await queryStream.takeNext();

  expect(largeResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 96 },
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(largeResult.dataState === "complete");
  const largeData = largeResult.data;

  using largeStream = new ObservableStream(
    client.watchFragment({ fragment, from: largeData.lead })
  );

  await expect(largeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(
    observable.refetch({ avatarSize: 32 })
  ).resolves.toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.refetch,
    partial: true,
  });

  const smallResult = await queryStream.takeNext();

  expect(smallResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(smallResult.dataState === "complete");
  const smallData = smallResult.data;

  using smallStream = new ObservableStream(
    client.watchFragment({ fragment, from: smallData.lead })
  );

  await expect(smallStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(largeStream).not.toEmitAnything();
  await expect(smallStream).not.toEmitAnything();
});

test("binds new fragment arguments from a query result after setVariables", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { avatarSize: number }
  > = gql`
      query Team($avatarSize: Int) {
        lead {
          id
          ...UserCard(size: $avatarSize)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { avatarSize: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
      {
        request: { query, variables: { avatarSize: 32 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const observable = client.watchQuery({
    query,
    variables: { avatarSize: 96 },
  });
  using queryStream = new ObservableStream(observable);

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const largeResult = await queryStream.takeNext();

  expect(largeResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 96 },
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(largeResult.dataState === "complete");
  const largeData = largeResult.data;

  using largeStream = new ObservableStream(
    client.watchFragment({ fragment, from: largeData.lead })
  );

  await expect(largeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(
    observable.setVariables({ avatarSize: 32 })
  ).resolves.toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.setVariables,
    partial: true,
  });

  const smallResult = await queryStream.takeNext();

  expect(smallResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(smallResult.dataState === "complete");
  const smallData = smallResult.data;

  using smallStream = new ObservableStream(
    client.watchFragment({ fragment, from: smallData.lead })
  );

  await expect(smallStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(largeStream).not.toEmitAnything();
  await expect(smallStream).not.toEmitAnything();
});

test("binds new fragment arguments from a query result after reobserve with new variables", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { avatarSize: number }
  > = gql`
      query Team($avatarSize: Int) {
        lead {
          id
          ...UserCard(size: $avatarSize)
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { avatarSize: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
      {
        request: { query, variables: { avatarSize: 32 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const observable = client.watchQuery({
    query,
    variables: { avatarSize: 96 },
  });
  using queryStream = new ObservableStream(observable);

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const largeResult = await queryStream.takeNext();

  expect(largeResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 96 },
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(largeResult.dataState === "complete");
  const largeData = largeResult.data;

  using largeStream = new ObservableStream(
    client.watchFragment({ fragment, from: largeData.lead })
  );

  await expect(largeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(
    observable.reobserve({ variables: { avatarSize: 32 } })
  ).resolves.toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.setVariables,
    partial: true,
  });

  const smallResult = await queryStream.takeNext();

  expect(smallResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 32 },
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(smallResult.dataState === "complete");
  const smallData = smallResult.data;

  using smallStream = new ObservableStream(
    client.watchFragment({ fragment, from: smallData.lead })
  );

  await expect(smallStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(largeStream).not.toEmitAnything();
  await expect(smallStream).not.toEmitAnything();
});

test("binds fragment arguments for each sibling fragment from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($size: Int) on User {
      id
      badge(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
          ...UserBadge(size: 32)
        }
      }

      ${cardFragment}
      ${badgeFragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "large.png",
              badge: "small-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { size: 32 } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "small-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments for each sibling fragment with different fragment variables from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($color: String) on User {
      id
      badge(color: $color)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { badgeColor: string }
  > = gql`
      query Team($badgeColor: String) {
        lead {
          id
          ...UserCard(size: 96)
          ...UserBadge(color: $badgeColor)
        }
      }

      ${cardFragment}
      ${badgeFragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { badgeColor: "gold" } },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "large.png",
              badge: "gold-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { badgeColor: "gold" } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { badgeColor: "gold" },
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { color: "gold" } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "gold-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments for each sibling fragment with different fragment variables from a query result passed to from without data masking", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($color: String) on User {
      id
      badge(color: $color)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        avatar: string;
        badge: string;
      };
    }>,
    { badgeColor: string }
  > = gql`
      query Team($badgeColor: String) {
        lead {
          id
          ...UserCard(size: 96)
          ...UserBadge(color: $badgeColor)
        }
      }

      ${cardFragment}
      ${badgeFragment}
    `;

  const client = new ApolloClient({
    dataMasking: false,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { badgeColor: "gold" } },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "large.png",
              badge: "gold-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { badgeColor: "gold" } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        avatar: "large.png",
        badge: "gold-badge.png",
        [fragmentInfoSymbol]: {
          operationVariables: { badgeColor: "gold" },
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { color: "gold" } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "gold-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds operation variables for a fragment with a sibling fragment argument of the same name from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge on User {
      id
      badge(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { size: number }
  > = gql`
        query Team($size: Int) {
          lead {
            id
            ...UserCard(size: 96)
            ...UserBadge
          }
        }

        ${cardFragment}
        ${badgeFragment}
      `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 32 } },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "large.png",
              badge: "small-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { size: 32 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 32 },
          fragments: {
            UserCard: { variables: { size: 96 } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "small-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments for sibling fragments of a nested fragment from a fragment result passed to from", async () => {
  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($size: Int) on User {
      badge(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<WithFragmentInfo<MaskedUser>> = gql`
    fragment UserCard on User {
      id
      ...UserAvatar(size: 96)
      ...UserBadge(size: 32)
    }

    ${avatarFragment}
    ${badgeFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard
      }
    }

    ${cardFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "large.png",
              badge: "small-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: { lead: { __typename: "User", id: "1" } },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: queryData.lead,
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: {
          UserAvatar: { variables: { size: 96 } },
          UserBadge: { variables: { size: 32 } },
        },
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");
  const cardData = cardResult.data;

  using avatarStream = new ObservableStream(
    client.watchFragment({ fragment: avatarFragment, from: cardData })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: cardData })
  );

  await expect(avatarStream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", badge: "small-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(avatarStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments for the same fragment at different depths from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        bestFriend: MaskedUser;
      };
    }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ...UserCard(size: 96)
          bestFriend {
            id
            ...UserCard(size: 32)
          }
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              avatar: "user-1-large.png",
              bestFriend: {
                __typename: "User",
                id: "2",
                avatar: "user-2-small.png",
              },
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        bestFriend: {
          __typename: "User",
          id: "2",
          [fragmentInfoSymbol]: {
            operationVariables: {},
            fragments: { UserCard: { variables: { size: 32 } } },
          },
        },
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using leadStream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  using bestFriendStream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead.bestFriend })
  );

  await expect(leadStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "user-1-large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(bestFriendStream).toEmitTypedValue({
    data: { __typename: "User", id: "2", avatar: "user-2-small.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(leadStream).not.toEmitAnything();
  await expect(bestFriendStream).not.toEmitAnything();
});

test("binds fragment arguments of a fragment spread inside an inline fragment from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          id
          ... on User {
            ...UserCard(size: 96)
          }
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of an unmasked fragment from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        avatar: string;
      };
    }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96) @unmask
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        avatar: "large.png",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments passed through an unmasked fragment from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const detailsFragment = gql`
    fragment UserDetails($size: Int) on User {
      id
      name
      ...UserCard(size: $size)
    }

    ${cardFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        name: string;
      };
    }>,
    Record<string, never>
  > = gql`
      query Team {
        lead {
          ...UserDetails(size: 96) @unmask
        }
      }

      ${detailsFragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              name: "Alice",
              avatar: "large.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        name: "Alice",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserDetails: { variables: { size: 96 } },
            UserCard: { variables: { size: 96 } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds input object fragment arguments that contain operation variables from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($options: AvatarOptions) on User {
      id
      avatar(options: $options)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { avatarSize: number }
  > = gql`
      query Team($avatarSize: Int) {
        lead {
          id
          ...UserCard(options: { size: $avatarSize, format: "png" })
        }
      }

      ${fragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { avatarSize: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { avatarSize: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { avatarSize: 96 },
          fragments: {
            UserCard: {
              variables: {
                options: { size: 96, format: "png" },
              },
            },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a sibling fragment and a fragment nested in an unmasked fragment from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($color: String) on User {
      id
      badge(color: $color)
    }
  `;

  const detailsFragment = gql`
    fragment UserDetails($size: Int) on User {
      id
      name
      ...UserCard(size: $size)
    }

    ${cardFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        name: string;
      };
    }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserDetails(size: 96) @unmask
        ...UserBadge(color: "gold")
      }
    }

    ${detailsFragment}
    ${badgeFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              name: "Alice",
              avatar: "large.png",
              badge: "gold-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        name: "Alice",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserDetails: { variables: { size: 96 } },
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { color: "gold" } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "gold-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments of fragments nested in sibling unmasked fragments from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($color: String) on User {
      id
      badge(color: $color)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        name: string;
        email: string;
      };
    }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserDetails @unmask
        ...UserContact @unmask
      }
    }

    fragment UserDetails on User {
      name
      ...UserCard(size: 96)
    }

    fragment UserContact on User {
      email
      ...UserBadge(color: "gold")
    }

    ${cardFragment}
    ${badgeFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              name: "Alice",
              email: "alice@example.com",
              avatar: "large.png",
              badge: "gold-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        name: "Alice",
        email: "alice@example.com",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { color: "gold" } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "gold-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments of fragments nested in sibling fragments from a query result passed to from without data masking", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const badgeFragment = gql`
    fragment UserBadge($color: String) on User {
      id
      badge(color: $color)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: {
        __typename: "User";
        id: string;
        name: string;
        email: string;
        avatar: string;
        badge: string;
      };
    }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserDetails
        ...UserContact
      }
    }

    fragment UserDetails on User {
      name
      ...UserCard(size: 96)
    }

    fragment UserContact on User {
      email
      ...UserBadge(color: "gold")
    }

    ${cardFragment}
    ${badgeFragment}
  `;

  const client = new ApolloClient({
    dataMasking: false,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: {
              __typename: "User",
              id: "1",
              name: "Alice",
              email: "alice@example.com",
              avatar: "large.png",
              badge: "gold-badge.png",
            },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        name: "Alice",
        email: "alice@example.com",
        avatar: "large.png",
        badge: "gold-badge.png",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: {
            UserCard: { variables: { size: 96 } },
            UserBadge: { variables: { color: "gold" } },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using cardStream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  using badgeStream = new ObservableStream(
    client.watchFragment({ fragment: badgeFragment, from: data.lead })
  );

  await expect(cardStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(badgeStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", badge: "gold-badge.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(cardStream).not.toEmitAnything();
  await expect(badgeStream).not.toEmitAnything();
});

test("binds fragment arguments passed through an unmasked fragment spread on the root query from a query result passed to from", async () => {
  const cardFragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      __typename: "Query";
      lead: MaskedUser;
    }>,
    Record<string, never>
  > = gql`
      query Team {
        ...TeamFields(size: 96) @unmask
      }

      fragment TeamFields($size: Int) on Query {
        lead {
          id
          ...UserCard(size: $size)
        }
      }

      ${cardFragment}
    `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
          },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      __typename: "Query",
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { TeamFields: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: cardFragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds custom scalar fragment arguments from a query result passed to from", async () => {
  const fragment = gql`
    fragment EventFields($since: Date!) on Event {
      id
      attendees(since: $since)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ event: { __typename: "Event"; id: string } }>,
    { date: Date }
  > = gql`
    query Events($date: Date!) {
      event {
        id
        ...EventFields(since: $date)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache({ scalars: { Date: dateScalar } }),
    link: new MockLink([
      {
        request: { query, variables: { date: "2026-01-01" } },
        result: {
          data: { event: { __typename: "Event", id: "1", attendees: 10 } },
        },
      },
    ]),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { date: new Date(2026, 0, 1) } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      event: {
        __typename: "Event",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { date: "2026-01-01" },
          fragments: {
            EventFields: {
              variables: { since: "2026-01-01" },
            },
          },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: result.data.event })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "Event", id: "1", attendees: 10 },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("serializes custom scalar fragmentVariables bound to root fragment arguments", async () => {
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

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "Event", id: "1" },
      fragmentVariables: { since: new Date(2026, 0, 1) },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "Event", id: "1", attendees: 10 },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments for fragments from the fragment registry from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
    }
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache({ fragments: createFragmentRegistry(fragment) }),
    link: new ApolloLink(() => {
      return of({
        data: {
          lead: { __typename: "User", id: "1", avatar: "large.png" },
        },
      }).pipe(delay(20));
    }),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a nested fragment from the fragment registry from a fragment result passed to from", async () => {
  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<WithFragmentInfo<MaskedUser>> = gql`
    fragment UserCard on User {
      id
      ...UserAvatar(size: 96)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard
      }
    }

    ${cardFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache({
      fragments: createFragmentRegistry(avatarFragment),
    }),
    link: new ApolloLink(() => {
      return of({
        data: {
          lead: { __typename: "User", id: "1", avatar: "large.png" },
        },
      }).pipe(delay(20));
    }),
  });

  using queryStream = new ObservableStream(client.watchQuery({ query }));

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const queryResult = await queryStream.takeNext();

  expect(queryResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(queryResult.dataState === "complete");
  const queryData = queryResult.data;

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: queryData.lead,
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: {
      __typename: "User",
      id: "1",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserAvatar: { variables: { size: 96 } } },
      },
    },
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");
  const cardData = cardResult.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment: avatarFragment, from: cardData })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment: avatarFragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment: avatarFragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables used by a fragment from the fragment registry from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        ...UserCard
      }
    }
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache({ fragments: createFragmentRegistry(fragment) }),
    link: new ApolloLink(() => {
      return of({
        data: {
          lead: { __typename: "User", id: "1", avatar: "large.png" },
        },
      }).pipe(delay(20));
    }),
  });

  using queryStream = new ObservableStream(
    client.watchQuery({ query, variables: { size: 96 } })
  );

  await expect(queryStream).toEmitTypedValue({
    data: undefined,
    dataState: "empty",
    loading: true,
    networkStatus: NetworkStatus.loading,
    partial: true,
  });

  const result = await queryStream.takeNext();

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
    },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  assert(result.dataState === "complete");
  const data = result.data;

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: data.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    variables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    variables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables used by a fragment for each item from query results passed to from as an array", async () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        ...UserCard
      }
      member {
        id
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "lead.png" },
            member: { __typename: "User", id: "2", avatar: "member.png" },
          },
        },
      },
    ]),
  });

  const result = await client.query({ query, variables: { size: 96 } });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
      member: {
        __typename: "User",
        id: "2",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: [result.data!.lead, result.data!.member],
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "lead.png" },
      { __typename: "User", id: "2", avatar: "member.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds operation variables of a nested fragment shadowed by a parent fragment argument for each item from query results passed to from as an array", async () => {
  const barFragment = gql`
    fragment Bar on User {
      value(x: $x)
    }
  `;

  const fooFragment: TypedDocumentNode<
    WithFragmentInfo<{
      __typename: "User";
      id: string;
      fooValue: number;
      value: number;
    }>
  > = gql`
    fragment Foo($x: Int!) on User {
      id
      fooValue: value(x: $x)
      ...Bar @unmask
    }

    ${barFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    { x: number }
  > = gql`
    query Team($x: Int) {
      lead {
        id
        ...Foo(x: 1)
      }
      member {
        id
        ...Foo(x: 2)
      }
    }

    ${fooFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { x: 99 } },
        result: {
          data: {
            lead: { __typename: "User", id: "1", fooValue: 1, value: 99 },
            member: { __typename: "User", id: "2", fooValue: 2, value: 99 },
          },
        },
      },
    ]),
  });

  const result = await client.query({ query, variables: { x: 99 } });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: { Foo: { variables: { x: 1 } } },
        },
      },
      member: {
        __typename: "User",
        id: "2",
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: { Foo: { variables: { x: 2 } } },
        },
      },
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: [result.data!.lead, result.data!.member],
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 99,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 2,
        value: 99,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment: fooFragment,
    fragmentName: "Foo",
    variables: { x: 5 },
    fragmentVariables: { x: 3 },
    data: { __typename: "User", id: "1", fooValue: 3, value: 5 },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment: fooFragment,
    fragmentName: "Foo",
    variables: { x: 99 },
    fragmentVariables: { x: 2 },
    data: { __typename: "User", id: "2", fooValue: 20, value: 100 },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 99,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 20,
        value: 100,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds the operation variables of each item from query results with different operation variables passed to from as an array", async () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "large.png" } },
        },
      },
      {
        request: { query, variables: { size: 32 } },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "small.png" } },
        },
      },
    ]),
  });

  const largeResult = await client.query({ query, variables: { size: 96 } });

  expect(largeResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
    },
  });

  const smallResult = await client.query({ query, variables: { size: 32 } });

  expect(smallResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 32 },
          fragments: {},
        },
      },
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: [largeResult.data!.lead, smallResult.data!.lead],
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "large.png" },
      { __typename: "User", id: "1", avatar: "small.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    variables: { size: 48 },
    data: { __typename: "User", id: "1", avatar: "medium.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    variables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "large.png" },
      { __typename: "User", id: "1", avatar: "small-updated.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds the fragment arguments and operation variables of each item from query results with different fragment arguments and operation variables passed to from as an array", async () => {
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

  type User = {
    __typename: "User";
    id: string;
    fooValue: number;
    value: number;
  };

  const leadQuery: TypedDocumentNode<
    WithFragmentInfo<{ lead: User }>,
    { x: number }
  > = gql`
    query Lead($x: Int) {
      lead {
        id
        ...Foo(x: 1)
      }
    }

    ${fooFragment}
  `;

  const memberQuery: TypedDocumentNode<
    WithFragmentInfo<{ member: User }>,
    { x: number }
  > = gql`
    query Member($x: Int) {
      member {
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
    query: leadQuery,
    variables: { x: 99 },
    data: { lead: { __typename: "User", id: "1", fooValue: 1, value: 99 } },
  });

  client.writeQuery({
    query: memberQuery,
    variables: { x: 5 },
    data: { member: { __typename: "User", id: "2", fooValue: 2, value: 5 } },
  });

  const leadData = client.readQuery({ query: leadQuery, variables: { x: 99 } });

  expect(leadData).toStrictEqualTyped({
    lead: {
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
  assert(leadData);

  const memberData = client.readQuery({
    query: memberQuery,
    variables: { x: 5 },
  });

  expect(memberData).toStrictEqualTyped({
    member: {
      __typename: "User",
      id: "2",
      fooValue: 2,
      value: 5,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 5 },
        fragments: { Foo: { variables: { x: 2 } } },
      },
    },
  });
  assert(memberData);

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: [leadData.lead, memberData.member],
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 99,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 2,
        value: 5,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeQuery({
    query: leadQuery,
    variables: { x: 5 },
    data: { lead: { __typename: "User", id: "1", fooValue: 1, value: 55 } },
  });

  client.writeQuery({
    query: memberQuery,
    variables: { x: 99 },
    data: { member: { __typename: "User", id: "2", fooValue: 2, value: 100 } },
  });

  await expect(stream).not.toEmitAnything();

  client.writeQuery({
    query: memberQuery,
    variables: { x: 5 },
    data: { member: { __typename: "User", id: "2", fooValue: 2, value: 6 } },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 99,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 99 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 2,
        value: 6,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds fragment arguments of a nested fragment for each item from fragment results passed to from as an array", async () => {
  const avatarFragment = gql`
    fragment UserAvatar($size: Int) on User {
      avatar(size: $size)
    }
  `;

  const cardFragment: TypedDocumentNode<WithFragmentInfo<MaskedUser>> = gql`
    fragment UserCard($size: Int) on User {
      id
      ...UserAvatar(size: $size)
    }

    ${avatarFragment}
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
      member {
        id
        ...UserCard(size: 32)
      }
    }

    ${cardFragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
            member: { __typename: "User", id: "2", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
      member: {
        __typename: "User",
        id: "2",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  using cardStream = new ObservableStream(
    client.watchFragment({
      fragment: cardFragment,
      fragmentName: "UserCard",
      from: [result.data!.lead, result.data!.member],
    })
  );

  const cardResult = await cardStream.takeNext();

  expect(cardResult).toStrictEqualTyped({
    data: [
      {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserAvatar: { variables: { size: 96 } } },
        },
      },
      {
        __typename: "User",
        id: "2",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserAvatar: { variables: { size: 32 } } },
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });
  assert(cardResult.dataState === "complete");

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: avatarFragment,
      from: cardResult.data,
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", avatar: "large.png" },
      { __typename: "User", avatar: "small.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("binds different fragment arguments for the same entity from separate query results passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
      member {
        id
        ...UserCard(size: 32)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
            member: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
      member: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  using leadStream = new ObservableStream(
    client.watchFragment({ fragment, from: result.data!.lead })
  );
  using memberStream = new ObservableStream(
    client.watchFragment({ fragment, from: result.data!.member })
  );

  await expect(leadStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });
  await expect(memberStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(memberStream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
    dataState: "complete",
    complete: true,
  });
  await expect(leadStream).not.toEmitAnything();
  await expect(memberStream).not.toEmitAnything();
});

test("returns data for fragment arguments from a query result passed to from with getCurrentResult before subscribing", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "large.png" } },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
  });

  const observable = client.watchFragment({
    fragment,
    from: result.data!.lead,
  });

  expect(observable.getCurrentResult()).toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });
});

test("emits when data selected with a root fragment argument used in @include changes from a query result passed to from", async () => {
  const fragment = gql`
    fragment UserCard($showName: Boolean!) on User {
      id
      name @include(if: $showName)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(showName: true)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: { lead: { __typename: "User", id: "1", name: "Alice" } },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { showName: true } } },
        },
      },
    },
  });

  using stream = new ObservableStream(
    client.watchFragment({ fragment, from: result.data!.lead })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", name: "Alice" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { showName: true },
    data: { __typename: "User", id: "1", name: "Alice (updated)" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", name: "Alice (updated)" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("returns the same observable for query results with the same fragment info passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "large.png" } },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
    },
  });

  const observable = client.watchFragment({
    fragment,
    from: result.data!.lead,
  });

  expect(
    client.watchFragment({ fragment, from: { ...result.data!.lead } })
  ).toBe(observable);
});

test("returns a different observable for query results with different root fragment arguments for the same entity passed to from", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser; member: MaskedUser }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
      member {
        id
        ...UserCard(size: 32)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query },
        result: {
          data: {
            lead: { __typename: "User", id: "1", avatar: "large.png" },
            member: { __typename: "User", id: "1", avatar: "small.png" },
          },
        },
      },
    ]),
  });

  const result = await client.query({ query });

  expect(result).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 96 } } },
        },
      },
      member: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: {},
          fragments: { UserCard: { variables: { size: 32 } } },
        },
      },
    },
  });

  expect(
    client.watchFragment({ fragment, from: result.data!.member })
  ).not.toBe(client.watchFragment({ fragment, from: result.data!.lead }));
});

test("returns a different observable for query results with different operation variables for the same entity passed to from", async () => {
  const fragment = gql`
    fragment UserCard on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: MaskedUser }>,
    { size: number }
  > = gql`
    query Team($size: Int) {
      lead {
        id
        ...UserCard
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: new MockLink([
      {
        request: { query, variables: { size: 96 } },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "large.png" } },
        },
      },
      {
        request: { query, variables: { size: 32 } },
        result: {
          data: { lead: { __typename: "User", id: "1", avatar: "small.png" } },
        },
      },
    ]),
  });

  const largeResult = await client.query({ query, variables: { size: 96 } });

  expect(largeResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 96 },
          fragments: {},
        },
      },
    },
  });

  const smallResult = await client.query({ query, variables: { size: 32 } });

  expect(smallResult).toStrictEqualTyped({
    data: {
      lead: {
        __typename: "User",
        id: "1",
        [fragmentInfoSymbol]: {
          operationVariables: { size: 32 },
          fragments: {},
        },
      },
    },
  });

  expect(
    client.watchFragment({ fragment, from: smallResult.data!.lead })
  ).not.toBe(client.watchFragment({ fragment, from: largeResult.data!.lead }));
});

test("uses explicit fragmentVariables instead of the fragment info of a query result passed to from", async () => {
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

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    data: { user: { __typename: "User", id: "1", avatar: "large.png" } },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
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

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: data!.user,
      fragmentVariables: { size: 32 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("uses explicit variables with the fragment info of a query result passed to from", async () => {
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
    query: query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  client.writeQuery({
    query: query,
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

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 55,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 5 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  client.writeQuery({
    query: query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 100 },
    },
  });

  await expect(stream).not.toEmitAnything();

  client.writeQuery({
    query: query,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 56 },
    },
  });

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 56,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 5 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("uses explicit fragmentVariables with the operation variables of a query result passed to from", async () => {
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
    query: query,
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

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      fragmentVariables: { x: 2 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 22,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  client.writeQuery({
    query: query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 10, value: 99 },
    },
  });

  await expect(stream).not.toEmitAnything();

  client.writeQuery({
    query: otherQuery,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 23, value: 99 },
    },
  });

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 23,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("uses explicit variables and fragmentVariables instead of the fragment info of a query result passed to from", async () => {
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
    query: query,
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

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
      fragmentVariables: { x: 2 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 22,
      value: 55,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 5 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  client.writeQuery({
    query: query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 10, value: 100 },
    },
  });

  await expect(stream).not.toEmitAnything();

  client.writeQuery({
    query: otherQuery,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 23, value: 56 },
    },
  });

  await expect(stream).toEmitTypedValue({
    data: {
      __typename: "User",
      id: "1",
      fooValue: 23,
      value: 56,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 5 },
        fragments: {},
      },
    },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("uses explicit fragmentVariables instead of the fragment info of each item from query results passed to from as an array", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const query: TypedDocumentNode<
    WithFragmentInfo<{
      lead: { __typename: "User"; id: string; avatar: string };
      member: { __typename: "User"; id: string; avatar: string };
    }>,
    Record<string, never>
  > = gql`
    query Team {
      lead {
        id
        ...UserCard(size: 96)
      }
      member {
        id
        ...UserCard(size: 48)
      }
    }

    ${fragment}
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeQuery({
    query,
    data: {
      lead: { __typename: "User", id: "1", avatar: "user-1-large.png" },
      member: { __typename: "User", id: "2", avatar: "user-2-medium.png" },
    },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "user-1-small.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "2", avatar: "user-2-small.png" },
  });

  const data = client.readQuery({ query });

  expect(data).toStrictEqualTyped({
    lead: {
      __typename: "User",
      id: "1",
      avatar: "user-1-large.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserCard: { variables: { size: 96 } } },
      },
    },
    member: {
      __typename: "User",
      id: "2",
      avatar: "user-2-medium.png",
      [fragmentInfoSymbol]: {
        operationVariables: {},
        fragments: { UserCard: { variables: { size: 48 } } },
      },
    },
  });
  assert(data);

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: [data.lead, data.member],
      fragmentVariables: { size: 32 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "user-1-small.png" },
      { __typename: "User", id: "2", avatar: "user-2-small.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 48 },
    data: { __typename: "User", id: "2", avatar: "user-2-medium-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "2", avatar: "user-2-small-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      { __typename: "User", id: "1", avatar: "user-1-small.png" },
      { __typename: "User", id: "2", avatar: "user-2-small-updated.png" },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});

test("uses explicit variables with the fragment info of each item from query results passed to from as an array", async () => {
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

  type User = {
    __typename: "User";
    id: string;
    fooValue: number;
    value: number;
  };

  const query: TypedDocumentNode<
    WithFragmentInfo<{ lead: User; member: User }>,
    { x: number }
  > = gql`
    query Team($x: Int) {
      lead {
        id
        ...Foo(x: 1)
      }
      member {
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
      lead: { __typename: "User", id: "1", fooValue: 1, value: 99 },
      member: { __typename: "User", id: "2", fooValue: 2, value: 99 },
    },
  });

  client.writeQuery({
    query,
    variables: { x: 5 },
    data: {
      lead: { __typename: "User", id: "1", fooValue: 1, value: 55 },
      member: { __typename: "User", id: "2", fooValue: 2, value: 56 },
    },
  });

  const data = client.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    lead: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 1 } } },
      },
    },
    member: {
      __typename: "User",
      id: "2",
      fooValue: 2,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: { Foo: { variables: { x: 2 } } },
      },
    },
  });
  assert(data);

  using stream = new ObservableStream(
    client.watchFragment({
      fragment: fooFragment,
      fragmentName: "Foo",
      from: [data.lead, data.member],
      variables: { x: 5 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 55,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 2,
        value: 56,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      lead: { __typename: "User", id: "1", fooValue: 1, value: 100 },
      member: { __typename: "User", id: "2", fooValue: 2, value: 100 },
    },
  });

  await expect(stream).not.toEmitAnything();

  client.writeQuery({
    query,
    variables: { x: 5 },
    data: {
      lead: { __typename: "User", id: "1", fooValue: 1, value: 57 },
      member: { __typename: "User", id: "2", fooValue: 2, value: 56 },
    },
  });

  await expect(stream).toEmitTypedValue({
    data: [
      {
        __typename: "User",
        id: "1",
        fooValue: 1,
        value: 57,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
      {
        __typename: "User",
        id: "2",
        fooValue: 2,
        value: 56,
        [fragmentInfoSymbol]: {
          operationVariables: { x: 5 },
          fragments: {},
        },
      },
    ],
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();
});
