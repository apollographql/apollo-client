// externals
import type { DocumentNode } from "graphql";
import { GraphQLError } from "graphql";
import { gql } from "graphql-tag";
import type { Observer } from "rxjs";
import { Observable, Subject } from "rxjs";

import type { ObservableQuery, TypedDocumentNode } from "@apollo/client";
import { ApolloClient, NetworkStatus } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { ApolloLink } from "@apollo/client/link";
import { ClientAwarenessLink } from "@apollo/client/link/client-awareness";
import { MockLink, MockSubscriptionLink } from "@apollo/client/testing";
import {
  ObservableStream,
  spyOnConsole,
  wait,
} from "@apollo/client/testing/internal";
import { addTypenameToDocument, print } from "@apollo/client/utilities";
import { variablesUnknownSymbol } from "@apollo/client/utilities/internal";
import {
  InvariantError,
  setVerbosity,
} from "@apollo/client/utilities/invariant";

import type { MockApolloLink } from "../../../testing/core/mocking/mockLink.js";
import type { WatchQueryFetchPolicy } from "../../watchQueryOptions.js";

describe("ApolloClient", () => {
  const getObservableStream = ({
    query,
    variables = {},
    queryOptions = {},
    result,
    error,
    delay,
  }: {
    query: DocumentNode;
    variables?: Object;
    queryOptions?: Object;
    error?: Error;
    result?: ApolloLink.Result;
    delay?: number;
  }) => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request: { query, variables }, result, error, delay },
      ]),
    });

    return new ObservableStream(
      client.watchQuery({ query, variables, ...queryOptions })
    );
  };

  it("handles GraphQL errors", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      variables: {},
      result: {
        errors: [new GraphQLError("This is an error message.")],
      },
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      error: new CombinedGraphQLErrors({
        errors: [{ message: "This is an error message." }],
      }),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("handles GraphQL errors as data", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      variables: {},
      queryOptions: {
        errorPolicy: "all",
      },
      result: {
        errors: [new GraphQLError("This is an error message.")],
      },
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: false,
      error: new CombinedGraphQLErrors({
        errors: [{ message: "This is an error message." }],
      }),
      networkStatus: 8,
      partial: true,
    });
  });

  it("handles GraphQL errors with data returned", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      result: {
        data: {
          allPeople: {
            people: {
              name: "Ada Lovelace",
            },
          },
        },
        errors: [new GraphQLError("This is an error message.")],
      },
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      error: new CombinedGraphQLErrors({
        data: { allPeople: { people: { name: "Ada Lovelace" } } },
        errors: [{ message: "This is an error message." }],
      }),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("empty error array (handle non-spec-compliant server) #156", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      result: {
        data: {
          allPeople: {
            people: {
              name: "Ada Lovelace",
            },
          },
        },
        errors: [],
      },
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: {
        allPeople: {
          people: {
            name: "Ada Lovelace",
          },
        },
      },
      dataState: "complete",
      networkStatus: NetworkStatus.ready,
      loading: false,
      partial: false,
    });
  });

  // Easy to get into this state if you write an incorrect `formatError`
  // function with graphql-server or express-graphql
  it("error array with nulls (handle non-spec-compliant server) #1185", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      result: {
        errors: [null as any],
      },
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      error: new CombinedGraphQLErrors({ errors: [null as any] }),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("handles network errors", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      error: new Error("Network error"),
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      error: new Error("Network error"),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("handles network errors with errorPolicy: 'all'", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      queryOptions: {
        errorPolicy: "all",
      },
      error: new Error("Network error"),
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      error: new Error("Network error"),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("handles network errors with errorPolicy: 'ignore'", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      queryOptions: {
        errorPolicy: "ignore",
      },
      error: new Error("Network error"),
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  // Determine how/if we want to change this at all. ObservableQuery no longer
  // emits errors to its observers and instead emits a `next` event with an
  // `error` property.
  it.skip("uses console.error to log unhandled errors", async () => {
    using _ = spyOnConsole("error");
    const query = gql`
      query people {
        allPeople(first: 1) {
          people {
            name
          }
        }
      }
    `;
    const error = new Error("Network error");

    const client = new ApolloClient({
      link: new MockLink([{ request: { query }, error }]),
      cache: new InMemoryCache(),
    });

    const observable = client.watchQuery({ query });
    observable.subscribe({
      next: () => {
        throw new Error("Should not have been called");
      },
    });

    await wait(10);

    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      "Unhandled error",
      "Network error",
      expect.anything()
    );
  });

  it("handles an unsubscribe action that happens before data returns", async () => {
    const stream = getObservableStream({
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      delay: Infinity,
    });

    expect(stream.unsubscribe).not.toThrow();
  });

  it("causes link unsubscription if unsubscribed", async () => {
    const expResult = {
      data: {
        allPeople: {
          people: [
            {
              name: "Luke Skywalker",
            },
          ],
        },
      },
    };

    const request = {
      query: gql`
        query people {
          allPeople(first: 1) {
            people {
              name
            }
          }
        }
      `,
      variables: undefined,
    };

    const mockedResponse = {
      request,
      result: expResult,
    };

    const onRequestSubscribe = jest.fn();
    const onRequestUnsubscribe = jest.fn();

    const mockedSingleLink = new ApolloLink(() => {
      return new Observable((observer) => {
        onRequestSubscribe();

        // Delay (100ms) must be bigger than unsubscribe await (5ms)
        // to show clearly that the connection was aborted before completing
        const timer = setTimeout(() => {
          observer.next(mockedResponse.result);
          observer.complete();
        }, 100);

        return () => {
          onRequestUnsubscribe();
          clearTimeout(timer);
        };
      });
    });

    const client = new ApolloClient({
      link: mockedSingleLink,
      cache: new InMemoryCache(),
    });

    const observableQuery = client.watchQuery({
      query: request.query,
      variables: request.variables,
      notifyOnNetworkStatusChange: false,
    });

    const stream = new ObservableStream(observableQuery);

    stream.unsubscribe();

    await wait(10);

    expect(onRequestUnsubscribe).toHaveBeenCalledTimes(1);
    expect(onRequestSubscribe).toHaveBeenCalledTimes(1);
  });

  it("causes link unsubscription after reobserve", async () => {
    const expResult = {
      data: {
        allPeople: {
          people: [
            {
              name: "Luke Skywalker",
            },
          ],
        },
      },
    };

    const request = {
      query: gql`
        query people($offset: Int) {
          allPeople(first: $offset) {
            people {
              name
            }
          }
        }
      `,
      variables: undefined,
    };

    const mockedResponse = {
      request,
      result: expResult,
    };

    const onRequestSubscribe = jest.fn();
    const onRequestUnsubscribe = jest.fn();
    let counter = 0;
    const mockedSingleLink = new ApolloLink(() => {
      return new Observable((observer) => {
        const id = ++counter;
        onRequestSubscribe(id);

        // Delay (100ms) must be bigger than sum of reobserve and unsubscribe awaits (5ms each)
        // to show clearly that the connection was aborted before completing
        const timer = setTimeout(() => {
          observer.next(mockedResponse.result);
          observer.complete();
        }, 100);

        return () => {
          onRequestUnsubscribe(id);
          clearTimeout(timer);
        };
      });
    });

    const client = new ApolloClient({
      link: mockedSingleLink,
      cache: new InMemoryCache(),
      defaultOptions: {
        watchQuery: {
          fetchPolicy: "cache-and-network",
          // @ts-expect-error
          returnPartialData: false,
        },
        query: {
          fetchPolicy: "network-only",
        },
      },
      queryDeduplication: false,
    });

    const observableQuery = client.watchQuery<
      (typeof expResult)["data"],
      { offset?: number | undefined }
    >({
      query: request.query,
      variables: request.variables,
    });

    const stream = new ObservableStream(observableQuery);

    expect(onRequestSubscribe.mock.calls).toStrictEqual([[1]]);

    await wait(50);

    // This is the most important part of this test
    // Check that reobserve cancels the previous connection while watchQuery remains active
    void observableQuery.reobserve({ variables: { offset: 20 } });

    await wait(10);

    stream.unsubscribe();

    await wait(10);

    expect(onRequestSubscribe.mock.calls).toStrictEqual([[1], [2]]);
    expect(onRequestUnsubscribe.mock.calls).toStrictEqual([[1], [2]]);
  });
  test("handles race conditions when changing variables", async () => {
    const query = gql`
      query GetPerson($id: ID!) {
        person(id: $id) {
          id
          name
        }
      }
    `;

    const mocks = [
      {
        request: { query, variables: { id: 1 } },
        result: {
          data: {
            person: {
              __typename: "Person",
              id: 1,
              name: "Luke Skywalker",
            },
          },
        },
        // Ensure the first request takes longer than the 2nd to execute
        delay: 50,
      },
      {
        request: { query, variables: { id: 2 } },
        result: {
          data: {
            person: {
              __typename: "Person",
              id: 2,
              name: "Leia Skywalker",
            },
          },
        },
        delay: 10,
      },
    ];

    const client = new ApolloClient({
      link: new MockLink(mocks),
      cache: new InMemoryCache(),
    });

    const observableQuery = client.watchQuery({
      query,
      variables: { id: 1 },
      fetchPolicy: "network-only",
    });

    const stream = new ObservableStream(observableQuery);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    // Kick off another request while the other is still pending
    await wait(10);
    void observableQuery.reobserve({ variables: { id: 2 } });

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.setVariables,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: {
        person: {
          __typename: "Person",
          id: 2,
          name: "Leia Skywalker",
        },
      },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("allows you to subscribe twice to one query", async () => {
    const request = {
      query: gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `,
      variables: {
        id: "1",
      },
    };
    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const data3 = {
      people_one: {
        name: "Luke Skywalker has another name",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request,
          result: { data: data1 },
        },
        {
          request,
          result: { data: data2 },

          // Wait for both to subscribe
          delay: 100,
        },
        {
          request,
          result: { data: data3 },
        },
      ]),
    });

    // pre populate data to avoid contention
    await client.query(request);

    const observable = client.watchQuery(request);

    const stream1 = new ObservableStream(observable);
    const stream2 = new ObservableStream(observable);

    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch();

    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.refetch,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.refetch,
      partial: false,
    });

    await expect(stream1).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    stream1.unsubscribe();
    void observable.refetch();

    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.refetch,
      partial: false,
    });

    await expect(stream2).toEmitTypedValue({
      data: data3,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("resolves all queries when one finishes after another", async () => {
    const request = {
      query: gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `,
      variables: {
        id: "1",
      },
    };
    const request2 = {
      query: gql`
        query fetchLeia($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `,
      variables: {
        id: "2",
      },
    };
    const request3 = {
      query: gql`
        query fetchHan($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `,
      variables: {
        id: "3",
      },
    };

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };
    const data2 = {
      people_one: {
        name: "Leia Skywalker",
      },
    };
    const data3 = {
      people_one: {
        name: "Han Solo",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request,
          result: { data: data1 },
          delay: 10,
        },
        {
          request: request2,
          result: { data: data2 },
          // make the second request the slower one
          delay: 100,
        },
        {
          request: request3,
          result: { data: data3 },
          delay: 10,
        },
      ]),
    });

    const ob1 = client.watchQuery(request);
    const ob2 = client.watchQuery(request2);
    const ob3 = client.watchQuery(request3);

    const stream1 = new ObservableStream(ob1);
    const stream2 = new ObservableStream(ob2);
    const stream3 = new ObservableStream(ob3);

    await expect(stream1).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream2).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream3).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream3).toEmitTypedValue({
      data: data3,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("allows you to refetch queries", async () => {
    const request = {
      query: gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `,
      variables: {
        id: "1",
      },
      notifyOnNetworkStatusChange: false,
    };
    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request, result: { data: data1 } },
        { request, result: { data: data2 } },
      ]),
    });

    const observable = client.watchQuery(request);
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    void observable.refetch();
    await expect(stream).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("will return referentially equivalent data in getCurrentResult if nothing changed", async () => {
    const request = {
      query: gql`
        {
          a
          b {
            c
          }
          d {
            e
            f {
              g
            }
          }
        }
      `,
      notifyOnNetworkStatusChange: false,
    };

    const data1 = {
      a: 1,
      b: { c: 2 },
      d: { e: 3, f: { g: 4 } },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([{ request, result: { data: data1 } }]),
    });

    const observable = client.watchQuery(request);
    const stream = new ObservableStream(observable);

    const { data } = await stream.takeNext();

    expect(data).toEqual(data1);
    expect(data).toBe(observable.getCurrentResult().data);
  });

  {
    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };
    it.each<
      [
        notifyOnNetworkStatusChange: boolean,
        fetchPolicy: WatchQueryFetchPolicy,
        expectedInitialResults: ObservableQuery.Result<typeof data1>[],
        expectedRefetchedResults: ObservableQuery.Result<typeof data1>[],
      ]
    >([
      [
        false,
        "cache-first",
        [
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
      [
        false,
        "network-only",
        [
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
      [
        false,
        "cache-and-network",
        [
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          // {
          //   data: data1,
          //   loading: true,
          //   networkStatus: NetworkStatus.refetch,
          //   partial: false,
          // },
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
      [
        true,
        "cache-first",
        [
          {
            data: undefined,
            dataState: "empty",
            loading: true,
            networkStatus: NetworkStatus.loading,
            partial: true,
          },
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          {
            data: data1,
            dataState: "complete",
            loading: true,
            networkStatus: NetworkStatus.refetch,
            partial: false,
          },
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
      [
        true,
        "network-only",
        [
          {
            data: undefined,
            dataState: "empty",
            loading: true,
            networkStatus: NetworkStatus.loading,
            partial: true,
          },
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          {
            data: data1,
            dataState: "complete",
            loading: true,
            networkStatus: NetworkStatus.refetch,
            partial: false,
          },
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
      [
        true,
        "cache-and-network",
        [
          {
            data: undefined,
            dataState: "empty",
            loading: true,
            networkStatus: NetworkStatus.loading,
            partial: true,
          },
          {
            data: data1,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
        [
          {
            data: data1,
            dataState: "complete",
            loading: true,
            networkStatus: NetworkStatus.refetch,
            partial: false,
          },
          {
            data: data2,
            dataState: "complete",
            loading: false,
            networkStatus: NetworkStatus.ready,
            partial: false,
          },
        ],
      ],
    ])(
      "networkStatus changes (notifyOnNetworkStatusChange: %s, fetchPolicy %s)",
      async (
        notifyOnNetworkStatusChange,
        fetchPolicy,
        expectedInitialResults,
        expectedRefetchedResults
      ) => {
        const request: ApolloClient.WatchQueryOptions = {
          query: gql`
            query fetchLuke($id: String) {
              people_one(id: $id) {
                name
              }
            }
          `,
          variables: {
            id: "1",
          },
          notifyOnNetworkStatusChange,
          fetchPolicy,
        };

        const client = new ApolloClient({
          cache: new InMemoryCache(),
          link: new MockLink([
            { request, result: { data: data1 } },
            { request, result: { data: data2 } },
          ]),
        });

        const observable = client.watchQuery(request);
        const stream = new ObservableStream(observable);
        for (const expected of expectedInitialResults) {
          await expect(stream).toEmitTypedValue(expected);
        }
        void observable.refetch();
        for (const expected of expectedRefetchedResults) {
          await expect(stream).toEmitTypedValue(expected);
        }
        await expect(stream).not.toEmitAnything();
      }
    );
  }

  it("allows you to refetch queries with promises", async () => {
    const request = {
      query: gql`
        {
          people_one(id: 1) {
            name
          }
        }
      `,
    };
    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request, result: { data: data1 } },
        { request, result: { data: data2 } },
      ]),
    });

    const observable = client.watchQuery(request);
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    const result = await observable.refetch();

    expect(result).toStrictEqualTyped({ data: data2 });
  });

  it("allows you to refetch queries with new variables", async () => {
    const query = gql`
      {
        people_one(id: 1) {
          name
        }
      }
    `;

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const data3 = {
      people_one: {
        name: "Luke Skywalker has a new name and age",
      },
    };

    const data4 = {
      people_one: {
        name: "Luke Skywalker has a whole new bag",
      },
    };

    const variables1 = {
      test: "I am your father",
    };

    const variables2 = {
      test: "No. No! That's not true! That's impossible!",
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: query },
          result: { data: data1 },
        },
        {
          request: { query: query },
          result: { data: data2 },
        },
        {
          request: { query: query, variables: variables1 },
          result: { data: data3 },
        },
        {
          request: { query: query, variables: variables2 },
          result: { data: data4 },
        },
      ]),
    });

    const observable = client.watchQuery({
      query,
      notifyOnNetworkStatusChange: false,
    });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch();

    await expect(stream).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch(variables1);

    await expect(stream).toEmitTypedValue({
      data: data3,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch(variables2);

    await expect(stream).toEmitTypedValue({
      data: data4,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("only modifies variables when refetching", async () => {
    const query = gql`
      {
        people_one(id: 1) {
          name
        }
      }
    `;

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: query },
          result: { data: data1 },
        },
        {
          request: { query: query },
          result: { data: data2 },
        },
      ]),
    });

    const observable = client.watchQuery({
      query,
      notifyOnNetworkStatusChange: false,
    });
    const stream = new ObservableStream(observable);
    const originalOptions = { ...observable.options } as Record<string, any>;

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch();

    await expect(stream).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    const updatedOptions = { ...observable.options } as Record<string, any>;
    delete originalOptions.variables;
    delete updatedOptions.variables;
    expect(updatedOptions).toEqual(originalOptions);
  });

  it("continues to poll after refetch", async () => {
    const query = gql`
      {
        people_one(id: 1) {
          name
        }
      }
    `;

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const data3 = {
      people_one: {
        name: "Patsy",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query },
          result: { data: data1 },
        },
        {
          request: { query },
          result: { data: data2 },
        },
        {
          request: { query },
          result: { data: data3 },
        },
      ]),
    });

    const observable = client.watchQuery({
      query,
      pollInterval: 200,
      notifyOnNetworkStatusChange: false,
    });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    void observable.refetch();

    await expect(stream).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).toEmitTypedValue(
      {
        data: data3,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      },
      { timeout: 250 }
    );

    observable.stopPolling();
  });

  it("sets networkStatus to `poll` if a polling query is in flight", async () => {
    const query = gql`
      {
        people_one(id: 1) {
          name
        }
      }
    `;

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const data2 = {
      people_one: {
        name: "Luke Skywalker has a new name",
      },
    };

    const data3 = {
      people_one: {
        name: "Patsy",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query },
          result: { data: data1 },
        },
        {
          request: { query },
          result: { data: data2 },
        },
        {
          request: { query },
          result: { data: data3 },
        },
      ]),
    });

    const observable = client.watchQuery({
      query,
      pollInterval: 30,
    });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.poll,
      partial: false,
    });

    stream.unsubscribe();
  });

  it("can handle null values in arrays (#1551)", async () => {
    const query = gql`
      {
        list {
          value
        }
      }
    `;
    const data = { list: [null, { value: 1 }] };
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([{ request: { query }, result: { data } }]),
    });
    const observable = client.watchQuery({ query });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(observable.getCurrentResult().data).toEqual(data);
  });

  it("supports cache-only fetchPolicy fetching only cached data", async () => {
    const query = gql`
      query complexQuery {
        luke: people_one(id: 1) {
          name
        }
        vader: people_one(id: 4) {
          name
        }
      }
    `;

    const data1 = {
      luke: {
        __typename: "Person",
        name: "Luke Skywalker",
      },
      vader: {
        __typename: "Person",
        name: "Darth Vader",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([{ request: { query }, result: { data: data1 } }]),
    });

    // First, prime the cache
    await client.query({ query });

    const observable = client.watchQuery({
      query: query,
      fetchPolicy: "cache-only",
    });

    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("returns partial cache data when using cache-only with returnPartialData: true", async () => {
    const primeQuery = gql`
      query primeQuery {
        luke: people_one(id: 1) {
          name
        }
      }
    `;

    const complexQuery = gql`
      query complexQuery {
        luke: people_one(id: 1) {
          name
        }
        vader: people_one(id: 4) {
          name
        }
      }
    `;

    const partialData = {
      luke: {
        name: "Luke Skywalker",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request: { query: primeQuery }, result: { data: partialData } },
      ]),
    });

    // First, prime the cache
    await client.query({ query: primeQuery });

    const observable = client.watchQuery({
      query: complexQuery,
      fetchPolicy: "cache-only",
      returnPartialData: true,
    });

    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: partialData,
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("does not return partial cache data for cache-only query without returnPartialData", async () => {
    const primeQuery = gql`
      query primeQuery {
        luke: people_one(id: 1) {
          name
        }
      }
    `;

    const complexQuery = gql`
      query complexQuery {
        luke: people_one(id: 1) {
          name
        }
        vader: people_one(id: 4) {
          name
        }
      }
    `;

    const data1 = {
      luke: {
        name: "Luke Skywalker",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request: { query: primeQuery }, result: { data: data1 } },
      ]),
    });

    // First, prime the cache
    await client.query({ query: primeQuery });

    const observable = client.watchQuery({
      query: complexQuery,
      fetchPolicy: "cache-only",
    });

    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("`cache-only` reverts to an empty but successful result if data was previously there and suddenly went missing", async () => {
    const complexQuery = gql`
      query complexQuery {
        luke: people_one(id: 1) {
          id
          name
        }
        vader: people_one(id: 4) {
          id
          name
        }
      }
    `;

    const data1 = {
      luke: {
        __typename: "Person",
        id: 1,
        name: "Luke Skywalker",
      },
      vader: {
        __typename: "Person",
        id: 4,
        name: "Darth Vader",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request: { query: complexQuery }, result: { data: data1 } },
      ]),
    });

    // First, prime the cache
    await client.query({ query: complexQuery });

    const observable = client.watchQuery({
      query: complexQuery,
      fetchPolicy: "cache-only",
    });

    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    client.cache.evict({ id: "Person:4" }); // Ensure 'vader' is not in cache
    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });
    await expect(stream).not.toEmitAnything();
  });

  it("runs a mutation", async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(id: "5")
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: mutation },
          result: { data: { makeListPrivate: true } },
        },
      ]),
    });

    const result = await client.mutate({ mutation });

    expect(result).toStrictEqualTyped({ data: { makeListPrivate: true } });
  });

  it("runs a mutation even when errors is empty array #2912", async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(id: "5")
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: mutation },
          result: { data: { makeListPrivate: true }, errors: [] },
        },
      ]),
    });

    const result = await client.mutate({ mutation });

    expect(result).toStrictEqualTyped({ data: { makeListPrivate: true } });
  });

  it('runs a mutation with default errorPolicy equal to "none"', async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(id: "5")
      }
    `;
    const errors = [new GraphQLError("foo")];

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: mutation },
          result: { errors },
        },
      ]),
    });

    await expect(client.mutate({ mutation })).rejects.toThrow(
      new CombinedGraphQLErrors({ errors })
    );
  });

  it("runs a mutation with variables", async () => {
    const mutation = gql`
      mutation makeListPrivate($listId: ID!) {
        makeListPrivate(id: $listId)
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: mutation, variables: { listId: "1" } },
          result: { data: { makeListPrivate: true } },
        },
      ]),
    });

    const result = await client.mutate({
      mutation,
      variables: { listId: "1" },
    });

    expect(result).toStrictEqualTyped({ data: { makeListPrivate: true } });
  });

  const getIdField = (obj: any) => obj.id;

  it("runs a mutation with object parameters and puts the result in the store", async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(input: { id: "5" }) {
          id
          isPrivate
        }
      }
    `;
    const data = {
      makeListPrivate: {
        id: "5",
        isPrivate: true,
      },
    };

    const cache = new InMemoryCache({
      dataIdFromObject: getIdField,
    });

    const client = new ApolloClient({
      cache,
      link: new MockLink([
        {
          request: { query: mutation },
          result: { data },
        },
      ]),
    });

    const result = await client.mutate({ mutation });

    expect(result).toStrictEqualTyped({ data });

    // Make sure we updated the store with the new data
    expect(cache.extract()["5"]).toEqual({
      id: "5",
      isPrivate: true,
    });
  });

  it("runs a mutation and puts the result in the store", async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(id: "5") {
          id
          isPrivate
        }
      }
    `;
    const data = {
      makeListPrivate: {
        id: "5",
        isPrivate: true,
      },
    };
    const cache = new InMemoryCache({
      dataIdFromObject: getIdField,
    });
    const client = new ApolloClient({
      cache,
      link: new MockLink([
        {
          request: { query: mutation },
          result: { data },
        },
      ]),
    });

    const result = await client.mutate({ mutation });

    expect(result).toStrictEqualTyped({ data });

    // Make sure we updated the store with the new data
    expect(cache.extract()["5"]).toEqual({
      id: "5",
      isPrivate: true,
    });
  });

  it("runs a mutation and puts the result in the store with root key", async () => {
    const mutation = gql`
      mutation makeListPrivate {
        makeListPrivate(id: "5") {
          id
          isPrivate
        }
      }
    `;

    const data = {
      makeListPrivate: {
        id: "5",
        isPrivate: true,
      },
    };

    const cache = new InMemoryCache({
      dataIdFromObject: getIdField,
    });
    const client = new ApolloClient({
      cache,
      link: new MockLink([
        {
          request: { query: mutation },
          result: { data },
        },
      ]),
    });

    const result = await client.mutate({ mutation });

    expect(result).toStrictEqualTyped({ data });

    // Make sure we updated the store with the new data
    expect(cache.extract()["5"]).toEqual({
      id: "5",
      isPrivate: true,
    });
  });

  it(`doesn't return data while query is loading`, async () => {
    const query1 = gql`
      {
        people_one(id: 1) {
          name
        }
      }
    `;

    const data1 = {
      people_one: {
        name: "Luke Skywalker",
      },
    };

    const query2 = gql`
      {
        people_one(id: 5) {
          name
        }
      }
    `;

    const data2 = {
      people_one: {
        name: "Darth Vader",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: query1 },
          result: { data: data1 },
          delay: 10,
        },
        {
          request: { query: query2 },
          result: { data: data2 },
        },
      ]),
    });

    const observable1 = client.watchQuery({ query: query1 });
    const observable2 = client.watchQuery({ query: query2 });

    const stream1 = new ObservableStream(observable1);
    const stream2 = new ObservableStream(observable2);

    await expect(stream1).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream2).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("updates result of previous query if the result of a new query overlaps", async () => {
    const query1 = gql`
      {
        people_one(id: 1) {
          __typename
          id
          name
          age
        }
      }
    `;

    const data1 = {
      people_one: {
        // Correctly identifying this entity is necessary so that fields
        // from query1 and query2 can be safely merged in the cache.
        __typename: "Human",
        id: 1,
        name: "Luke Skywalker",
        age: 50,
      },
    };

    const query2 = gql`
      {
        people_one(id: 1) {
          __typename
          id
          name
          username
        }
      }
    `;

    const data2 = {
      people_one: {
        __typename: "Human",
        id: 1,
        name: "Luke Skywalker has a new name",
        username: "luke",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: query1 },
          result: { data: data1 },
        },
        {
          request: { query: query2 },
          result: { data: data2 },
          delay: 10,
        },
      ]),
    });

    const observable = client.watchQuery({ query: query1 });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await client.query({ query: query2 });

    await expect(stream).toEmitTypedValue({
      data: {
        people_one: {
          __typename: "Human",
          id: 1,
          name: "Luke Skywalker has a new name",
          age: 50,
        },
      },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("warns if you forget the template literal tag", async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });
    expect(() => {
      void client.query({
        // Bamboozle TypeScript into letting us do this
        query: "string" as any as DocumentNode,
      });
    }).toThrow(/wrap the query string in a "gql" tag/);

    await expect(() =>
      client.mutate({
        // Bamboozle TypeScript into letting us do this
        mutation: "string" as any as DocumentNode,
      })
    ).toThrow(/wrap the query string in a "gql" tag/);

    expect(() => {
      client.watchQuery({
        // Bamboozle TypeScript into letting us do this
        query: "string" as any as DocumentNode,
      });
    }).toThrow(/wrap the query string in a "gql" tag/);
  });

  it("should transform queries correctly when given a QueryTransformer", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const transformedQuery = gql`
      query {
        author {
          firstName
          lastName
          __typename
        }
      }
    `;

    const transformedQueryResult = {
      author: {
        firstName: "John",
        lastName: "Smith",
        __typename: "Author",
      },
    };

    //make sure that the query is transformed within the query
    //manager
    const result = await new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: transformedQuery },
          result: { data: transformedQueryResult },
        },
      ]),
    }).query({ query });

    expect(result).toStrictEqualTyped({ data: transformedQueryResult });
  });

  it("should transform mutations correctly", async () => {
    const mutation = gql`
      mutation {
        createAuthor(firstName: "John", lastName: "Smith") {
          firstName
          lastName
        }
      }
    `;
    const transformedMutation = gql`
      mutation {
        createAuthor(firstName: "John", lastName: "Smith") {
          firstName
          lastName
          __typename
        }
      }
    `;

    const transformedMutationResult = {
      createAuthor: {
        firstName: "It works!",
        lastName: "It works!",
        __typename: "Author",
      },
    };

    const result = await new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: transformedMutation },
          result: { data: transformedMutationResult },
        },
      ]),
    }).mutate({ mutation: mutation });

    expect(result).toStrictEqualTyped({ data: transformedMutationResult });
  });

  it("should reject a query promise given a network error", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const networkError = new Error("Network error");

    await expect(
      new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([{ request: { query }, error: networkError }]),
      }).query({ query })
    ).rejects.toEqual(networkError);
  });

  it("should reject a query promise given a GraphQL error", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const graphQLErrors = [new GraphQLError("GraphQL error")];
    await expect(
      new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { errors: graphQLErrors },
          },
        ]),
      }).query({ query })
    ).rejects.toEqual(new CombinedGraphQLErrors({ errors: graphQLErrors }));
  });

  it("should not empty the store when a non-polling query fails due to a network error", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const data = {
      author: {
        firstName: "Dhaivat",
        lastName: "Pandya",
      },
    };
    const cache = new InMemoryCache();
    const client = new ApolloClient({
      cache,
      link: new MockLink([
        {
          request: { query },
          result: { data },
        },
        {
          request: { query },
          error: new Error("Network error occurred"),
        },
      ]),
    });
    const result = await client.query({ query });

    expect(result).toStrictEqualTyped({ data });

    await expect(
      client.query({ query, fetchPolicy: "network-only" })
    ).rejects.toThrow();

    expect(cache.extract().ROOT_QUERY!.author).toEqual(data.author);
  });

  it("should be able to unsubscribe from a polling query subscription", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const data = {
      author: {
        firstName: "John",
        lastName: "Smith",
      },
    };

    const observable = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query },
          result: { data },
        },
        {
          request: { query },
          result: () => {
            throw new Error("Should not again");
          },
        },
      ]),
    }).watchQuery({ query, pollInterval: 20 });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    stream.unsubscribe();

    // Ensure polling has stopped by ensuring the error is not thrown from the mocks
    await wait(30);
  });

  it("should not empty the store when a polling query fails due to a network error", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;
    const data = {
      author: {
        firstName: "John",
        lastName: "Smith",
      },
    };
    const cache = new InMemoryCache();
    const client = new ApolloClient({
      cache,
      link: new MockLink([
        {
          request: { query },
          result: { data },
        },
        {
          request: { query },
          error: new Error("Network error occurred."),
        },
      ]),
    });
    const observable = client.watchQuery({
      query,
      pollInterval: 20,
      notifyOnNetworkStatusChange: false,
    });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(cache.extract().ROOT_QUERY!.author).toEqual(data.author);

    await expect(stream).toEmitTypedValue({
      data,
      dataState: "complete",
      error: new Error("Network error occurred."),
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: false,
    });
    expect(cache.extract().ROOT_QUERY!.author).toEqual(data.author);

    observable.stopPolling();
  });

  it("should not fire next on an observer if there is no change in the result", async () => {
    const query = gql`
      query {
        author {
          firstName
          lastName
        }
      }
    `;

    const data = {
      author: {
        firstName: "John",
        lastName: "Smith",
      },
    };
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query },
          result: { data },
          maxUsageCount: 2,
        },
      ]),
    });

    const observable = client.watchQuery({ query });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(client.query({ query })).resolves.toStrictEqualTyped({ data });

    await expect(stream).not.toEmitAnything();
  });

  it("should not return stale data when we orphan a real-id node in the store with a real-id node", async () => {
    const query1 = gql`
      query {
        author {
          name {
            firstName
            lastName
          }
          age
          id
          __typename
        }
      }
    `;
    const query2 = gql`
      query {
        author {
          name {
            firstName
          }
          id
          __typename
        }
      }
    `;
    const data1 = {
      author: {
        name: {
          firstName: "John",
          lastName: "Smith",
        },
        age: 18,
        id: "187",
        __typename: "Author",
      },
    };
    const data2 = {
      author: {
        name: {
          firstName: "John",
        },
        id: "197",
        __typename: "Author",
      },
    };
    const client = new ApolloClient({
      cache: new InMemoryCache({
        dataIdFromObject: (object) => {
          if (object.__typename && object.id) {
            return object.__typename + "__" + object.id;
          }
          return undefined;
        },
      }),
      link: new MockLink([
        {
          request: { query: query1 },
          result: { data: data1 },
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
        {
          request: { query: query2 },
          result: { data: data2 },
        },
      ]),
    });

    const observable1 = client.watchQuery({ query: query1 });
    const observable2 = client.watchQuery({ query: query2 });

    const stream1 = new ObservableStream(observable1);
    const stream2 = new ObservableStream(observable2);

    await expect(stream1).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream2).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("should return partial data when configured when we orphan a real-id node in the store with a real-id node", async () => {
    const query1 = gql`
      query {
        author {
          name {
            firstName
            lastName
          }
          age
          id
          __typename
        }
      }
    `;
    const query2 = gql`
      query {
        author {
          name {
            firstName
          }
          id
          __typename
        }
      }
    `;
    const data1 = {
      author: {
        name: {
          firstName: "John",
          lastName: "Smith",
        },
        age: 18,
        id: "187",
        __typename: "Author",
      },
    };
    const data2 = {
      author: {
        name: {
          firstName: "John",
        },
        id: "197",
        __typename: "Author",
      },
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query: query1 },
          result: { data: data1 },
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
        {
          request: { query: query2 },
          result: { data: data2 },
        },
      ]),
    });

    const observable1 = client.watchQuery({
      query: query1,
      returnPartialData: true,
    });
    const observable2 = client.watchQuery({ query: query2 });

    const stream1 = new ObservableStream(observable1);
    const stream2 = new ObservableStream(observable2);

    await expect(stream1).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream2).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream1).toEmitTypedValue({
      data: data1,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: data2,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("compares repeated incomplete reads without describing missing fields", async () => {
    const cache = new InMemoryCache({ resultCaching: false }).restore({
      ROOT_QUERY: { tick: 0, info: { __typename: "Info" } },
    });
    const client = new ApolloClient({ cache, link: ApolloLink.empty() });
    const identify = jest.spyOn(cache.policies, "identify");
    const query = gql`
      {
        tick
        info {
          missing
        }
      }
    `;
    using stream = new ObservableStream(
      client.watchQuery({
        query,
        fetchPolicy: "cache-only",
        returnPartialData: true,
      })
    );
    await stream.takeNext();
    for (const tick of [1, 2]) {
      cache.writeQuery({
        query: gql`
          {
            tick
          }
        `,
        data: { tick },
      });
      await stream.takeNext();
    }
    expect(identify).not.toHaveBeenCalledWith({ __typename: "Info" });
    expect(cache.diff({ query, optimistic: false }).missing!.message).toContain(
      "Can't find field 'missing'"
    );
    expect(identify).toHaveBeenCalledWith({ __typename: "Info" });
  });

  it("retries when switching from Team to Group changes the selections missing person.name, then suppresses a retry for the same Group write", async () => {
    using _ = spyOnConsole("warn");
    const query = gql`
      {
        container {
          __typename
          person {
            id
            name
          }
          ... on Team {
            person {
              name
            }
          }
        }
      }
    `;
    const complete = {
      container: {
        __typename: "Team",
        person: { __typename: "Person", id: "complete", name: "Ada" },
      },
    };
    const cache = new InMemoryCache();
    cache.writeQuery({ query, data: complete });
    const request = jest.fn(
      () =>
        new Observable<ApolloLink.Result>((observer) => {
          observer.next({ data: complete });
          observer.complete();
        })
    );
    const client = new ApolloClient({ cache, link: new ApolloLink(request) });
    using stream = new ObservableStream(
      client.watchQuery({ query, returnPartialData: true })
    );
    await stream.takeNext();
    const write = (type: string) =>
      client.writeQuery({
        query: gql`
          {
            container {
              __typename
              person {
                id
              }
            }
          }
        `,
        data: {
          container: {
            __typename: type,
            person: { __typename: "Person", id: "partial" },
          },
        },
      });
    expect(request).toHaveBeenCalledTimes(0);
    write("Team");
    expect(await stream.takeNext()).toMatchObject({ dataState: "partial" });
    expect(await stream.takeNext()).toMatchObject({ data: complete });
    expect(request).toHaveBeenCalledTimes(1);

    write("Group");
    expect(await stream.takeNext()).toMatchObject({ dataState: "partial" });
    expect(await stream.takeNext()).toMatchObject({ data: complete });
    expect(request).toHaveBeenCalledTimes(2);

    write("Group");
    await expect(stream).not.toEmitAnything();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("stops repeated refetches when queries feud over non-normalized data", async () => {
    // Silence the feud-stop warning; warn content is covered in dedicated tests.
    using _ = spyOnConsole("warn");

    const cache = new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            info: {
              merge: false,
            },
          },
        },
      },
    });

    const client = new ApolloClient({
      cache,
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            // Deliver the results async so we can observe the loading state
            setTimeout(() => {
              switch (operation.operationName) {
                case "A":
                  observer.next({ data: { info: { a: "ay" } } });
                  break;
                case "B":
                  observer.next({ data: { info: { b: "bee" } } });
                  break;
              }
              observer.complete!();
            });
          })
      ),
    });

    const queryA = gql`
      query A {
        info {
          a
        }
      }
    `;
    const queryB = gql`
      query B {
        info {
          b
        }
      }
    `;

    const obsA = client.watchQuery({
      query: queryA,
      returnPartialData: true,
    });

    const obsB = client.watchQuery({
      query: queryB,
      returnPartialData: true,
    });

    const aStream = new ObservableStream(obsA);
    const bStream = new ObservableStream(obsB);

    await expect(aStream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: undefined,
      dataState: "empty",
      partial: true,
    });

    await expect(bStream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: undefined,
      dataState: "empty",
      partial: true,
    });

    await expect(aStream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          a: "ay",
        },
      },
      dataState: "complete",
      partial: false,
    });

    await expect(bStream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          b: "bee",
        },
      },
      dataState: "complete",
      partial: false,
    });

    // B overwrites A's non-normalized data, so it refetches to fulfill its
    // data requirements.
    await expect(aStream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: {
        info: {},
      },
      dataState: "partial",
      partial: true,
    });

    await expect(aStream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          a: "ay",
        },
      },
      dataState: "complete",
      partial: false,
    });

    // A's refetch leaves B incomplete, so it refetches to fulfill its data
    // requirements.
    await expect(bStream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: {
        info: {},
      },
      dataState: "partial",
      partial: true,
    });

    await expect(bStream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          b: "bee",
        },
      },
      dataState: "complete",
      partial: false,
    });

    // B's refetch leaves A incomplete in exactly the way it already tried to
    // fix with the initial refetch, so A stops rather than sending B back to
    // the network again.
    await expect(aStream).not.toEmitAnything();
    await expect(bStream).not.toEmitAnything();
  });

  it("warns when feud-stopping skips a refetch", async () => {
    using _ = spyOnConsole("warn");

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              info: {
                merge: false,
              },
            },
          },
        },
      }),
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            setTimeout(() => {
              switch (operation.operationName) {
                case "A":
                  observer.next({ data: { info: { a: "ay" } } });
                  break;
                case "B":
                  observer.next({ data: { info: { b: "bee" } } });
                  break;
              }
              observer.complete!();
            });
          })
      ),
    });

    const queryA = gql`
      query A {
        info {
          a
        }
      }
    `;
    const queryB = gql`
      query B {
        info {
          b
        }
      }
    `;

    using aStream = new ObservableStream(
      client.watchQuery({
        query: queryA,
        returnPartialData: true,
      })
    );
    using bStream = new ObservableStream(
      client.watchQuery({
        query: queryB,
        returnPartialData: true,
      })
    );

    // initial loading
    await aStream.takeNext();
    await bStream.takeNext();
    // initial complete results
    await aStream.takeNext();
    await bStream.takeNext();
    // A auto-refetches after B overwrites it
    await aStream.takeNext();
    await aStream.takeNext();
    // B auto-refetches after A overwrites it
    await bStream.takeNext();
    await bStream.takeNext();
    // A stops rather than restarting the feud
    await expect(aStream).not.toEmitAnything();
    await expect(bStream).not.toEmitAnything();

    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("Apollo Client stopped refetching '%s'"),
      "A",
      {
        info: {
          a: expect.stringContaining("Can't find field 'a'"),
        },
      }
    );
  });

  it("warns once until feud stopping is reset", async () => {
    using consoleSpy = spyOnConsole("warn");

    const cache = new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            info: {
              merge: false,
            },
          },
        },
      },
    });

    const client = new ApolloClient({
      cache,
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            setTimeout(() => {
              switch (operation.operationName) {
                case "A":
                  observer.next({ data: { info: { a: "ay" } } });
                  break;
                case "B":
                  observer.next({ data: { info: { b: "bee" } } });
                  break;
              }
              observer.complete!();
            });
          })
      ),
    });

    const queryA = gql`
      query A {
        info {
          a
        }
      }
    `;
    const queryB = gql`
      query B {
        info {
          b
        }
      }
    `;

    using aStream = new ObservableStream(
      client.watchQuery({
        query: queryA,
        returnPartialData: true,
      })
    );
    using bStream = new ObservableStream(
      client.watchQuery({
        query: queryB,
        returnPartialData: true,
      })
    );

    // Drive the feud until A stops auto-refetching.
    await aStream.takeNext();
    await bStream.takeNext();
    await aStream.takeNext();
    await bStream.takeNext();
    await aStream.takeNext();
    await aStream.takeNext();
    await bStream.takeNext();
    await bStream.takeNext();
    await expect(aStream).not.toEmitAnything();
    await expect(bStream).not.toEmitAnything();

    expect(console.warn).toHaveBeenCalledTimes(1);
    consoleSpy.warn.mockClear();

    // Another overwrite that leaves A incomplete the same way shouldn't warn
    // again
    cache.writeQuery({
      query: queryB,
      data: { info: { b: "bee again" } },
    });
    await expect(aStream).not.toEmitAnything();
    await expect(bStream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          b: "bee again",
        },
      },
      dataState: "complete",
      partial: false,
    });

    expect(console.warn).not.toHaveBeenCalled();
  });

  it("fetches a clobbered value again after reading a complete result in between", async () => {
    const query = gql`
      query A {
        info {
          a
        }
      }
    `;

    const clobberQuery = gql`
      query Clobber {
        info {
          b
        }
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              info: {
                merge: false,
              },
            },
          },
        },
      }),
      link: new MockLink([
        {
          request: { query },
          result: { data: { info: { __typename: "Info", a: "ay" } } },
          delay: 20,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ]),
    });

    using stream = new ObservableStream(client.watchQuery({ query }));

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "ay" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    client.writeQuery({
      query: clobberQuery,
      data: { info: { __typename: "Info", b: "bee" } },
    });

    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "ay" } },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: false,
    });
    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "ay" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    // Writing a complete result allows the query to refetch again when a future
    // cache write causes the query to go incomplete
    client.writeQuery({
      query,
      data: { info: { __typename: "Info", a: "restored" } },
    });

    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "restored" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    client.writeQuery({
      query: clobberQuery,
      data: { info: { __typename: "Info", b: "bee" } },
    });

    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "restored" } },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: false,
    });
    await expect(stream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "ay" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("should deliver a cache-only result again after an optimistic update is rolled back", async () => {
    const query = gql`
      query {
        config {
          a
          b
        }
      }
    `;

    const partialQuery = gql`
      query {
        config {
          a
        }
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.writeQuery({
      query: partialQuery,
      data: { config: { __typename: "Config", a: "one" } },
    });

    using stream = new ObservableStream(
      client.watchQuery({
        query,
        fetchPolicy: "cache-only",
        // returnPartialData is needed to reproduce the behavior. Complete cache
        // results are always delivered
        returnPartialData: true,
      })
    );

    await expect(stream).toEmitTypedValue({
      data: { config: { __typename: "Config", a: "one" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    client.writeQuery({
      query: partialQuery,
      data: { config: { __typename: "Config", a: "two" } },
    });

    await expect(stream).toEmitTypedValue({
      data: { config: { __typename: "Config", a: "two" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    client.cache.recordOptimisticTransaction((cache) => {
      cache.writeQuery({
        query: partialQuery,
        data: { config: { __typename: "Config", a: "optimistic" } },
      });
    }, "optimistic");

    await expect(stream).toEmitTypedValue({
      data: { config: { __typename: "Config", a: "optimistic" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    client.cache.removeOptimistic("optimistic");

    await expect(stream).toEmitTypedValue({
      data: { config: { __typename: "Config", a: "two" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });
  });

  it("should disable feud-stopping logic after evict or modify", async () => {
    const cache = new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            info: {
              merge: false,
            },
          },
        },
      },
    });

    const client = new ApolloClient({
      cache,
      link: new ApolloLink(
        () =>
          new Observable((observer: Observer<ApolloLink.Result>) => {
            setTimeout(() => {
              observer.next!({ data: { info: { c: "see" } } });
              observer.complete!();
            });
          })
      ),
    });

    const query = gql`
      query {
        info {
          c
        }
      }
    `;

    const obs = client.watchQuery({
      query,
      returnPartialData: true,
    });

    using stream = new ObservableStream(obs);

    await expect(stream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: undefined,
      dataState: "empty",
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          c: "see",
        },
      },
      dataState: "complete",
      partial: false,
    });

    cache.evict({ fieldName: "info" });

    await expect(stream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: undefined,
      dataState: "empty",
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          c: "see",
        },
      },
      dataState: "complete",
      partial: false,
    });

    cache.modify({
      fields: {
        info(_, { DELETE }) {
          return DELETE;
        },
      },
    });

    await expect(stream).toEmitTypedValue({
      loading: true,
      networkStatus: NetworkStatus.loading,
      data: undefined,
      dataState: "empty",
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      loading: false,
      networkStatus: NetworkStatus.ready,
      data: {
        info: {
          c: "see",
        },
      },
      dataState: "complete",
      partial: false,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("applies read functions when feud-stopping skips refetches", async () => {
    using _ = spyOnConsole("warn");

    const queryA = gql`
      query A {
        info {
          a
        }
      }
    `;

    const queryB = gql`
      query B {
        info {
          b
        }
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              info: {
                merge: false,
              },
            },
          },
          Info: {
            fields: {
              a: {
                read: (existing: string | undefined) => existing?.toUpperCase(),
              },
              b: {
                read: (existing: string | undefined) => existing?.toUpperCase(),
              },
            },
          },
        },
      }),
      link: new MockLink([
        {
          request: { query: queryA },
          result: { data: { info: { __typename: "Info", a: "ay" } } },
          delay: 20,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
        {
          request: { query: queryB },
          result: { data: { info: { __typename: "Info", b: "bee" } } },
          delay: 20,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ]),
    });

    const obsA = client.watchQuery({ query: queryA });
    using aStream = new ObservableStream(obsA);

    await expect(aStream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(aStream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "AY" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    const obsB = client.watchQuery({ query: queryB });
    using bStream = new ObservableStream(obsB);

    await expect(bStream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(bStream).toEmitTypedValue({
      data: { info: { __typename: "Info", b: "BEE" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    expect(client.cache.extract()).toStrictEqualTyped({
      ROOT_QUERY: {
        __typename: "Query",
        info: { __typename: "Info", b: "bee" },
      },
    });

    await expect(aStream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "AY" } },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: false,
    });
    await expect(aStream).toEmitTypedValue({
      data: { info: { __typename: "Info", a: "AY" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    expect(client.cache.extract()).toStrictEqualTyped({
      ROOT_QUERY: {
        __typename: "Query",
        info: { __typename: "Info", a: "ay" },
      },
    });

    await expect(bStream).toEmitTypedValue({
      data: { info: { __typename: "Info", b: "BEE" } },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: false,
    });
    await expect(bStream).toEmitTypedValue({
      data: { info: { __typename: "Info", b: "BEE" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    expect(client.cache.extract()).toStrictEqualTyped({
      ROOT_QUERY: {
        __typename: "Query",
        info: { __typename: "Info", b: "bee" },
      },
    });

    await expect(aStream).not.toEmitAnything();
    await expect(bStream).not.toEmitAnything();

    expect(obsA.getCurrentResult()).toStrictEqualTyped({
      data: { info: { __typename: "Info", a: "AY" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(obsB.getCurrentResult()).toStrictEqualTyped({
      data: { info: { __typename: "Info", b: "BEE" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("delivers repeated cache updates to a cache-only query kept partial by a read function", async () => {
    const query = gql`
      query A {
        user {
          id
          name
          age
        }
      }
    `;

    const fragment = gql`
      fragment UserName on User {
        name
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          User: {
            fields: {
              age: { read: () => undefined },
            },
          },
        },
      }),
      link: ApolloLink.empty(),
    });

    client.writeQuery({
      query,
      data: { user: { __typename: "User", id: "1", name: "Alice", age: 30 } },
    });

    using stream = new ObservableStream(
      client.watchQuery({
        query,
        fetchPolicy: "cache-only",
        returnPartialData: true,
      })
    );

    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    client.writeFragment({
      fragment: fragment,
      from: { __typename: "User", id: "1" },
      data: { __typename: "User", id: "1", name: "Alice Smith" },
    });

    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice Smith" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    // The same field changes a second time. `age` is still the only missing
    // field, but the data this query can read changed again, so it still needs
    // to deliver it.
    client.writeFragment({
      fragment: fragment,
      from: { __typename: "User", id: "1" },
      data: { __typename: "User", id: "1", name: "Alice Jones" },
    });

    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice Jones" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("delivers repeated cache updates to a cache-first query kept partial by a read function", async () => {
    using _ = spyOnConsole("warn");

    const query = gql`
      query A {
        user {
          id
          name
          age
        }
      }
    `;

    const fragment = gql`
      fragment UserName on User {
        name
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          User: {
            fields: {
              age: { read: () => undefined },
            },
          },
        },
      }),
      link: new MockLink([
        {
          request: { query },
          result: {
            data: {
              user: { __typename: "User", id: "1", name: "Alice", age: 30 },
            },
          },
          delay: 20,
        },
        {
          request: { query },
          result: {
            data: {
              user: {
                __typename: "User",
                id: "1",
                name: "Alice Smith",
                age: 30,
              },
            },
          },
          delay: 20,
        },
      ]),
    });

    using stream = new ObservableStream(
      client.watchQuery({ query, returnPartialData: true })
    );

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      data: { __typename: "User", id: "1", name: "Alice Smith" },
    });

    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice Smith" } },
      dataState: "partial",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice Smith" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    // The same field changes a second time. `age` is still the only missing
    // field, but the data this query can read changed again, so it still needs
    // to deliver it.
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      data: { __typename: "User", id: "1", name: "Alice Jones" },
    });

    await expect(stream).toEmitTypedValue({
      data: { user: { __typename: "User", id: "1", name: "Alice Jones" } },
      dataState: "partial",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: true,
    });

    await expect(stream).not.toEmitAnything();
  });

  it("writes the latest polled result over a clobbered cache value when polled result equals last polled result", async () => {
    const query = gql`
      query {
        hero {
          id
          name
        }
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        {
          request: { query },
          result: {
            data: { hero: { __typename: "Hero", id: "1", name: "Luke" } },
          },
          delay: 20,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ]),
    });

    const observable = client.watchQuery({ query, pollInterval: 10 });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: { hero: { __typename: "Hero", id: "1", name: "Luke" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    client.writeQuery({
      query,
      data: { hero: { __typename: "Hero", id: "1", name: "Clobbered" } },
    });

    await expect(stream).toEmitTypedValue({
      data: { hero: { __typename: "Hero", id: "1", name: "Clobbered" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: { hero: { __typename: "Hero", id: "1", name: "Clobbered" } },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.poll,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: { hero: { __typename: "Hero", id: "1", name: "Luke" } },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    observable.stopPolling();

    await expect(stream).not.toEmitAnything();
  });

  it("applies read functions when a polled result matches the last written result", async () => {
    const query = gql`
      query {
        greeting
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              greeting: {
                read: (existing: string | undefined) =>
                  existing && existing.toUpperCase(),
              },
            },
          },
        },
      }),
      link: new MockLink([
        {
          request: { query },
          result: { data: { greeting: "hello" } },
          delay: 20,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ]),
    });

    const observable = client.watchQuery({ query, pollInterval: 10 });
    const stream = new ObservableStream(observable);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: { greeting: "HELLO" },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: { greeting: "HELLO" },
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.poll,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: { greeting: "HELLO" },
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    observable.stopPolling();

    await expect(stream).not.toEmitAnything();
  });

  it("should not error when replacing unidentified data with a normalized ID", async () => {
    const queryWithoutId = gql`
      query {
        author {
          name {
            firstName
            lastName
          }
          age
          __typename
        }
      }
    `;

    const queryWithId = gql`
      query {
        author {
          name {
            firstName
          }
          id
          __typename
        }
      }
    `;

    const dataWithoutId = {
      author: {
        name: {
          firstName: "John",
          lastName: "Smith",
        },
        age: "124",
        __typename: "Author",
      },
    };

    const dataWithId = {
      author: {
        name: {
          firstName: "Jane",
        },
        id: "129",
        __typename: "Author",
      },
    };

    let mergeCount = 0;
    const client = new ApolloClient({
      cache: new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              author: {
                merge(existing, incoming, { isReference, readField }) {
                  switch (++mergeCount) {
                    case 1:
                      expect(existing).toBeUndefined();
                      expect(isReference(incoming)).toBe(false);
                      expect(incoming).toEqual(dataWithoutId.author);
                      break;
                    case 2:
                      expect(existing).toEqual(dataWithoutId.author);
                      expect(isReference(incoming)).toBe(true);
                      expect(readField("id", incoming)).toBe("129");
                      expect(readField("name", incoming)).toEqual(
                        dataWithId.author.name
                      );
                      break;
                    default:
                      fail("unreached");
                  }
                  return incoming;
                },
              },
            },
          },
        },
      }),
      link: new MockLink(
        [
          {
            request: { query: queryWithoutId },
            result: { data: dataWithoutId },
            maxUsageCount: Number.POSITIVE_INFINITY,
          },
          {
            request: { query: queryWithId },
            result: { data: dataWithId },
            maxUsageCount: Number.POSITIVE_INFINITY,
          },
        ],
        { defaultOptions: { delay: 0 } }
      ),
    });

    const observableWithId = client.watchQuery({ query: queryWithId });
    const observableWithoutId = client.watchQuery({ query: queryWithoutId });

    const stream1 = new ObservableStream(observableWithoutId);
    const stream2 = new ObservableStream(observableWithId);

    await expect(stream1).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(stream2).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream1).toEmitTypedValue({
      data: dataWithoutId,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    await expect(stream2).toEmitTypedValue({
      data: dataWithId,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  it("exposes errors on a refetch as a rejection", async () => {
    const request = {
      query: gql`
        {
          people_one(id: 1) {
            name
          }
        }
      `,
    };
    const firstResult = {
      data: {
        people_one: {
          name: "Luke Skywalker",
        },
      },
    };
    const secondResult = {
      errors: [new GraphQLError("This is not the person you are looking for.")],
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new MockLink([
        { request, result: firstResult },
        { request, result: secondResult },
      ]),
    });

    const handle = client.watchQuery(request);
    const stream = new ObservableStream(handle);

    await expect(stream).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(stream).toEmitTypedValue({
      data: firstResult.data,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });

    const expectedError = new CombinedGraphQLErrors({
      errors: secondResult.errors,
    });

    await expect(handle.refetch()).rejects.toThrow(expectedError);

    await expect(stream).toEmitTypedValue({
      data: firstResult.data,
      dataState: "complete",
      loading: true,
      networkStatus: NetworkStatus.refetch,
      partial: false,
    });

    await expect(stream).toEmitTypedValue({
      data: firstResult.data,
      dataState: "complete",
      error: expectedError,
      loading: false,
      networkStatus: NetworkStatus.error,
      partial: false,
    });
  });

  it("does not return incomplete data when two queries for the same item are executed", async () => {
    const queryA = gql`
      query queryA {
        person(id: "abc") {
          __typename
          id
          firstName
          lastName
        }
      }
    `;
    const queryB = gql`
      query queryB {
        person(id: "abc") {
          __typename
          id
          lastName
          age
        }
      }
    `;
    const dataA = {
      person: {
        __typename: "Person",
        id: "abc",
        firstName: "Luke",
        lastName: "Skywalker",
      },
    };
    const dataB = {
      person: {
        __typename: "Person",
        id: "abc",
        lastName: "Skywalker",
        age: "32",
      },
    };
    const client = new ApolloClient({
      cache: new InMemoryCache({}),
      link: new MockLink([
        { request: { query: queryA }, result: { data: dataA }, delay: 10 },
        { request: { query: queryB }, result: { data: dataB }, delay: 20 },
      ]),
      ssrMode: true,
    });

    const observableA = client.watchQuery({ query: queryA });
    const observableB = client.watchQuery({ query: queryB });
    const streamA = new ObservableStream(observableA);
    const streamB = new ObservableStream(observableB);

    await expect(streamA).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(streamA).toEmitTypedValue({
      data: dataA,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(observableA.getCurrentResult()).toStrictEqualTyped({
      data: dataA,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(observableB.getCurrentResult()).toStrictEqualTyped({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });

    await expect(streamB).toEmitTypedValue({
      data: undefined,
      dataState: "empty",
      loading: true,
      networkStatus: NetworkStatus.loading,
      partial: true,
    });
    await expect(streamB).toEmitTypedValue({
      data: dataB,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(observableA.getCurrentResult()).toStrictEqualTyped({
      data: dataA,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
    expect(observableB.getCurrentResult()).toStrictEqualTyped({
      data: dataB,
      dataState: "complete",
      loading: false,
      networkStatus: NetworkStatus.ready,
      partial: false,
    });
  });

  describe("polling queries", () => {
    it("allows you to poll queries", async () => {
      const query = gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "1",
      };

      const data1 = {
        people_one: {
          name: "Luke Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Luke Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink(
          [
            {
              request: { query, variables },
              result: { data: data1 },
            },
            {
              request: { query, variables },
              result: { data: data2 },
            },
          ],
          { showWarnings: false }
        ),
      });
      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 50,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("does not poll during SSR", async () => {
      const query = gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "1",
      };

      const data1 = {
        people_one: {
          name: "Luke Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Luke Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        ssrMode: true,
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: data1 },
          },
          {
            request: { query, variables },
            result: { data: data2 },
            maxUsageCount: Number.POSITIVE_INFINITY,
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 10,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream).not.toEmitAnything();
    });

    it("should let you handle multiple polled queries and unsubscribe from one of them", async () => {
      const query1 = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const query2 = gql`
        query {
          person {
            name
          }
        }
      `;
      const data11 = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const data12 = {
        author: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const data13 = {
        author: {
          firstName: "Jolly",
          lastName: "Smith",
        },
      };
      const data14 = {
        author: {
          firstName: "Jared",
          lastName: "Smith",
        },
      };
      const data21 = {
        person: {
          name: "Jane Smith",
        },
      };
      const data22 = {
        person: {
          name: "Josey Smith",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query: query1 },
            result: { data: data11 },
          },
          {
            request: { query: query1 },
            result: { data: data12 },
          },
          {
            request: { query: query1 },
            result: { data: data13 },
          },
          {
            request: { query: query1 },
            result: { data: data14 },
          },
          {
            request: { query: query2 },
            result: { data: data21 },
          },
          {
            request: { query: query2 },
            result: { data: data22 },
          },
        ]),
      });
      let handle1Count = 0;
      let handleCount = 0;
      let setMilestone = false;

      const subscription1 = client
        .watchQuery({
          query: query1,
          pollInterval: 150,
          notifyOnNetworkStatusChange: false,
        })
        .subscribe({
          next() {
            handle1Count++;
            handleCount++;
            if (handle1Count > 1 && !setMilestone) {
              subscription1.unsubscribe();
              setMilestone = true;
            }
          },
        });

      const subscription2 = client
        .watchQuery({
          query: query2,
          pollInterval: 2000,
          notifyOnNetworkStatusChange: false,
        })
        .subscribe({
          next() {
            handleCount++;
          },
        });

      await wait(400);

      expect(handleCount).toBe(3);
      subscription1.unsubscribe();
      subscription2.unsubscribe();
    });

    it("allows you to unsubscribe from polled queries", async () => {
      const query = gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "1",
      };

      const data1 = {
        people_one: {
          name: "Luke Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Luke Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: data1 },
          },
          {
            request: { query, variables },
            result: { data: data2 },
          },
          {
            request: { query, variables },
            result: () => {
              throw new Error("Should not fetch again");
            },
          },
        ]),
      });
      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 50,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      stream.unsubscribe();

      // Ensure polling has stopped by ensuring the error is not thrown from the mocks
      await wait(60);
    });

    it("allows you to unsubscribe from polled query errors", async () => {
      const query = gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "1",
      };

      const data1 = {
        people_one: {
          name: "Luke Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Luke Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: data1 },
          },
          {
            request: { query, variables },
            error: new Error("Network error"),
          },
          {
            request: { query, variables },
            result: { data: data2 },
          },
          {
            request: { query, variables },
            result: () => {
              throw new Error("Should not fetch again");
            },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 50,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        error: new Error("Network error"),
        loading: false,
        networkStatus: NetworkStatus.error,
        partial: false,
      });

      stream.unsubscribe();

      // Ensure polling has stopped by ensuring the error is not thrown from the mocks
      await wait(200);
    });

    it("exposes a way to start a polling query", async () => {
      const query = gql`
        query fetchLuke($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "1",
      };

      const data1 = {
        people_one: {
          name: "Luke Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Luke Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink(
          [
            {
              request: { query, variables },
              result: { data: data1 },
            },
            {
              request: { query, variables },
              result: { data: data2 },
            },
          ],
          { showWarnings: false }
        ),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      observable.startPolling(50);
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("exposes a way to stop a polling query", async () => {
      const query = gql`
        query fetchLeia($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "2",
      };

      const data1 = {
        people_one: {
          name: "Leia Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Leia Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: data1 },
          },
          {
            request: { query, variables },
            result: { data: data2 },
          },
        ]),
      });
      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 50,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      observable.stopPolling();

      await expect(stream).not.toEmitAnything();
    });

    it("stopped polling queries still get updates", async () => {
      const query = gql`
        query fetchLeia($id: String) {
          people_one(id: $id) {
            name
          }
        }
      `;

      const variables = {
        id: "2",
      };

      const data1 = {
        people_one: {
          name: "Leia Skywalker",
        },
      };

      const data2 = {
        people_one: {
          name: "Leia Skywalker has a new name",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink(
          [
            {
              request: { query, variables },
              result: { data: data1 },
            },
            {
              request: { query, variables },
              result: { data: data2 },
            },
          ],
          { showWarnings: false }
        ),
      });

      const observable = client.watchQuery({
        query,
        variables,
        pollInterval: 50,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      observable.stopPolling();

      const result = await client.query({
        query,
        variables,
        fetchPolicy: "network-only",
      });

      expect(result).toStrictEqualTyped({ data: data2 });
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });
  });

  describe("store resets", () => {
    it("returns a promise resolving when all queries have been refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const dataChanged = {
        author: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const query2 = gql`
        query {
          author2 {
            firstName
            lastName
          }
        }
      `;

      const data2 = {
        author2: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const data2Changed = {
        author2: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query: query2 },
            result: { data: data2 },
          },
          {
            request: { query },
            result: { data: dataChanged },
          },
          {
            request: { query: query2 },
            result: { data: data2Changed },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const observable2 = client.watchQuery({ query: query2 });

      const stream = new ObservableStream(observable);
      const stream2 = new ObservableStream(observable2);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(stream2).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream2).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.resetStore();

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: dataChanged,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable2.getCurrentResult()).toStrictEqualTyped({
        data: data2Changed,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should change the store state to an empty state", () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      void client.resetStore();

      expect(client.cache.extract()).toEqual({});
      // TODO: Determine if we can drop this check against internal state and
      // replace it with something user-facing.
      expect(client["queryManager"].mutationStore).toEqual({});
    });

    it("should only refetch once when we store reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const data2 = {
        author: {
          firstName: "Johnny",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link: ApolloLink = new ApolloLink(
        (op) =>
          new Observable((observer) => {
            setTimeout(() => {
              timesFired += 1;
              if (timesFired > 1) {
                observer.next({ data: data2 });
              } else {
                observer.next({ data });
              }
              observer.complete();
            });
          })
      );
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);
      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(1);

      // reset the store after data has returned
      void client.resetStore();

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: true,
      });

      // only refetch once and make sure data has changed
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(2);

      await expect(stream).not.toEmitAnything();
    });

    it("should not refetch torn-down queries", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link: ApolloLink = ApolloLink.from([
        new ApolloLink(
          () =>
            new Observable((observer) => {
              timesFired += 1;
              observer.next({ data });
            })
        ),
      ]);

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      stream.unsubscribe();

      expect(timesFired).toBe(1);

      void client.resetStore();
      await wait(50);

      expect(timesFired).toBe(1);
    });

    it("should not error when resetStore called", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link = ApolloLink.from([
        new ApolloLink(
          () =>
            new Observable((observer) => {
              timesFired += 1;
              observer.next({ data });
              observer.complete();
              return;
            })
        ),
      ]);

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });

      const observable = client.watchQuery({
        query,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(1);

      void client.resetStore();

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(2);
    });

    it("should throw an error on an inflight fetch query if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
            delay: 10000, //i.e. forever
          },
        ]),
      });
      // TODO: Determine if there is a better way to test this.
      const promise = client["queryManager"].fetchQuery({
        query,
      });

      // Need to delay the reset at least until the fetchRequest method
      // has had a chance to enter this request into fetchQueryRejectFns.
      await wait(100);
      void client.resetStore();

      await expect(promise).rejects.toThrow(
        new InvariantError(
          "Store reset while query was in flight (not completed in link chain)"
        )
      );
    });

    it("should call refetch on a mocked Observable if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
        ]),
      });
      const obs = client.watchQuery({ query });
      obs.subscribe({});
      obs.refetch = jest.fn();

      void client.resetStore();

      await wait(0);

      expect(obs.refetch).toHaveBeenCalledTimes(1);
    });

    it("should not call refetch on a cache-only Observable if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "cache-only",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.resetStore();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should not call refetch on a standby Observable if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "standby",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.resetStore();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should not call refetch on a non-subscribed Observable if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.resetStore();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should throw an error on an inflight query() if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const link = new ApolloLink(
        () =>
          new Observable((observer) => {
            // reset the store as soon as we hear about the query
            void client.resetStore();
            observer.next({ data });
            return;
          })
      );

      const client = new ApolloClient({ cache: new InMemoryCache(), link });

      await expect(client.query({ query })).rejects.toThrow(
        new InvariantError(
          "Store reset while query was in flight (not completed in link chain)"
        )
      );
    });

    it("should throw an error on an inflight ObservableQuery if the store is reset", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const link = new ApolloLink(
        () =>
          new Observable((observer) => {
            // reset the store as soon as we hear about the query
            void client.resetStore();
            observer.next({ data });
            return;
          })
      );

      const client = new ApolloClient({ cache: new InMemoryCache(), link });

      await expect(client.watchQuery({ query }).reobserve()).rejects.toThrow(
        new InvariantError(
          "Store reset while query was in flight (not completed in link chain)"
        )
      );
    });
  });

  describe("refetching observed queries", () => {
    it("returns a promise resolving when all queries have been refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const dataChanged = {
        author: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const query2 = gql`
        query {
          author2 {
            firstName
            lastName
          }
        }
      `;

      const data2 = {
        author2: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const data2Changed = {
        author2: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query: query2 },
            result: { data: data2 },
          },
          {
            request: { query },
            result: { data: dataChanged },
          },
          {
            request: { query: query2 },
            result: { data: data2Changed },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const observable2 = client.watchQuery({ query: query2 });

      const stream = new ObservableStream(observable);
      const stream2 = new ObservableStream(observable2);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(stream2).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream2).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.refetchObservableQueries();

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: dataChanged,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable2.getCurrentResult()).toStrictEqualTyped({
        data: data2Changed,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should only refetch once when we refetch observable queries", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const data2 = {
        author: {
          firstName: "Johnny",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link = new ApolloLink(
        (op) =>
          new Observable((observer) => {
            setTimeout(() => {
              timesFired += 1;
              if (timesFired > 1) {
                observer.next({ data: data2 });
              } else {
                observer.next({ data });
              }
              observer.complete();
            });
          })
      );
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(1);

      // refetch the observed queries after data has returned
      void client.refetchObservableQueries();

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });

      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(2);
    });

    it("should not refetch torn-down queries", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link = ApolloLink.from([
        new ApolloLink(
          () =>
            new Observable((observer) => {
              timesFired += 1;
              observer.next({ data });
              return;
            })
        ),
      ]);

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(1);

      stream.unsubscribe();
      void client.refetchObservableQueries();

      await wait(50);

      expect(timesFired).toBe(1);
    });

    it("should not error after refetchObservableQueries", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      let timesFired = 0;
      const link = ApolloLink.from([
        new ApolloLink(
          () =>
            new Observable((observer) => {
              timesFired += 1;
              observer.next({ data });
              observer.complete();
            })
        ),
      ]);

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });

      const observable = client.watchQuery({
        query,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(1);

      void client.refetchObservableQueries();

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(timesFired).toBe(2);

      await expect(stream).not.toEmitAnything();
    });

    it("should NOT throw an error on an inflight fetch query if the observable queries are refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
            delay: 100,
          },
        ]),
      });
      // TODO: Determine if there is a better way to test this
      const promise = client["queryManager"].fetchQuery({
        query,
      });
      void client.refetchObservableQueries();

      await expect(promise).resolves.toBeTruthy();
    });

    it("should call refetch on a mocked Observable if the observed queries are refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
        ]),
      });

      const obs = client.watchQuery({ query });
      obs.subscribe({});
      obs.refetch = jest.fn();

      void client.refetchObservableQueries();

      await wait(0);

      expect(obs.refetch).toHaveBeenCalledTimes(1);
    });

    it("should not call refetch on a cache-only Observable if the observed queries are refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "cache-only",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.refetchObservableQueries();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should not call refetch on a standby Observable if the observed queries are refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "standby",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.refetchObservableQueries();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should refetch on a standby Observable if the observed queries are refetched and the includeStandby parameter is set to true", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "standby",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      const includeStandBy = true;
      void client.refetchObservableQueries(includeStandBy);

      await wait(50);

      expect(refetchCount).toEqual(1);
    });

    it("should not call refetch on a cache-only Observable if the observed queries are refetched and the includeStandby parameter is set to true", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
        fetchPolicy: "cache-only",
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.subscribe({});
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      const includeStandBy = true;
      void client.refetchObservableQueries(includeStandBy);

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should not call refetch on a non-subscribed Observable", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([]),
      });

      const options = {
        query,
      } as ApolloClient.WatchQueryOptions;

      let refetchCount = 0;

      const obs = client.watchQuery(options);
      obs.refetch = () => {
        ++refetchCount;
        return null as never;
      };

      void client.refetchObservableQueries();

      await wait(50);

      expect(refetchCount).toEqual(0);
    });

    it("should NOT throw an error on an inflight query() if the observed queries are refetched", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const link = new ApolloLink(
        () =>
          new Observable((observer) => {
            // refetch observed queries as soon as we hear about the query
            void client.refetchObservableQueries();
            observer.next({ data });
            observer.complete();
          })
      );

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link,
      });

      await expect(client.query({ query })).resolves.toBeTruthy();
    });
  });

  describe("refetching specified queries", () => {
    it("returns a promise resolving when all queries have been refetched", async () => {
      const query = gql`
        query GetAuthor {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const dataChanged = {
        author: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const query2 = gql`
        query GetAuthor2 {
          author2 {
            firstName
            lastName
          }
        }
      `;

      const data2 = {
        author2: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const data2Changed = {
        author2: {
          firstName: "John changed",
          lastName: "Smith",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query: query2 },
            result: { data: data2 },
          },
          {
            request: { query },
            result: { data: dataChanged },
          },
          {
            request: { query: query2 },
            result: { data: data2Changed },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const observable2 = client.watchQuery({ query: query2 });

      const stream = new ObservableStream(observable);
      const stream2 = new ObservableStream(observable2);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(stream2).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      await expect(stream2).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.refetchQueries({
        include: ["GetAuthor", "GetAuthor2"],
      });

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: dataChanged,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable2.getCurrentResult()).toStrictEqualTyped({
        data: data2Changed,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });
  });

  describe("loading state", () => {
    it("should be passed as false if we are not watching a query", async () => {
      const query = gql`
        query {
          fortuneCookie
        }
      `;
      const data = {
        fortuneCookie: "Buy it",
      };
      const result = await new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
        ]),
      }).query({ query });

      expect(result).toStrictEqualTyped({ data });
    });

    it("should be passed to the observer as true if we are returning partial data", async () => {
      const fortuneCookie =
        "You must stick to your goal but rethink your approach";
      const primeQuery = gql`
        query {
          fortuneCookie
        }
      `;
      const primeData = { fortuneCookie };

      const author = { name: "John" };
      const query = gql`
        query {
          fortuneCookie
          author {
            name
          }
        }
      `;
      const fullData = { fortuneCookie, author };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data: fullData },
            delay: 5,
          },
          {
            request: { query: primeQuery },
            result: { data: primeData },
          },
        ]),
      });

      await client.query({ query: primeQuery });

      const observable = client.watchQuery({
        query,
        returnPartialData: true,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: primeData,
        dataState: "partial",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(stream).toEmitTypedValue({
        data: fullData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should be passed to the observer as false if we are returning all the data", async () => {
      const stream = getObservableStream({
        query: gql`
          query {
            author {
              firstName
              lastName
            }
          }
        `,
        result: {
          data: {
            author: {
              firstName: "John",
              lastName: "Smith",
            },
          },
        },
      });

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data: { author: { firstName: "John", lastName: "Smith" } },
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("will update on `resetStore`", async () => {
      const testQuery = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data1 = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const data2 = {
        author: {
          firstName: "John",
          lastName: "Smith 2",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query: testQuery },
            result: { data: data1 },
          },
          {
            request: { query: testQuery },
            result: { data: data2 },
          },
        ]),
      });

      const stream = new ObservableStream(
        client.watchQuery({
          query: testQuery,
          notifyOnNetworkStatusChange: false,
        })
      );

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await wait(0);
      void client.resetStore();

      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(stream).not.toEmitAnything();
    });

    it("will be true when partial data may be returned", async () => {
      const query1 = gql`
        {
          a {
            x1
            y1
            z1
          }
        }
      `;
      const query2 = gql`
        {
          a {
            x1
            y1
            z1
          }
          b {
            x2
            y2
            z2
          }
        }
      `;
      const data1 = {
        a: { x1: 1, y1: 2, z1: 3 },
      };
      const data2 = {
        a: { x1: 1, y1: 2, z1: 3 },
        b: { x2: 3, y2: 2, z2: 1 },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query: query1 },
            result: { data: data1 },
          },
          {
            request: { query: query2 },
            result: { data: data2 },
            delay: 5,
          },
        ]),
      });

      const result1 = await client.query({ query: query1 });
      expect(result1).toStrictEqualTyped({ data: data1 });

      const observable = client.watchQuery({
        query: query2,
        returnPartialData: true,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: data1,
        dataState: "partial",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(stream).toEmitTypedValue({
        data: data2,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(stream).not.toEmitAnything();
    });
  });

  describe("refetchQueries", () => {
    it("should refetch the right query when a result is successfully returned", async () => {
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const variables = { id: "1234" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });
      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      void client.mutate({ mutation, refetchQueries: ["getAuthors"] });

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should not warn and continue when an unknown query name is asked to refetch", async () => {
      using _ = spyOnConsole("warn");
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink(
          [
            {
              request: { query },
              result: { data },
            },
            {
              request: { query },
              result: { data: secondReqData },
            },
            {
              request: { query: mutation },
              result: { data: mutationData },
            },
          ],
          { showWarnings: false }
        ),
      });
      const observable = client.watchQuery({
        query,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      void client.mutate({
        mutation,
        refetchQueries: ["fakeQuery", "getAuthors"],
      });

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(console.warn).toHaveBeenCalledWith(
        'Unknown query named "%s" requested in refetchQueries options.include array',
        "fakeQuery"
      );
    });

    it("should ignore (with warning) a query named in refetchQueries that has no active subscriptions", async () => {
      using _ = spyOnConsole("warn");
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      stream.unsubscribe();
      await client.mutate({
        mutation,
        refetchQueries: ["getAuthors"],
      });

      expect(console.warn).toHaveBeenLastCalledWith(
        'Unknown query named "%s" requested in refetchQueries options.include array',
        "getAuthors"
      );
    });

    it("should ignore (with warning) a document node in refetchQueries that has no active subscriptions", async () => {
      using _ = spyOnConsole("warn");
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      stream.unsubscribe();

      // The subscription has been stopped already
      await client.mutate({
        mutation,
        refetchQueries: [query],
      });

      expect(console.warn).toHaveBeenLastCalledWith(
        'Unknown query named "%s" requested in refetchQueries options.include array',
        "getAuthors"
      );
    });

    it("should ignore (with warning) a document node containing an anonymous query in refetchQueries that has no active subscriptions", async () => {
      using _ = spyOnConsole("warn");
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });

      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      stream.unsubscribe();

      // The subscription has been stopped already
      await client.mutate({
        mutation,
        refetchQueries: [query],
      });

      expect(console.warn).toHaveBeenLastCalledWith(
        "Unknown anonymous query requested in refetchQueries options.include array"
      );
    });

    it("also works with a query document and variables", async () => {
      const mutation = gql`
        mutation changeAuthorName($id: ID!) {
          changeAuthorName(newName: "Jack Smith", id: $id) {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };
      const mutationVariables = { id: "2345" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
            delay: 10,
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
            delay: 100,
          },
          {
            request: { query: mutation, variables: mutationVariables },
            result: { data: mutationData },
            delay: 10,
          },
        ]),
      });
      const observable = client.watchQuery({ query, variables });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,
        variables: mutationVariables,
        refetchQueries: [{ query, variables }],
      });

      await expect(stream).toEmitTypedValue(
        {
          data: secondReqData,
          dataState: "complete",
          loading: false,
          networkStatus: NetworkStatus.ready,
          partial: false,
        },
        { timeout: 150 }
      );
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(stream).not.toEmitAnything();
    });

    it("also works with a query document node", async () => {
      const mutation = gql`
        mutation changeAuthorName($id: ID!) {
          changeAuthorName(newName: "Jack Smith", id: $id) {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };
      const mutationVariables = { id: "2345" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
            delay: 10,
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
            delay: 100,
          },
          {
            request: { query: mutation, variables: mutationVariables },
            result: { data: mutationData },
            delay: 10,
          },
        ]),
      });
      const observable = client.watchQuery({ query, variables });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,
        variables: mutationVariables,
        refetchQueries: [query],
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });

      await expect(stream).toEmitTypedValue(
        {
          data: secondReqData,
          dataState: "complete",
          loading: false,
          networkStatus: NetworkStatus.ready,
          partial: false,
        },
        { timeout: 150 }
      );
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(stream).not.toEmitAnything();
    });

    it("also works with different references of a same query document node", async () => {
      const mutation = gql`
        mutation changeAuthorName($id: ID!) {
          changeAuthorName(newName: "Jack Smith", id: $id) {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };
      const mutationVariables = { id: "2345" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
            delay: 10,
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
            delay: 100,
          },
          {
            request: { query: mutation, variables: mutationVariables },
            result: { data: mutationData },
            delay: 10,
          },
        ]),
      });
      const observable = client.watchQuery({ query, variables });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,
        variables: mutationVariables,
        // spread the query into a new object to simulate multiple instances
        refetchQueries: [{ ...query }],
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });

      await expect(stream).toEmitTypedValue(
        {
          data: secondReqData,
          dataState: "complete",
          loading: false,
          networkStatus: NetworkStatus.ready,
          partial: false,
        },
        { timeout: 150 }
      );
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(stream).not.toEmitAnything();
    });

    it("also works with a conditional function that returns false", async () => {
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      const conditional = jest.fn(() => []);
      await client.mutate({ mutation, refetchQueries: conditional });

      expect(conditional).toHaveBeenCalledTimes(1);
      expect(conditional).toHaveBeenCalledWith(
        expect.objectContaining({ data: mutationData })
      );
    });

    it("also works with a conditional function that returns an array of refetches", async () => {
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors {
          author {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
          {
            request: { query },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });
      const observable = client.watchQuery({ query });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      const conditional = jest.fn(() => [{ query }]);
      await client.mutate({ mutation, refetchQueries: conditional });

      expect(conditional).toHaveBeenCalledTimes(1);
      expect(conditional).toHaveBeenCalledWith(
        expect.objectContaining({ data: mutationData })
      );

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should refetch using the original query context (if any)", async () => {
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const variables = { id: "1234" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });

      const headers = {
        someHeader: "some value",
      };
      const observable = client.watchQuery({
        query,
        variables,
        context: {
          headers,
        },
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitNext();

      void client.mutate({
        mutation,
        refetchQueries: ["getAuthors"],
      });

      await expect(stream).toEmitNext();

      const context = (client.link as MockApolloLink).operation!.getContext();
      expect(context.headers).not.toBeUndefined();
      expect(context.headers.someHeader).toEqual(headers.someHeader);
    });

    it("should refetch using the specified context, if provided", async () => {
      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;
      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const variables = { id: "1234" };
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      const headers = {
        someHeader: "some value",
      };

      await expect(stream).toEmitNext();

      await client.mutate({
        mutation,
        refetchQueries: [
          {
            query,
            variables,
            context: {
              headers,
            },
          },
        ],
      });

      await expect(stream).toEmitNext();

      const context = (client.link as MockApolloLink).operation!.getContext();
      expect(context.headers).not.toBeUndefined();
      expect(context.headers.someHeader).toEqual(headers.someHeader);
    });

    it("should not refetch queries with variablesUnknown: true until they have been executed (via reobserve with new fetchPolicy)", async () => {
      const query = gql`
        query getAuthor($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const variables = { id: "1234" };

      const operationSubject = new Subject<ApolloLink.Operation>();
      const link = new MockSubscriptionLink();
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink((operation, forward) => {
          operationSubject.next(operation);
          return forward(operation);
        }).concat(link),
      });

      const operationStream = new ObservableStream(operationSubject);
      const observable = client.watchQuery({
        query,
        variables,
        fetchPolicy: "standby",
        [variablesUnknownSymbol]: true,
      });
      const stream = new ObservableStream(observable);
      await expect(stream).not.toEmitAnything();
      await expect(operationStream).not.toEmitAnything();
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: undefined,
        dataState: "empty",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: true,
      });

      await client.refetchQueries({ include: [query] });
      await expect(stream).not.toEmitAnything();
      await expect(operationStream).not.toEmitAnything();
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: undefined,
        dataState: "empty",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: true,
      });

      void observable.reobserve({ fetchPolicy: "cache-first" });

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });
      await expect(operationStream).toEmitNext();
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      link.simulateResult({ result: { data } }, true);
      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      void client.refetchQueries({ include: [query] });
      await expect(stream).toEmitSimilarValue({
        expected: (previous) => ({
          ...previous,
          loading: true,
          networkStatus: NetworkStatus.refetch,
        }),
      });
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });
      await expect(operationStream).toEmitNext();

      link.simulateResult({ result: { data: secondReqData } }, true);

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should not refetch queries with variablesUnknown: true until they have been executed (via manual refetch)", async () => {
      const query = gql`
        query getAuthor($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;
      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };
      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };
      const variables = { id: "1234" };

      const operationSubject = new Subject<ApolloLink.Operation>();
      const link = new MockSubscriptionLink();
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink((operation, forward) => {
          operationSubject.next(operation);
          return forward(operation);
        }).concat(link),
      });

      const operationStream = new ObservableStream(operationSubject);
      const observable = client.watchQuery({
        query,
        variables,
        fetchPolicy: "standby",
        [variablesUnknownSymbol]: true,
      });

      // since a `standby` query never emits anything, even when refetched manually,
      // we just use this to subscribe but don't consume values
      using stream = new ObservableStream(observable);
      await expect(operationStream).not.toEmitAnything();

      await client.refetchQueries({ include: [query] });
      await expect(operationStream).not.toEmitAnything();

      void observable.refetch();
      await expect(operationStream).toEmitNext();
      link.simulateResult({ result: { data } }, true);

      // wait a tick to avoid query deduplication
      await wait(0);

      void client.refetchQueries({ include: [query] });
      await expect(operationStream).toEmitNext();
      link.simulateResult({ result: { data: secondReqData } }, true);

      await expect(stream).not.toEmitAnything();
    });
  });

  describe("onQueryUpdated", () => {
    const mutation = gql`
      mutation changeAuthorName {
        changeAuthorName(newName: "Jack Smith") {
          firstName
          lastName
        }
      }
    `;

    const mutationData = {
      changeAuthorName: {
        firstName: "Jack",
        lastName: "Smith",
      },
    };

    const query = gql`
      query getAuthors($id: ID!) {
        author(id: $id) {
          firstName
          lastName
        }
      }
    `;

    const data = {
      author: {
        firstName: "John",
        lastName: "Smith",
      },
    };

    const secondReqData = {
      author: {
        firstName: "Jane",
        lastName: "Johnson",
      },
    };

    const variables = { id: "1234" };

    function makeClient() {
      return new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
        ]),
      });
    }

    it("should refetch the right query when a result is successfully returned", async () => {
      const client = makeClient();

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      let finishedRefetch = false;

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,

        update(cache) {
          cache.modify({
            fields: {
              author(_, { INVALIDATE }) {
                return INVALIDATE;
              },
            },
          });
        },

        async onQueryUpdated(obsQuery) {
          expect(obsQuery.options.query).toBe(query);
          const result = await obsQuery.refetch();

          // Wait a bit to make sure the mutation really awaited the
          // refetching of the query.
          await wait(100);
          finishedRefetch = true;
          return result;
        },
      });

      expect(finishedRefetch).toBe(true);

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should refetch using the original query context (if any)", async () => {
      const client = makeClient();

      const headers = {
        someHeader: "some value",
      };

      const observable = client.watchQuery({
        query,
        variables,
        context: {
          headers,
        },
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      void client.mutate({
        mutation,

        update(cache) {
          cache.modify({
            fields: {
              author(_, { INVALIDATE }) {
                return INVALIDATE;
              },
            },
          });
        },

        onQueryUpdated(obsQuery) {
          expect(obsQuery.options.query).toBe(query);
          return obsQuery.refetch();
        },
      });

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      const context = (client.link as MockApolloLink).operation!.getContext();
      expect(context.headers).not.toBeUndefined();
      expect(context.headers.someHeader).toEqual(headers.someHeader);
    });

    it("should refetch using the specified context, if provided", async () => {
      const client = makeClient();

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      const headers = {
        someHeader: "some value",
      };

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      void client.mutate({
        mutation,

        update(cache) {
          cache.evict({ fieldName: "author" });
        },

        onQueryUpdated(obsQuery) {
          expect(obsQuery.options.query).toBe(query);
          return obsQuery.reobserve({
            fetchPolicy: "network-only",
            context: {
              ...obsQuery.options.context,
              headers,
            },
          });
        },
      });

      await expect(stream).toEmitTypedValue({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      const context = (client.link as MockApolloLink).operation!.getContext();
      expect(context.headers).not.toBeUndefined();
      expect(context.headers.someHeader).toEqual(headers.someHeader);
    });
  });

  describe("awaitRefetchQueries", () => {
    it("should not wait for `refetchQueries` to complete before resolving the mutation, when `awaitRefetchQueries` is undefined", async () => {
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;

      const queryData = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;

      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };

      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: queryData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: queryData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({ mutation, refetchQueries: ["getAuthors"] });

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: queryData,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });
    });

    it("should not wait for `refetchQueries` to complete before resolving the mutation, when `awaitRefetchQueries` is false", async () => {
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;

      const queryData = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;

      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };

      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: queryData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: queryData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,
        refetchQueries: ["getAuthors"],
        awaitRefetchQueries: false,
      });

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: queryData,
        dataState: "complete",
        loading: true,
        networkStatus: NetworkStatus.refetch,
        partial: false,
      });
    });

    it("should wait for `refetchQueries` to complete before resolving the mutation, when `awaitRefetchQueries` is `true`", async () => {
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;

      const queryData = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;

      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };

      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: queryData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: queryData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await client.mutate({
        mutation,
        refetchQueries: ["getAuthors"],
        awaitRefetchQueries: true,
      });

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data: secondReqData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });

    it("should allow catching errors from `refetchQueries` when `awaitRefetchQueries` is `true`", async () => {
      const query = gql`
        query getAuthors($id: ID!) {
          author(id: $id) {
            firstName
            lastName
          }
        }
      `;

      const queryData = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const mutation = gql`
        mutation changeAuthorName {
          changeAuthorName(newName: "Jack Smith") {
            firstName
            lastName
          }
        }
      `;

      const mutationData = {
        changeAuthorName: {
          firstName: "Jack",
          lastName: "Smith",
        },
      };

      const secondReqData = {
        author: {
          firstName: "Jane",
          lastName: "Johnson",
        },
      };

      const variables = { id: "1234" };
      const refetchError = new Error("Refetch failed");

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query, variables },
            result: { data: queryData },
          },
          {
            request: { query: mutation },
            result: { data: mutationData },
          },
          {
            request: { query, variables },
            result: { data: secondReqData },
            error: refetchError,
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        variables,
        notifyOnNetworkStatusChange: false,
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: queryData,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      await expect(
        client.mutate({
          mutation,
          refetchQueries: ["getAuthors"],
          awaitRefetchQueries: true,
        })
      ).rejects.toThrow(refetchError);

      await expect(stream).toEmitTypedValue({
        data: queryData,
        dataState: "complete",
        error: refetchError,
        loading: false,
        networkStatus: NetworkStatus.error,
        partial: false,
      });
    });
  });

  describe("store watchers", () => {
    it("does not fill up the store on resolved queries", async () => {
      const query1 = gql`
        query One {
          one
        }
      `;
      const query2 = gql`
        query Two {
          two
        }
      `;
      const query3 = gql`
        query Three {
          three
        }
      `;
      const query4 = gql`
        query Four {
          four
        }
      `;

      const link = new MockLink([
        { request: { query: query1 }, result: { data: { one: 1 } } },
        { request: { query: query2 }, result: { data: { two: 2 } } },
        { request: { query: query3 }, result: { data: { three: 3 } } },
        { request: { query: query4 }, result: { data: { four: 4 } } },
      ]);
      const cache = new InMemoryCache();

      const client = new ApolloClient({ cache, link });

      await client.query({ query: query1 });
      await client.query({ query: query2 });
      await client.query({ query: query3 });
      await client.query({ query: query4 });
      await wait(10);

      expect(cache["watches"].size).toBe(0);
    });
  });

  describe("`no-cache` handling", () => {
    it("should return a query result (if one exists) when a `no-cache` fetch policy is used", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data },
          },
        ]),
      });

      const observable = client.watchQuery({
        query,
        fetchPolicy: "no-cache",
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream).toEmitTypedValue({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      expect(observable.getCurrentResult()).toStrictEqualTyped({
        data,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });
    });
  });

  describe("client awareness", () => {
    it("ClientAwarenessLink should pick up configuration on `ApolloClientOptions`", async () => {
      const query = gql`
        query {
          author {
            firstName
            lastName
          }
        }
      `;

      const data = {
        author: {
          firstName: "John",
          lastName: "Smith",
        },
      };

      const link = new MockLink([
        {
          request: { query },
          result: { data },
        },
      ]);
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ClientAwarenessLink().concat(link),
        clientAwareness: {
          name: "Test",
          version: "1.0.0",
        },
      });

      const observable = client.watchQuery({
        query,
        fetchPolicy: "no-cache",
      });
      const stream = new ObservableStream(observable);

      await expect(stream).toEmitNext();

      const context = link.operation!.getContext();
      expect(context.headers).toStrictEqual({
        "apollographql-client-name": "Test",
        "apollographql-client-version": "1.0.0",
      });
    });
  });

  describe("queryDeduplication", () => {
    it("should be true when context is true, default is false and argument not provided", () => {
      const query = gql`
        query {
          author {
            firstName
          }
        }
      `;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: {
              data: {
                author: { __typename: "Author", firstName: "John" },
              },
            },
          },
        ]),
      });

      void client.query({ query, context: { queryDeduplication: true } });

      // TODO: Determine if there is a better way to assert this behavior
      // without reaching into internal state
      expect(
        client["queryManager"]["inFlightLinkObservables"].peek(
          print(addTypenameToDocument(query)),
          "{}"
        )
      ).toEqual({
        observable: expect.any(Observable),
        restart: expect.any(Function),
      });
    });

    it("should allow overriding global queryDeduplication: true to false", () => {
      const query = gql`
        query {
          author {
            firstName
          }
        }
      `;

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: {
              data: {
                author: { firstName: "John" },
              },
            },
          },
        ]),
        queryDeduplication: true,
      });

      void client.query({ query, context: { queryDeduplication: false } });

      // TODO: Determine if there is a better way to assert this behavior
      // without checking internal state
      expect(
        client["queryManager"]["inFlightLinkObservables"].peek(
          print(addTypenameToDocument(query)),
          "{}"
        )
      ).toBeUndefined();
    });
  });

  describe("missing cache field warnings", () => {
    let verbosity: ReturnType<typeof setVerbosity>;
    let spy: any;
    beforeEach(() => {
      verbosity = setVerbosity("debug");
      spy = jest.spyOn(console, "debug").mockImplementation();
    });

    afterEach(() => {
      setVerbosity(verbosity);
      spy.mockRestore();
    });

    it("should show missing cache result fields warning when returnPartialData is false", async () => {
      const query1 = gql`
        query {
          car {
            make
            model
            id
            __typename
          }
        }
      `;

      const query2 = gql`
        query {
          car {
            make
            model
            vin
            id
            __typename
          }
        }
      `;

      const data1 = {
        car: {
          make: "Ford",
          model: "Pinto",
          id: 123,
          __typename: "Car",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query: query1 },
            result: { data: data1 },
          },
        ]),
      });

      const observable1 = client.watchQuery({ query: query1 });
      const observable2 = client.watchQuery({
        query: query2,
        fetchPolicy: "cache-only",
        returnPartialData: false,
      });

      const stream1 = new ObservableStream(observable1);

      await expect(stream1).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream1).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      stream1.unsubscribe();

      const stream2 = new ObservableStream(observable2);

      await expect(stream2).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: true,
      });
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it("should not show missing cache result fields warning when returnPartialData is true", async () => {
      const query1 = gql`
        query {
          car {
            make
            model
            id
            __typename
          }
        }
      `;

      const query2 = gql`
        query {
          car {
            make
            model
            vin
            id
            __typename
          }
        }
      `;

      const data1 = {
        car: {
          make: "Ford",
          model: "Pinto",
          id: 123,
          __typename: "Car",
        },
      };

      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query: query1 },
            result: { data: data1 },
            delay: 20,
          },
        ]),
      });

      const observable1 = client.watchQuery({ query: query1 });
      const observable2 = client.watchQuery({
        query: query2,
        fetchPolicy: "cache-only",
        returnPartialData: true,
      });

      const stream1 = new ObservableStream(observable1);

      await expect(stream1).toEmitTypedValue({
        data: undefined,
        dataState: "empty",
        loading: true,
        networkStatus: NetworkStatus.loading,
        partial: true,
      });

      await expect(stream1).toEmitTypedValue({
        data: data1,
        dataState: "complete",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: false,
      });

      stream1.unsubscribe();

      const stream2 = new ObservableStream(observable2);

      await expect(stream2).toEmitTypedValue({
        data: data1,
        dataState: "partial",
        loading: false,
        networkStatus: NetworkStatus.ready,
        partial: true,
      });
      expect(spy).toHaveBeenCalledTimes(0);
    });
  });

  describe("defaultContext", () => {
    let _: any; // trash variable to throw away values when destructuring
    _ = _; // omit "'_' is declared but its value is never read." compiler warning

    it("ApolloClient and QueryManager share a `defaultContext` instance (default empty object)", () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });

      expect(client.defaultContext).toBe(client["queryManager"].defaultContext);
    });

    it("ApolloClient and QueryManager share a `defaultContext` instance (provided option)", () => {
      const defaultContext = {};
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
        defaultContext,
      });

      expect(client.defaultContext).toBe(defaultContext);
      expect(client["queryManager"].defaultContext).toBe(defaultContext);
    });

    it("`defaultContext` cannot be reassigned on the user-facing `ApolloClient`", () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });

      expect(() => {
        // @ts-ignore
        client.defaultContext = { query: { fetchPolicy: "cache-only" } };
      }).toThrow(/Cannot set property defaultContext/);
    });

    it.each([
      [
        "query",
        {
          method: "query",
          option: "query",
          document: gql`
            query {
              foo
            }
          `,
        },
      ],
      [
        "mutation",
        {
          method: "mutate",
          option: "mutation",
          document: gql`
            mutation {
              foo
            }
          `,
        },
      ],
    ] as const)(
      "`defaultContext` will be applied to the context of a %s",
      async (_, { method, option, document }) => {
        let context: any;
        const client = new ApolloClient({
          cache: new InMemoryCache(),
          link: new ApolloLink(
            (operation) =>
              new Observable((observer) => {
                ({ cache: _, ...context } = operation.getContext());
                observer.complete();
              })
          ),
          defaultContext: {
            foo: "bar",
          },
        });

        // @ts-ignore a bit too generic for TS
        client[method]({ [option]: document }).catch(() => {});

        expect(context.foo).toBe("bar");
      }
    );

    it("`defaultContext` will be applied to the context of a subscription", async () => {
      let context: any;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(
          (operation) =>
            new Observable((observer) => {
              ({ cache: _, ...context } = operation.getContext());
              observer.complete();
            })
        ),
        defaultContext: {
          foo: "bar",
        },
      });

      client
        .subscribe({
          query: gql`
            subscription {
              foo
            }
          `,
        })
        .subscribe(() => {});

      expect(context.foo).toBe("bar");
    });

    it("`ApolloClient.defaultContext` can be modified and changes will show up in future queries", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(
          (operation) =>
            new Observable((observer) => {
              observer.next({ data: { foo: operation.getContext().foo } });
              observer.complete();
            })
        ),
        defaultContext: {
          foo: "bar",
        },
      });

      // one query to "warm up" with an old value to make sure the value
      // isn't locked in at the first query or something
      await expect(
        client.query({
          query: gql`
            query {
              foo
            }
          `,
          fetchPolicy: "no-cache",
        })
      ).resolves.toStrictEqualTyped({ data: { foo: "bar" } });

      client.defaultContext.foo = "changed";

      await expect(
        client.query({
          query: gql`
            query {
              foo
            }
          `,
          fetchPolicy: "no-cache",
        })
      ).resolves.toStrictEqualTyped({ data: { foo: "changed" } });
    });

    it("`defaultContext` will be shallowly merged with explicit context", async () => {
      let context: any;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(
          (operation) =>
            new Observable((observer) => {
              ({ cache: _, ...context } = operation.getContext());
              observer.next({ data: null });
              observer.complete();
            })
        ),
        defaultContext: {
          foo: { bar: "baz" },
          a: { b: "c" },
        },
      });

      await client.query({
        query: gql`
          query {
            foo
          }
        `,
        fetchPolicy: "no-cache",
        context: {
          a: { x: "y" },
        },
      });

      expect(context).toEqual(
        expect.objectContaining({
          foo: { bar: "baz" },
          a: { b: undefined, x: "y" },
        })
      );
    });

    it("`defaultContext` will be shallowly merged with context from `defaultOptions.query.context", async () => {
      let context: any;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(
          (operation) =>
            new Observable((observer) => {
              ({ cache: _, ...context } = operation.getContext());
              observer.next({ data: null });
              observer.complete();
            })
        ),
        defaultContext: {
          foo: { bar: "baz" },
          a: { b: "c" },
        },
        defaultOptions: {
          query: {
            context: {
              a: { x: "y" },
            },
          },
        },
      });

      await client.query({
        query: gql`
          query {
            foo
          }
        `,
        fetchPolicy: "no-cache",
      });

      expect(context.foo).toStrictEqual({ bar: "baz" });
      expect(context.a).toStrictEqual({ x: "y" });
    });

    it(
      "document existing behavior: `defaultOptions.query.context` will be " +
        "completely overwritten by, not merged with, explicit context",
      async () => {
        let context: any;
        const client = new ApolloClient({
          cache: new InMemoryCache(),
          link: new ApolloLink(
            (operation) =>
              new Observable((observer) => {
                ({ cache: _, ...context } = operation.getContext());
                observer.next({ data: null });
                observer.complete();
              })
          ),
          defaultOptions: {
            query: {
              context: {
                foo: { bar: "baz" },
              },
            },
          },
        });

        await client.query({
          query: gql`
            query {
              foo
            }
          `,
          fetchPolicy: "no-cache",
          context: {
            a: { x: "y" },
          },
        });

        expect(context.a).toStrictEqual({ x: "y" });
        expect(context.foo).toBeUndefined();
      }
    );
  });

  describe("forbidden field alias names", () => {
    it("`ApolloClient.query` throws when encountering a query that aliases another field to `__typename`", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });
      const query = gql`
        query Test {
          __typename: hello
        }
      `;
      expect(() => client.query({ query })).toThrow(
        new InvariantError(
          '`__typename` is a forbidden field alias name in the selection set for field `hello` in query "Test".'
        )
      );
    });

    it("`ApolloClient.query` throws when encountering a query that aliases another field to `__ac_*`", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });
      const query = gql`
        query Test {
          foo {
            __ac_foo: hello
          }
        }
      `;
      expect(() => client.query({ query })).toThrow(
        new InvariantError(
          '`__ac_foo` is a forbidden field alias name in the selection set for field `foo.hello` in query "Test".'
        )
      );
    });

    it("Aliasing `__typename` to `__typename` is, while weird, not forbidden.", async () => {
      const query = gql`
        query Test {
          __typename: __typename
        }
      `;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: { data: {} },
          },
        ]),
      });

      expect(await client.query({ query })).toStrictEqualTyped({
        data: { __typename: "Query" },
      });
    });

    it("`ApolloClient.watchQuery` throws when encountering a query that aliases another field to `__typename`", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });
      const query = gql`
        query Test {
          hello {
            __typename: world
          }
        }
      `;
      expect(() => client.watchQuery({ query })).toThrow(
        new InvariantError(
          '`__typename` is a forbidden field alias name in the selection set for field `hello.world` in query "Test".'
        )
      );
    });

    it("calling `ObservableQuery.fetchMore` throws when encountering a query that aliases another field to `__typename`", async () => {
      const query = gql`
        query Test {
          hello {
            __typename
            world
          }
        }
      `;
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new MockLink([
          {
            request: { query },
            result: {
              data: { hello: { world: "Hello World", __typename: "Hello" } },
            },
          },
        ]),
      });
      const observable = client.watchQuery({ query });
      observable.subscribe({});
      expect(() =>
        observable.fetchMore({
          query: gql`
            query Test {
              hello {
                __typename: fetchMore
                world
              }
            }
          `,
        })
      ).toThrow(
        new InvariantError(
          '`__typename` is a forbidden field alias name in the selection set for field `hello.fetchMore` in query "Test".'
        )
      );
    });

    it("`ApolloClient.mutate` throws when encountering a query that aliases another field to `__typename`", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });
      const mutation = gql`
        mutation AddTestUser {
          addUser(id: 5) {
            hello {
              __typename: world
            }
          }
        }
      `;
      expect(() => client.mutate({ mutation })).toThrow(
        new InvariantError(
          '`__typename` is a forbidden field alias name in the selection set for field `addUser.hello.world` in mutation "AddTestUser".'
        )
      );
    });

    it("`ApolloClient.subscribe` throws when encountering a query that aliases another field to `__typename`", async () => {
      const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: ApolloLink.empty(),
      });
      const query = gql`
        subscription Test {
          hello {
            __typename: world
          }
        }
      `;
      expect(() => client.subscribe({ query })).toThrow(
        new InvariantError(
          '`__typename` is a forbidden field alias name in the selection set for field `hello.world` in subscription "Test".'
        )
      );
    });
  });

  test("`client.watchQuery` should forward symbol keys on `options` even with `defaultOptions` present on `ApolloClient`", () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
      defaultOptions: {
        watchQuery: {},
      },
    });

    const obsQuery = client.watchQuery({
      query: gql`
        query Test {
          hello
        }
      `,
      [variablesUnknownSymbol]: true,
      fetchPolicy: "standby",
    });

    expect(obsQuery["variablesUnknown"]).toBe(true);
  });
});

describe.skip("type tests", () => {
  test("variables are optional and can be anything with an DocumentNode", () => {
    const query = gql``;
    const mutation = gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.watchQuery({ query });
    client.watchQuery({ query, variables: {} });
    client.watchQuery({ query, variables: { foo: "bar" } });
    client.watchQuery({ query, variables: { bar: "baz" } });

    void client.query({ query });
    void client.query({ query, variables: {} });
    void client.query({ query, variables: { foo: "bar" } });
    void client.query({ query, variables: { bar: "baz" } });

    client.subscribe({ query });
    client.subscribe({ query, variables: {} });
    client.subscribe({ query, variables: { foo: "bar" } });
    client.subscribe({ query, variables: { bar: "baz" } });

    void client.mutate({ mutation });
    void client.mutate({ mutation, variables: {} });
    void client.mutate({ mutation, variables: { foo: "bar" } });
    void client.mutate({ mutation, variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }> = gql``;
    const mutation: TypedDocumentNode<{ greeting: string }> = gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.watchQuery({ query });
    client.watchQuery({ query, variables: {} });
    client.watchQuery({ query, variables: undefined });
    client.watchQuery({ query, variables: { foo: "bar" } });
    client.watchQuery({ query, variables: { bar: "baz" } });

    void client.query({ query });
    void client.query({ query, variables: {} });
    void client.query({ query, variables: undefined });
    void client.query({ query, variables: { foo: "bar" } });
    void client.query({ query, variables: { bar: "baz" } });

    client.subscribe({ query });
    client.subscribe({ query, variables: {} });
    client.subscribe({ query, variables: undefined });
    client.subscribe({ query, variables: { foo: "bar" } });
    client.subscribe({ query, variables: { bar: "baz" } });

    void client.mutate({ mutation });
    void client.mutate({ mutation, variables: {} });
    void client.mutate({ mutation, variables: undefined });
    void client.mutate({ mutation, variables: { foo: "bar" } });
    void client.mutate({ mutation, variables: { bar: "baz" } });
  });

  test("variables are optional when TVariables are empty", () => {
    const query: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;
    const mutation: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.watchQuery({ query });
    client.watchQuery({ query, variables: {} });
    client.watchQuery({ query, variables: undefined });
    client.watchQuery({
      query,
      variables: {
        // @ts-expect-error unknown variables
        bar: "baz",
      },
    });

    void client.query({ query });
    void client.query({ query, variables: {} });
    void client.query({ query, variables: undefined });
    void client.query({
      query,
      variables: {
        // @ts-expect-error unknown variables
        bar: "baz",
      },
    });

    client.subscribe({ query });
    client.subscribe({ query, variables: {} });
    client.subscribe({ query, variables: undefined });
    client.subscribe({
      query,
      variables: {
        // @ts-expect-error unknown variables
        bar: "baz",
      },
    });

    void client.mutate({ mutation });
    void client.mutate({ mutation, variables: {} });
    void client.mutate({ mutation, variables: undefined });
    void client.mutate({
      mutation,
      variables: {
        // @ts-expect-error unknown variables
        bar: "baz",
      },
    });
  });

  test("is invalid when TVariables is never", () => {
    const query: TypedDocumentNode<{ greeting: string }, never> = gql``;
    const mutation: TypedDocumentNode<{ greeting: string }, never> = gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    // @ts-expect-error
    client.watchQuery({ query });
    client.watchQuery({
      query,
      // @ts-expect-error
      variables: {},
    });
    client.watchQuery({
      query,
      // @ts-expect-error
      variables: undefined,
    });
    client.watchQuery({
      query,
      // @ts-expect-error unknown variables
      variables: { foo: "bar" },
    });

    // @ts-expect-error
    void client.query({ query });
    void client.query({
      query,
      // @ts-expect-error
      variables: {},
    });
    void client.query({
      query,
      // @ts-expect-error
      variables: undefined,
    });
    void client.query({
      query,
      // @ts-expect-error unknown variables
      variables: { foo: "bar" },
    });

    // @ts-expect-error
    client.subscribe({ query });
    client.subscribe({
      query,
      // @ts-expect-error
      variables: {},
    });
    client.subscribe({
      query,
      // @ts-expect-error
      variables: undefined,
    });
    client.subscribe({
      query,
      // @ts-expect-error unknown variables
      variables: { foo: "bar" },
    });

    // @ts-expect-error
    void client.mutate({ mutation });
    void client.mutate({
      mutation,
      // @ts-expect-error
      variables: {},
    });
    void client.mutate({
      mutation,
      // @ts-expect-error
      variables: undefined,
    });
    void client.mutate({
      mutation,
      // @ts-expect-error unknown variables
      variables: { foo: "bar" },
    });
  });

  test("optional variables are optional", () => {
    const query: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;
    const mutation: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.watchQuery({ query });
    client.watchQuery({ query, variables: {} });
    client.watchQuery({ query, variables: undefined });
    client.watchQuery({ query, variables: { limit: 10 } });
    client.watchQuery({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.watchQuery({
      query,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    void client.query({ query });
    void client.query({ query, variables: {} });
    void client.query({ query, variables: undefined });
    void client.query({ query, variables: { limit: 10 } });
    void client.query({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.query({
      query,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    client.subscribe({ query });
    client.subscribe({ query, variables: {} });
    client.subscribe({ query, variables: undefined });
    client.subscribe({ query, variables: { limit: 10 } });
    client.subscribe({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.subscribe({
      query,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    void client.mutate({ mutation });
    void client.mutate({ mutation, variables: {} });
    void client.mutate({ mutation, variables: undefined });
    void client.mutate({ mutation, variables: { limit: 10 } });
    void client.mutate({
      mutation,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.mutate({
      mutation,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
  });

  test("enforced required variables when TVariables includes required variables", () => {
    const query: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;
    const mutation: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    // @ts-expect-error empty variables
    client.watchQuery({ query });
    client.watchQuery({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    client.watchQuery({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    client.watchQuery({ query, variables: { id: "1" } });
    client.watchQuery({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.watchQuery({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    void client.query({ query });
    void client.query({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    void client.query({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    void client.query({ query, variables: { id: "1" } });
    void client.query({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.query({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    client.subscribe({ query });
    client.subscribe({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    client.subscribe({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    client.subscribe({ query, variables: { id: "1" } });
    client.subscribe({
      query,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.subscribe({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    void client.mutate({ mutation });
    void client.mutate({
      mutation,
      // @ts-expect-error empty variables
      variables: {},
    });
    void client.mutate({
      mutation,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    void client.mutate({ mutation, variables: { id: "1" } });
    void client.mutate({
      mutation,
      variables: {
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.mutate({
      mutation,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
  });

  test("requires variables with mixed TVariables", () => {
    const query: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;
    const mutation: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    // @ts-expect-error empty variables
    client.watchQuery({ query });
    client.watchQuery({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    client.watchQuery({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    client.watchQuery({ query, variables: { id: "1" } });
    client.watchQuery({
      query,
      // @ts-expect-error missing required variables
      variables: { language: "en" },
    });
    client.watchQuery({ query, variables: { id: "1", language: "en" } });
    client.watchQuery({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.watchQuery({
      query,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    void client.query({ query });
    void client.query({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    void client.query({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    void client.query({ query, variables: { id: "1" } });
    void client.query({
      query,
      // @ts-expect-error missing required variables
      variables: { language: "en" },
    });
    void client.query({ query, variables: { id: "1", language: "en" } });
    void client.query({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.query({
      query,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    client.subscribe({ query });
    client.subscribe({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    client.subscribe({
      query,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    client.subscribe({ query, variables: { id: "1" } });
    client.subscribe({
      query,
      // @ts-expect-error missing required variables
      variables: { language: "en" },
    });
    client.subscribe({ query, variables: { id: "1", language: "en" } });
    client.subscribe({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    client.subscribe({
      query,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });

    // @ts-expect-error empty variables
    void client.mutate({ mutation });
    void client.mutate({
      mutation,
      // @ts-expect-error empty variables
      variables: {},
    });
    void client.mutate({
      mutation,
      // @ts-expect-error empty variables
      variables: undefined,
    });
    void client.mutate({ mutation, variables: { id: "1" } });
    void client.mutate({
      mutation,
      // @ts-expect-error missing required variables
      variables: { language: "en" },
    });
    void client.mutate({ mutation, variables: { id: "1", language: "en" } });
    void client.mutate({
      mutation,
      variables: {
        id: "1",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
    void client.mutate({
      mutation,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variables
        foo: "bar",
      },
    });
  });
});
