import { act, renderHook, screen, waitFor } from "@testing-library/react";
import {
  createRenderStream,
  disableActEnvironment,
  renderHookToSnapshotStream,
  useTrackRenders,
} from "@testing-library/react-render-stream";
import { userEvent } from "@testing-library/user-event";
import { expectTypeOf } from "expect-type";
import React, { Suspense } from "react";

import type {
  FragmentType,
  MaybeMasked,
  OperationVariables,
  Reference,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
import {
  ApolloClient,
  ApolloLink,
  DocumentTransform,
  gql,
  InMemoryCache,
} from "@apollo/client";
import { ApolloProvider, useSuspenseFragment } from "@apollo/client/react";
import { MockSubscriptionLink } from "@apollo/client/testing";
import { renderAsync, spyOnConsole } from "@apollo/client/testing/internal";
import { MockedProvider } from "@apollo/client/testing/react";
import { removeDirectivesFromDocument } from "@apollo/client/utilities/internal";
import { InvariantError } from "@apollo/client/utilities/invariant";

function createDefaultRenderStream<TData = unknown>() {
  return createRenderStream({
    initialSnapshot: {
      result: null as useSuspenseFragment.Result<MaybeMasked<TData>> | null,
    },
  });
}

function createDefaultTrackedComponents() {
  function SuspenseFallback() {
    useTrackRenders();
    return <div>Loading</div>;
  }

  return { SuspenseFallback };
}

test("validates the GraphQL document is a fragment", () => {
  using _ = spyOnConsole("error");

  const fragment = gql`
    query ShouldThrow {
      createException
    }
  `;

  expect(() => {
    renderHook(
      () => useSuspenseFragment({ fragment, from: { __typename: "Nope" } }),
      { wrapper: ({ children }) => <MockedProvider>{children}</MockedProvider> }
    );
  }).toThrow(
    new InvariantError(
      "Found a query operation named 'ShouldThrow'. No operations are allowed when using a fragment as a query. Only fragments are allowed."
    )
  );
});

test("throws if no client is provided", () => {
  using _spy = spyOnConsole("error");
  expect(() =>
    renderHook(() =>
      useSuspenseFragment({
        fragment: gql`
          fragment ShouldThrow on Error {
            shouldThrow
          }
        `,
        from: {},
      })
    )
  ).toThrow(/pass an ApolloClient/);
});

test("suspends until cache value is complete", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { render, takeRender, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => {
        return <ApolloProvider client={client}>{children}</ApolloProvider>;
      },
    }
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("updates when the cache updates", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { takeRender, render, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1 (updated)",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1 (updated)",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("resuspends when data goes missing until complete again", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { takeRender, render, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  client.cache.modify({
    id: "Item:1",
    fields: {
      text: (_, { DELETE }) => DELETE,
    },
  });

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1 (updated)",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1 (updated)",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("does not suspend and returns cache data when data is already in the cache", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { takeRender, render, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Cached" },
  });

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Cached",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("receives cache updates after initial result when data is written to the cache before mounted", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { takeRender, render, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Cached" },
  });

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Cached",
      },
    });
  }

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Updated" },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Updated",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("allows the client to be overridden", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const defaultClient = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  defaultClient.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Should not be used" },
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        client,
        from: { __typename: "Item", id: 1 },
      }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={defaultClient}>{children}</ApolloProvider>
      ),
    }
  );

  const { data } = await takeSnapshot();

  expect(data).toEqual({ __typename: "Item", id: 1, text: "Item #1" });
});

test("suspends until data is complete when changing `from` with no data written to cache", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const { takeRender, replaceSnapshot, render } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  using _disabledAct = disableActEnvironment();
  function App({ id }: { id: number }) {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id },
    });

    replaceSnapshot({ result });

    return null;
  }

  const { rerender } = await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={1} />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  await rerender(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={2} />
    </Suspense>
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 2, text: "Item #2" },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 2,
        text: "Item #2",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("does not suspend when changing `from` with data already written to cache", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const { takeRender, replaceSnapshot, render } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 2, text: "Item #2" },
  });

  using _disabledAct = disableActEnvironment();
  function App({ id }: { id: number }) {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id },
    });

    replaceSnapshot({ result });

    return null;
  }

  const { rerender } = await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={1} />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  await rerender(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={2} />
    </Suspense>
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 2,
        text: "Item #2",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

it("does not rerender when fields with @nonreactive change", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text @nonreactive
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  using _disabledAct = disableActEnvironment();

  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({ fragment, from: { __typename: "Item", id: 1 } }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({
      __typename: "Item",
      id: 1,
      text: "Item #1",
    });
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1 (updated)",
    },
  });

  await expect(takeSnapshot).not.toRerender();
});

it("does not rerender when fields with @nonreactive on nested fragment change", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      ...ItemFields @nonreactive
    }

    fragment ItemFields on Item {
      text
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    fragmentName: "ItemFragment",
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  using _disabledAct = disableActEnvironment();

  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        fragmentName: "ItemFragment",
        from: { __typename: "Item", id: 1 },
      }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({
      __typename: "Item",
      id: 1,
      text: "Item #1",
    });
  }

  client.writeFragment({
    fragment,
    fragmentName: "ItemFragment",
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1 (updated)",
    },
  });

  await expect(takeSnapshot).not.toRerender();
});

// TODO: Update when https://github.com/apollographql/apollo-client/issues/12003 is fixed
it.failing(
  "warns and suspends when passing parent object to `from` when key fields are missing",
  async () => {
    using consoleSpy = spyOnConsole("warn");

    interface Fragment {
      age: number;
    }

    const fragment: TypedDocumentNode<Fragment, Record<string, never>> = gql`
      fragment UserFields on User {
        age
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    const { replaceSnapshot, render, takeRender } =
      createDefaultRenderStream<Fragment>();
    const { SuspenseFallback } = createDefaultTrackedComponents();

    function App() {
      const result = useSuspenseFragment({
        fragment,
        from: { __typename: "User" },
      });

      replaceSnapshot({ result });

      return null;
    }

    using _disabledAct = disableActEnvironment();
    await render(
      <Suspense fallback={<SuspenseFallback />}>
        <App />
      </Suspense>,
      {
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      "Could not identify object passed to `from` for '%s' fragment, either because the object is non-normalized or the key fields are missing. If you are masking this object, please ensure the key fields are requested by the parent object.",
      "UserFields"
    );
    consoleSpy.warn.mockReset();

    {
      const { renderedComponents } = await takeRender();

      expect(console.warn).not.toHaveBeenCalled();
      expect(renderedComponents).toStrictEqual([SuspenseFallback]);
    }
  }
);

test("warns once across rerenders when passing parent object to `from` when key fields are missing", async () => {
  using _ = spyOnConsole("warn");

  interface Fragment {
    age: number;
  }

  const fragment: TypedDocumentNode<Fragment, Record<string, never>> = gql`
    fragment UserFields on User {
      age
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const { replaceSnapshot, render, takeRender } =
    createDefaultRenderStream<Fragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  function App(_props: { count: number }) {
    useTrackRenders();
    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "User" },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  const { rerender } = await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App count={1} />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toStrictEqual({ data: {} });
  }

  await rerender(
    <Suspense fallback={<SuspenseFallback />}>
      <App count={2} />
    </Suspense>
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toStrictEqual({ data: {} });
  }

  await rerender(
    <Suspense fallback={<SuspenseFallback />}>
      <App count={3} />
    </Suspense>
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toStrictEqual({ data: {} });
  }

  await expect(takeRender).not.toRerender();

  expect(console.warn).toHaveBeenCalledTimes(1);
  expect(console.warn).toHaveBeenCalledWith(
    "Could not identify object passed to `from` for '%s' fragment, either because the object is non-normalized or the key fields are missing. If you are masking this object, please ensure the key fields are requested by the parent object.",
    "UserFields"
  );
});

test("returns null if `from` is `null`", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () => useSuspenseFragment({ fragment, from: null }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  const { data } = await takeSnapshot();

  expect(data).toBeNull();
});

test("returns cached value when `from` changes from `null` to non-null value", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
    ({ id }) =>
      useSuspenseFragment({
        fragment,
        from: id === null ? null : { __typename: "Item", id },
      }),
    {
      initialProps: { id: null as null | number },
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toBeNull();
  }

  await rerender({ id: 1 });

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({
      __typename: "Item",
      id: 1,
      text: "Item #1",
    });
  }

  await expect(takeSnapshot).not.toRerender();
});

test("returns null value when `from` changes from non-null value to `null`", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
    ({ id }) =>
      useSuspenseFragment({
        fragment,
        from: id === null ? null : { __typename: "Item", id },
      }),
    {
      initialProps: { id: 1 as null | number },
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({
      __typename: "Item",
      id: 1,
      text: "Item #1",
    });
  }

  await rerender({ id: null });

  {
    const { data } = await takeSnapshot();

    expect(data).toBeNull();
  }

  await expect(takeSnapshot).not.toRerender();
});

test("suspends until cached value is available when `from` changes from `null` to non-null value", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const { takeRender, render, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment | null>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  function App({ id }: { id: number | null }) {
    useTrackRenders();
    const result = useSuspenseFragment({
      fragment,
      from: id === null ? null : { __typename: "Item", id },
    });

    replaceSnapshot({ result });

    return null;
  }

  using _disabledAct = disableActEnvironment();
  const { rerender } = await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={null} />
    </Suspense>,
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({ data: null });
  }

  await rerender(
    <Suspense fallback={<SuspenseFallback />}>
      <App id={1} />
    </Suspense>
  );

  {
    const { renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([SuspenseFallback]);
  }

  client.writeFragment({
    fragment,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("returns masked fragment when data masking is enabled", async () => {
  type Post = {
    __typename: "Post";
    id: number;
    title: string;
  } & { " $fragmentRefs"?: { PostFields: PostFields } };

  type PostFields = {
    __typename: "Post";
    updatedAt: string;
  } & { " $fragmentName"?: "PostFields" };

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<Post> = gql`
    fragment PostFragment on Post {
      id
      title
      ...PostFields
    }

    fragment PostFields on Post {
      updatedAt
    }
  `;

  client.writeFragment({
    fragment,
    fragmentName: "PostFragment",
    data: {
      __typename: "Post",
      id: 1,
      title: "Blog post",
      updatedAt: "2024-01-01",
    },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        fragmentName: "PostFragment",
        from: { __typename: "Post", id: 1 },
      }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const snapshot = await takeSnapshot();

    expect(snapshot).toEqual({
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
      },
    });
  }

  await expect(takeSnapshot).not.toRerender();
});

test("does not rerender for cache writes to masked fields", async () => {
  type Post = {
    __typename: "Post";
    id: number;
    title: string;
  } & { " $fragmentRefs"?: { PostFields: PostFields } };

  type PostFields = {
    __typename: "Post";
    updatedAt: string;
  } & { " $fragmentName"?: "PostFields" };

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const fragment: TypedDocumentNode<Post> = gql`
    fragment PostFragment on Post {
      id
      title
      ...PostFields
    }

    fragment PostFields on Post {
      updatedAt
    }
  `;

  client.writeFragment({
    fragment,
    fragmentName: "PostFragment",
    data: {
      __typename: "Post",
      id: 1,
      title: "Blog post",
      updatedAt: "2024-01-01",
    },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({
        fragment,
        fragmentName: "PostFragment",
        from: { __typename: "Post", id: 1 },
      }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const snapshot = await takeSnapshot();

    expect(snapshot).toEqual({
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
      },
    });
  }

  client.writeFragment({
    fragment,
    fragmentName: "PostFragment",
    data: {
      __typename: "Post",
      id: 1,
      title: "Blog post",
      updatedAt: "2024-02-01",
    },
  });

  await expect(takeSnapshot).not.toRerender();
});

test("updates child fragments for cache updates to masked fields", async () => {
  type Post = {
    __typename: "Post";
    id: number;
    title: string;
  } & { " $fragmentRefs"?: { PostFields: PostFields } };

  type PostFields = {
    __typename: "Post";
    updatedAt: string;
  } & { " $fragmentName"?: "PostFields" };

  const client = new ApolloClient({
    dataMasking: true,
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  const postFieldsFragment: TypedDocumentNode<PostFields> = gql`
    fragment PostFields on Post {
      updatedAt
    }
  `;

  const postFragment: TypedDocumentNode<Post> = gql`
    fragment PostFragment on Post {
      id
      title
      ...PostFields
    }

    ${postFieldsFragment}
  `;

  client.writeFragment({
    fragment: postFragment,
    fragmentName: "PostFragment",
    data: {
      __typename: "Post",
      id: 1,
      title: "Blog post",
      updatedAt: "2024-01-01",
    },
  });

  const { render, mergeSnapshot, takeRender } = createRenderStream({
    initialSnapshot: {
      parent: null as useSuspenseFragment.Result<Post> | null,
      child: null as useSuspenseFragment.Result<PostFields> | null,
    },
  });

  function Parent() {
    useTrackRenders();
    const parent = useSuspenseFragment({
      fragment: postFragment,
      fragmentName: "PostFragment",
      from: { __typename: "Post", id: 1 },
    });

    mergeSnapshot({ parent });

    return <Child post={parent.data} />;
  }

  function Child({ post }: { post: FragmentType<PostFields> }) {
    useTrackRenders();
    const child = useSuspenseFragment({
      fragment: postFieldsFragment,
      from: post,
    });

    mergeSnapshot({ child });
    return null;
  }

  using _disabledAct = disableActEnvironment();
  await render(<Parent />, {
    wrapper: ({ children }) => (
      <ApolloProvider client={client}>{children}</ApolloProvider>
    ),
  });

  {
    const { snapshot } = await takeRender();

    expect(snapshot).toEqual({
      parent: {
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
        },
      },
      child: {
        data: {
          __typename: "Post",
          updatedAt: "2024-01-01",
        },
      },
    });
  }

  client.writeFragment({
    fragment: postFragment,
    fragmentName: "PostFragment",
    data: {
      __typename: "Post",
      id: 1,
      title: "Blog post",
      updatedAt: "2024-02-01",
    },
  });

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([Child]);
    expect(snapshot).toEqual({
      parent: {
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
        },
      },
      child: {
        data: {
          __typename: "Post",
          updatedAt: "2024-02-01",
        },
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("tears down the subscription on unmount", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const cache = new InMemoryCache();
  const client = new ApolloClient({ cache, link: ApolloLink.empty() });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  using _disabledAct = disableActEnvironment();
  const { unmount, takeSnapshot } = await renderHookToSnapshotStream(
    () =>
      useSuspenseFragment({ fragment, from: { __typename: "Item", id: 1 } }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({ __typename: "Item", id: 1, text: "Item #1" });
  }

  expect(cache).toHaveNumWatches(1);

  unmount();

  // Cleanup happens async so we just need to ensure it happens sometime after
  // mount
  await waitFor(() => expect(cache).toHaveNumWatches(0));
});

test("tears down all watches when rendering multiple records", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const cache = new InMemoryCache();
  const client = new ApolloClient({ cache, link: ApolloLink.empty() });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 2, text: "Item #2" },
  });

  using _disabledAct = disableActEnvironment();
  const { unmount, rerender, takeSnapshot } = await renderHookToSnapshotStream(
    ({ id }) =>
      useSuspenseFragment({ fragment, from: { __typename: "Item", id } }),
    {
      initialProps: { id: 1 },
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({ __typename: "Item", id: 1, text: "Item #1" });
  }

  await rerender({ id: 2 });

  {
    const { data } = await takeSnapshot();

    expect(data).toEqual({ __typename: "Item", id: 2, text: "Item #2" });
  }

  unmount();

  // Cleanup happens async so we just need to ensure it happens sometime after
  // mount
  await waitFor(() => expect(cache).toHaveNumWatches(0));
});

test("tears down watches after default autoDisposeTimeoutMs if component never renders again after suspending", async () => {
  jest.useFakeTimers();
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const cache = new InMemoryCache();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const link = new MockSubscriptionLink();
  const client = new ApolloClient({ link, cache });

  function App() {
    const [showItem, setShowItem] = React.useState(true);

    return (
      <ApolloProvider client={client}>
        <button onClick={() => setShowItem(false)}>Hide item</button>
        {showItem && (
          <Suspense fallback="Loading item...">
            <Item />
          </Suspense>
        )}
      </ApolloProvider>
    );
  }

  function Item() {
    const { data } = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    return <span>{data.text}</span>;
  }

  await renderAsync(<App />);

  // Ensure <Greeting /> suspends immediately
  expect(screen.getByText("Loading item...")).toBeInTheDocument();

  // Hide the greeting before it finishes loading data
  await act(() => user.click(screen.getByText("Hide item")));

  expect(screen.queryByText("Loading item...")).not.toBeInTheDocument();

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  // clear the microtask queue
  await act(() => Promise.resolve());

  expect(cache).toHaveNumWatches(1);

  jest.advanceTimersByTime(30_000);
  // Run unsubscribe timeouts from cache watches
  jest.runOnlyPendingTimers();

  expect(cache).toHaveNumWatches(0);

  jest.useRealTimers();
});

test("tears down watches after configured autoDisposeTimeoutMs if component never renders again after suspending", async () => {
  jest.useFakeTimers();
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const link = new MockSubscriptionLink();
  const cache = new InMemoryCache();
  const client = new ApolloClient({
    link,
    cache,
    defaultOptions: {
      react: {
        suspense: {
          autoDisposeTimeoutMs: 5000,
        },
      },
    },
  });

  function App() {
    const [showItem, setShowItem] = React.useState(true);

    return (
      <ApolloProvider client={client}>
        <button onClick={() => setShowItem(false)}>Hide item</button>
        {showItem && (
          <Suspense fallback="Loading item...">
            <Item />
          </Suspense>
        )}
      </ApolloProvider>
    );
  }

  function Item() {
    const { data } = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    return <span>{data.text}</span>;
  }

  await renderAsync(<App />);

  // Ensure <Greeting /> suspends immediately
  expect(screen.getByText("Loading item...")).toBeInTheDocument();

  // Hide the greeting before it finishes loading data
  await act(() => user.click(screen.getByText("Hide item")));

  expect(screen.queryByText("Loading item...")).not.toBeInTheDocument();

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  // clear the microtask queue
  await act(() => Promise.resolve());

  expect(cache).toHaveNumWatches(1);

  jest.advanceTimersByTime(5000);
  // Run unsubscribe timeouts from cache watches
  jest.runOnlyPendingTimers();

  expect(cache).toHaveNumWatches(0);

  jest.useRealTimers();
});

test("cancels autoDisposeTimeoutMs if the component renders before timer finishes", async () => {
  jest.useFakeTimers();
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
    }
  `;

  const link = new MockSubscriptionLink();
  const cache = new InMemoryCache();
  const client = new ApolloClient({ link, cache });

  function App() {
    return (
      <ApolloProvider client={client}>
        <Suspense fallback="Loading item...">
          <Item />
        </Suspense>
      </ApolloProvider>
    );
  }

  function Item() {
    const { data } = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    return <span>{data.text}</span>;
  }

  await renderAsync(<App />);

  // Ensure <Greeting /> suspends immediately
  expect(screen.getByText("Loading item...")).toBeInTheDocument();

  client.writeFragment({
    fragment,
    data: { __typename: "Item", id: 1, text: "Item #1" },
  });

  // clear the microtask queue
  await act(() => Promise.resolve());

  await waitFor(() => {
    expect(screen.getByText("Item #1")).toBeInTheDocument();
  });

  jest.advanceTimersByTime(30_000);

  expect(cache).toHaveNumWatches(1);

  jest.useRealTimers();
});

test("runs custom document transforms", async () => {
  interface ItemFragment {
    __typename: "Item";
    id: number;
    text: string;
  }

  const { render, takeRender, replaceSnapshot } =
    createDefaultRenderStream<ItemFragment>();
  const { SuspenseFallback } = createDefaultTrackedComponents();

  const documentTransform = new DocumentTransform((document) => {
    return removeDirectivesFromDocument(
      [{ name: "custom", remove: true }],
      document
    )!;
  });

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
    documentTransform,
  });

  const fragment: TypedDocumentNode<ItemFragment> = gql`
    fragment ItemFragment on Item {
      id
      text
      description @custom
    }
  `;

  function App() {
    useTrackRenders();

    const result = useSuspenseFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });

    replaceSnapshot({ result });

    return null;
  }

  client.writeFragment({
    fragment: gql`
      fragment ItemFragment on Item {
        id
        text
      }
    `,
    data: {
      __typename: "Item",
      id: 1,
      text: "Item #1",
    },
  });

  using _disabledAct = disableActEnvironment();
  await render(
    <Suspense fallback={<SuspenseFallback />}>
      <App />
    </Suspense>,
    {
      wrapper: ({ children }) => {
        return <ApolloProvider client={client}>{children}</ApolloProvider>;
      },
    }
  );

  {
    const { snapshot, renderedComponents } = await takeRender();

    expect(renderedComponents).toStrictEqual([App]);
    expect(snapshot.result).toEqual({
      data: {
        __typename: "Item",
        id: 1,
        text: "Item #1",
      },
    });
  }

  await expect(takeRender).not.toRerender();
});

test("reads optimistic and non-optimistic data for the same entity in the same render", async () => {
  interface User {
    __typename: "User";
    id: number;
    name: string;
  }

  const fragment: TypedDocumentNode<User> = gql`
    fragment UserFields on User {
      id
      name
    }
  `;

  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: { __typename: "User", id: 1, name: "Alice" },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () => ({
      optimistic: useSuspenseFragment({
        fragment,
        from: { __typename: "User", id: 1 },
      }),
      nonOptimistic: useSuspenseFragment({
        fragment,
        from: { __typename: "User", id: 1 },
        optimistic: false,
      }),
    }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    optimistic: { data: { __typename: "User", id: 1, name: "Alice" } },
    nonOptimistic: { data: { __typename: "User", id: 1, name: "Alice" } },
  });

  client.cache.recordOptimisticTransaction((cache) => {
    cache.writeFragment({
      fragment,
      data: { __typename: "User", id: 1, name: "Alice (optimistic)" },
    });
  }, "optimistic-update");

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    optimistic: {
      data: { __typename: "User", id: 1, name: "Alice (optimistic)" },
    },
    nonOptimistic: { data: { __typename: "User", id: 1, name: "Alice" } },
  });

  client.cache.removeOptimistic("optimistic-update");

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    optimistic: { data: { __typename: "User", id: 1, name: "Alice" } },
    nonOptimistic: { data: { __typename: "User", id: 1, name: "Alice" } },
  });

  await expect(takeSnapshot).not.toRerender();
});

describe.skip("type tests", () => {
  test("returns TData when from is a non-null value", () => {
    type Data = { foo: string };
    const fragment: TypedDocumentNode<Data> = gql``;

    {
      const { data } = useSuspenseFragment({
        fragment,
        from: { __typename: "Query" },
      });

      expectTypeOf(data).branded.toEqualTypeOf<Data>();
    }

    {
      const { data } = useSuspenseFragment<Data>({
        fragment: gql``,
        from: { __typename: "Query" },
      });

      expectTypeOf(data).branded.toEqualTypeOf<Data>();
    }
  });

  test("returns null when from is null", () => {
    type Data = { foo: string };
    type Vars = Record<string, never>;
    const fragment: TypedDocumentNode<Data, Vars> = gql``;

    {
      const { data } = useSuspenseFragment({ fragment, from: null });

      expectTypeOf(data).branded.toEqualTypeOf<null>();
    }

    {
      const { data } = useSuspenseFragment<Data>({
        fragment: gql``,
        from: null,
      });

      expectTypeOf(data).branded.toEqualTypeOf<null>();
    }
  });

  test("returns TData | null when from is nullable", () => {
    type Post = { __typename: "Post"; id: number };
    type Vars = Record<string, never>;
    const fragment: TypedDocumentNode<Post, Vars> = gql``;
    const author = {} as { post: Post | null };

    {
      const { data } = useSuspenseFragment({ fragment, from: author.post });

      expectTypeOf(data).branded.toEqualTypeOf<Post | null>();
    }

    {
      const { data } = useSuspenseFragment<Post>({
        fragment: gql``,
        from: author.post,
      });

      expectTypeOf(data).branded.toEqualTypeOf<Post | null>();
    }
  });

  test("returns null[] when `from` is null[]", () => {
    type Data = { foo: string };
    type Vars = Record<string, never>;
    const fragment: TypedDocumentNode<Data, Vars> = gql``;

    {
      const { data } = useSuspenseFragment({ fragment, from: [null] });

      expectTypeOf(data).toEqualTypeOf<Array<null>>();
    }

    {
      const { data } = useSuspenseFragment<Data>({
        fragment: gql``,
        from: [null],
      });

      expectTypeOf(data).toEqualTypeOf<Array<null>>();
    }
  });

  test("returns Array<TData | null> when `from` includes null with non-null", () => {
    type Data = { foo: string };
    type Vars = Record<string, never>;
    const fragment: TypedDocumentNode<Data, Vars> = gql``;

    {
      const { data } = useSuspenseFragment({
        fragment,
        from: [null, { __typename: "Item", id: 1 }],
      });

      expectTypeOf(data).toEqualTypeOf<Array<Data | null>>();
    }

    {
      const { data } = useSuspenseFragment<Data>({
        fragment: gql``,
        from: [null, { __typename: "Item", id: 1 }],
      });

      expectTypeOf(data).toEqualTypeOf<Array<Data | null>>();
    }
  });

  test("returns TData[] when `from` includes array of non-null", () => {
    type Data = { foo: string };
    type Vars = Record<string, never>;
    const fragment: TypedDocumentNode<Data, Vars> = gql``;

    {
      const { data } = useSuspenseFragment({
        fragment,
        from: [{ __typename: "Item", id: 1 }],
      });

      expectTypeOf(data).toEqualTypeOf<Array<Data>>();
    }

    {
      const { data } = useSuspenseFragment<Data>({
        fragment: gql``,
        from: [{ __typename: "Item", id: 1 }],
      });

      expectTypeOf(data).toEqualTypeOf<Array<Data>>();
    }
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { foo: "bar" } });
    useSuspenseFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { foo: "bar" } });
    useSuspenseFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { foo: "bar" } });
    useSuspenseFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, variables: {} });
    // @ts-expect-error unknown variable
    useSuspenseFragment({ fragment, from: null, variables: { foo: "bar" } });
  });

  it("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    // @ts-expect-error
    useSuspenseFragment({ fragment, from: null });
    // @ts-expect-error
    useSuspenseFragment({ fragment, from: null, variables: {} });
    // @ts-expect-error no variables argument allowed
    useSuspenseFragment({ fragment, from: null, variables: { foo: "bar" } });
  });

  it("optional variables are optional to useSuspenseFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { limit: 10 } });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  it("enforces required variables when TVariables includes required variables", () => {
    const fragment: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    useSuspenseFragment({ fragment, from: null });
    // @ts-expect-error empty variables
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { id: "1" } });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  it("requires variables with mixed TVariables", () => {
    const fragment: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    useSuspenseFragment({ fragment, from: null });
    // @ts-expect-error empty variables
    useSuspenseFragment({ fragment, from: null, variables: {} });
    useSuspenseFragment({ fragment, from: null, variables: { id: "1" } });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { id: "1", language: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("NoInfer prevents adding arbitrary additional fragment variables", () => {
    const fragment = {} as TypedFragmentDocumentNode<
      { foo: string },
      { bar: number }
    >;
    useSuspenseFragment({
      fragment,
      from: { __typename: "Query" },
      fragmentVariables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("fragmentVariables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, fragmentVariables: {} });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { foo: "bar" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { bar: "baz" },
    });
  });

  test("fragmentVariables are optional and can be anything with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    useSuspenseFragment({ fragment, from: null, variables: { id: "1" } });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      fragmentVariables: {},
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    });
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, fragmentVariables: {} });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { foo: "bar" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { bar: "baz" },
    });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 1 },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {},
      fragmentVariables: { size: 1 },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
      fragmentVariables: { size: 1 },
    });
  });

  test("fragmentVariables are optional when TFragmentVariables are empty", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, fragmentVariables: {} });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TFragmentVariables as `never`", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }, never> =
      gql``;

    // @ts-expect-error
    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error
      fragmentVariables: {},
    });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to useSuspenseFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({ fragment, from: null, fragmentVariables: {} });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { limit: 10 },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        limit: 10,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("enforces required fragment variables when TFragmentVariables includes required variables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string }
    > = gql``;

    // @ts-expect-error missing fragmentVariables argument
    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("requires fragmentVariables with mixed TFragmentVariables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing fragmentVariables argument
    useSuspenseFragment({ fragment, from: null });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1", language: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("types variables and fragmentVariables separately", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    useSuspenseFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing variables argument
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables argument
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error operation variable passed to fragmentVariables
        locale: "en",
      },
    });
  });

  type UserFragment = {
    __typename: "User";
    id: string;
    avatar: string;
  } & { " $fragmentName"?: "UserFragment" };

  test("variables and fragmentVariables are optional when from is a FragmentType", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = {} as FragmentType<UserFragment>;

    useSuspenseFragment({
      fragment,
      from,
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
    });
  });

  test("variables and fragmentVariables are optional when from is an array of FragmentType", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = [] as Array<FragmentType<UserFragment>>;

    useSuspenseFragment({
      fragment,
      from,
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
    });
  });

  test("variables and fragmentVariables are optional when from is a FragmentType or null", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = {} as FragmentType<UserFragment> | null;

    useSuspenseFragment({
      fragment,
      from,
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
    });
  });

  test("variables and fragmentVariables are optional when from is an object", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
    });
  });

  test("requires variables and fragmentVariables when from is a string", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    // @ts-expect-error missing variables and fragmentVariables
    useSuspenseFragment({
      fragment,
      from: "User:1",
    });
    // @ts-expect-error missing variables
    useSuspenseFragment({
      fragment,
      from: "User:1",
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useSuspenseFragment({
      fragment,
      from: "User:1",
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });

  test("requires variables and fragmentVariables when from is a Reference", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = {} as Reference;

    // @ts-expect-error missing variables and fragmentVariables
    useSuspenseFragment({
      fragment,
      from,
    });
    // @ts-expect-error missing variables
    useSuspenseFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });

  test("requires variables and fragmentVariables when from is null", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    // @ts-expect-error missing variables and fragmentVariables
    useSuspenseFragment({
      fragment,
      from: null,
    });
    // @ts-expect-error missing variables
    useSuspenseFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });

  test("requires variables and fragmentVariables when from is an array of strings", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    // @ts-expect-error missing variables and fragmentVariables
    useSuspenseFragment({
      fragment,
      from: ["User:1"],
    });
    // @ts-expect-error missing variables
    useSuspenseFragment({
      fragment,
      from: ["User:1"],
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useSuspenseFragment({
      fragment,
      from: ["User:1"],
      variables: { locale: "en" },
    });
    useSuspenseFragment({
      fragment,
      from: ["User:1"],
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });
});
