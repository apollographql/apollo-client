import assert from "node:assert";

import {
  createRenderStream,
  disableActEnvironment,
  renderHookToSnapshotStream,
  useTrackRenders,
} from "@testing-library/react-render-stream";
import React, { Suspense } from "react";

import type { TypedDocumentNode } from "@apollo/client";
import {
  ApolloClient,
  ApolloLink,
  enableExperimentalFragmentVariables,
  gql,
} from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { useSuspenseFragment } from "@apollo/client/react";
import { MockLink } from "@apollo/client/testing";
import type { WithFragmentInfo } from "@apollo/client/testing/internal";
import { createClientWrapper } from "@apollo/client/testing/internal";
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

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        from: { __typename: "User", id: "1" },
        fragmentVariables: { size: 96 },
      }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();
});

test("suspends until data for the root fragment arguments is written", async () => {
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

  const { render, takeRender, replaceSnapshot } = createRenderStream({
    initialSnapshot: {
      result: null as useSuspenseFragment.Result<unknown> | null,
    },
  });

  function SuspenseFallback() {
    useTrackRenders();
    return <div>Loading</div>;
  }

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    { wrapper: createClientWrapper(client) }
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toStrictEqualTyped({
      data: { __typename: "User", id: "1", avatar: "small.png" },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("does not bind variables to the fragment arguments of the root fragment", async () => {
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

  const { render, takeRender, replaceSnapshot } = createRenderStream({
    initialSnapshot: {
      result: null as useSuspenseFragment.Result<unknown> | null,
    },
  });

  function SuspenseFallback() {
    useTrackRenders();
    return <div>Loading</div>;
  }

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { size: 96 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    { wrapper: createClientWrapper(client) }
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeRender).not.toRerender();

  client.writeFragment({
    fragment,
    data: { __typename: "User", id: "1", avatar: "default.png" },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toStrictEqualTyped({
      data: { __typename: "User", id: "1", avatar: "default.png" },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("reads data for the new root fragment arguments when fragmentVariables change", async () => {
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

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
    ({ size }) =>
      useSuspenseFragment({
        fragment,
        from: { __typename: "User", id: "1" },
        fragmentVariables: { size },
      }),
    {
      initialProps: { size: 96 },
      wrapper: createClientWrapper(client),
    }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  await rerender({ size: 32 });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();
});

test("binds fragment arguments from a query result passed to from", async () => {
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

  const { data } = await client.query({ query });

  expect(data).toStrictEqualTyped({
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
  });
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () => useSuspenseFragment({ fragment, from: data.lead }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();
});

test("reads data for new fragment arguments when from changes to a query result with the same identity", async () => {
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

  const { data } = await client.query({ query });

  expect(data).toStrictEqualTyped({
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
  });
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
    ({ from }) => useSuspenseFragment({ fragment, from }),
    {
      initialProps: { from: data.lead },
      wrapper: createClientWrapper(client),
    }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  await rerender({ from: data.member });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  await expect(takeSnapshot).not.toRerender();
});

test("binds different fragment arguments for the same entity from separate query results in the same render", async () => {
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

  const { data } = await client.query({ query });

  expect(data).toStrictEqualTyped({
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
  });
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () => ({
      lead: useSuspenseFragment({ fragment, from: data.lead }),
      member: useSuspenseFragment({ fragment, from: data.member }),
    }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    lead: { data: { __typename: "User", id: "1", avatar: "large.png" } },
    member: { data: { __typename: "User", id: "1", avatar: "small.png" } },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    lead: { data: { __typename: "User", id: "1", avatar: "large.png" } },
    member: {
      data: { __typename: "User", id: "1", avatar: "small-updated.png" },
    },
  });

  await expect(takeSnapshot).not.toRerender();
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
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        from: data.user,
        fragmentVariables: { size: 32 },
      }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(takeSnapshot).not.toRerender();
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
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment: fooFragment,
        fragmentName: "Foo",
        from: data.user,
        variables: { x: 5 },
      }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 100 },
    },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeQuery({
    query,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 56 },
    },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  await expect(takeSnapshot).not.toRerender();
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
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment: fooFragment,
        fragmentName: "Foo",
        from: data.user,
        fragmentVariables: { x: 2 },
      }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 10, value: 99 },
    },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeQuery({
    query: otherQuery,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 23, value: 99 },
    },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  await expect(takeSnapshot).not.toRerender();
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
  assert(data);

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment: fooFragment,
        fragmentName: "Foo",
        from: data.user,
        variables: { x: 5 },
        fragmentVariables: { x: 2 },
      }),
    { wrapper: createClientWrapper(client) }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  client.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 10, value: 100 },
    },
  });

  await expect(takeSnapshot).not.toRerender();

  client.writeQuery({
    query: otherQuery,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 23, value: 56 },
    },
  });

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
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
  });

  await expect(takeSnapshot).not.toRerender();
});
