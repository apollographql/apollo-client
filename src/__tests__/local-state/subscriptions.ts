import { gql } from "graphql-tag";
import { delay, of } from "rxjs";

import { ApolloClient } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { ApolloLink } from "@apollo/client/link";
import { LocalState } from "@apollo/client/local-state";
import { ObservableStream } from "@apollo/client/testing/internal";

describe("Basic functionality", () => {
  it("should not break subscriptions", async () => {
    const query = gql`
      subscription {
        field
      }
    `;

    const link = new ApolloLink(() =>
      of({ data: { field: 1 } }, { data: { field: 2 } })
    );

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link,
      localState: new LocalState({
        resolvers: {
          Query: {
            count: () => 0,
          },
        },
      }),
    });

    const stream = new ObservableStream(client.subscribe({ query }));

    await expect(stream).toEmitTypedValue({ data: { field: 1 } });
    await expect(stream).toEmitTypedValue({ data: { field: 2 } });
    await expect(stream).toComplete();
  });

  it("should be able to mix @client fields with subscription results", async () => {
    const query = gql`
      subscription {
        field
        count @client
      }
    `;

    const link = new ApolloLink(() =>
      of({ data: { field: 1 } }, { data: { field: 2 } })
    );

    let subCounter = 0;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link,
      localState: new LocalState({
        resolvers: {
          Subscription: {
            count: () => {
              subCounter += 1;
              return subCounter;
            },
          },
        },
      }),
    });

    const stream = new ObservableStream(client.subscribe({ query }));

    await expect(stream).toEmitTypedValue({ data: { field: 1, count: 1 } });
    await expect(stream).toEmitTypedValue({ data: { field: 2, count: 2 } });
    await expect(stream).toComplete();
  });
});

test("resolves @client fields with read functions in subscription results", async () => {
  const query = gql`
    subscription {
      user {
        id
        name
        isOnline @client
      }
    }
  `;

  const link = new ApolloLink(() =>
    of(
      { data: { user: { __typename: "User", id: 1, name: "Luke" } } },
      { data: { user: { __typename: "User", id: 2, name: "Han" } } }
    ).pipe(delay(20))
  );

  const client = new ApolloClient({
    cache: new InMemoryCache({
      typePolicies: {
        User: {
          fields: {
            isOnline: {
              read: (_, { readField }) => readField("id") === 1,
            },
          },
        },
      },
    }),
    link,
    localState: new LocalState(),
  });

  const stream = new ObservableStream(client.subscribe({ query }));

  await expect(stream).toEmitTypedValue({
    data: {
      user: { __typename: "User", id: 1, name: "Luke", isOnline: true },
    },
  });
  await expect(stream).toEmitTypedValue({
    data: {
      user: { __typename: "User", id: 2, name: "Han", isOnline: false },
    },
  });
  await expect(stream).toComplete();
});
