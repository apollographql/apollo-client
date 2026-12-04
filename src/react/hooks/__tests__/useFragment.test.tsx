import assert from "assert";

import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  createRenderStream,
  disableActEnvironment,
  renderHookToSnapshotStream,
  useTrackRenders,
} from "@testing-library/react-render-stream";
import { userEvent } from "@testing-library/user-event";
import { expectTypeOf } from "expect-type";
import * as React from "react";
import type { Observer } from "rxjs";
import { Observable } from "rxjs";

import type {
  ApolloCache,
  DocumentNode,
  OperationVariables,
  Reference,
  StoreObject,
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
import type { FragmentType } from "@apollo/client/masking";
import { ApolloProvider, useFragment, useQuery } from "@apollo/client/react";
import {
  createClientWrapper,
  spyOnConsole,
} from "@apollo/client/testing/internal";
import { MockedProvider } from "@apollo/client/testing/react";
import { concatPagination } from "@apollo/client/utilities";
import { removeDirectivesFromDocument } from "@apollo/client/utilities/internal";

describe("useFragment", () => {
  it("is importable and callable", () => {
    expect(typeof useFragment).toBe("function");
  });

  type Item = {
    __typename: string;
    id: number;
    text?: string;
  };

  const ListFragment: TypedDocumentNode<QueryDataWithExtra> = gql`
    fragment ListFragment on Query {
      list {
        id
      }
      # Used to make sure ListFragment got used, even if the id field of the
      # nested list items is provided by other means.
      extra
    }
  `;

  const ItemFragment: TypedDocumentNode<Item> = gql`
    fragment ItemFragment on Item {
      text
    }
  `;

  interface QueryData {
    __typename?: "Query";
    list: Item[];
  }

  interface QueryDataWithExtra extends QueryData {
    extra: string;
  }

  it("can rerender individual list elements", async () => {
    const cache = new InMemoryCache({
      typePolicies: {
        Item: {
          fields: {
            text(existing, { readField }) {
              return existing || `Item #${readField("id")}`;
            },
          },
        },
      },
    });

    const listQuery: TypedDocumentNode<QueryData> = gql`
      query {
        list {
          id
        }
      }
    `;

    cache.writeQuery({
      query: listQuery,
      data: {
        list: [
          { __typename: "Item", id: 1 },
          { __typename: "Item", id: 2 },
          { __typename: "Item", id: 5 },
        ],
      },
    });

    const renders: string[] = [];

    function List() {
      renders.push("list");
      const { loading, data } = useQuery(listQuery);
      expect(loading).toBe(false);
      return (
        <ol>{data?.list.map((item) => <Item key={item.id} id={item.id} />)}</ol>
      );
    }

    function Item(props: { id: number }) {
      renders.push("item " + props.id);
      const { complete, data } = useFragment({
        fragment: ItemFragment,
        fragmentName: "ItemFragment",
        from: {
          __typename: "Item",
          id: props.id,
        },
      });
      return <li>{complete ? data.text : "incomplete"}</li>;
    }

    render(
      <MockedProvider cache={cache}>
        <List />
      </MockedProvider>
    );

    function getItemTexts() {
      return screen.getAllByText(/^Item/).map(
        // eslint-disable-next-line testing-library/no-node-access
        (li) => li.firstChild!.textContent
      );
    }

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped(["list", "item 1", "item 2", "item 5"]);

    await act(async () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 2,
          text: "Item #2 updated",
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      // Only the second item should have re-rendered.
      "item 2",
    ]);

    await act(async () => {
      cache.modify({
        fields: {
          list(list: readonly Reference[], { readField }) {
            return [
              ...list,
              cache.writeFragment({
                fragment: ItemFragment,
                data: {
                  __typename: "Item",
                  id: 3,
                  text: "Item #3 from cache.modify",
                },
              })!,
              cache.writeFragment({
                fragment: ItemFragment,
                data: {
                  __typename: "Item",
                  id: 4,
                  text: "Item #4 from cache.modify",
                },
              })!,
            ].sort(
              (ref1, ref2) =>
                readField<Item["id"]>("id", ref1)! -
                readField<Item["id"]>("id", ref2)!
            );
          },
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #3 from cache.modify",
        "Item #4 from cache.modify",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      "item 2",
      // This is what's new:
      "list",
      "item 1",
      "item 2",
      "item 3",
      "item 4",
      "item 5",
    ]);

    await act(async () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 4,
          text: "Item #4 updated",
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #3 from cache.modify",
        "Item #4 updated",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      "item 2",
      "list",
      "item 1",
      "item 2",
      "item 3",
      "item 4",
      "item 5",
      // Only the fourth item should have re-rendered.
      "item 4",
    ]);

    // set Item #2 back to its original value
    await act(async () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 2,
          text: "Item #2",
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2",
        "Item #3 from cache.modify",
        "Item #4 updated",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      "item 2",
      "list",
      "item 1",
      "item 2",
      "item 3",
      "item 4",
      "item 5",
      "item 4",
      // Only the second item should have re-rendered.
      "item 2",
    ]);

    expect(cache.extract()).toStrictEqualTyped({
      "Item:1": {
        __typename: "Item",
        id: 1,
      },
      "Item:2": {
        __typename: "Item",
        id: 2,
        text: "Item #2",
      },
      "Item:3": {
        __typename: "Item",
        id: 3,
        text: "Item #3 from cache.modify",
      },
      "Item:4": {
        __typename: "Item",
        id: 4,
        text: "Item #4 updated",
      },
      "Item:5": {
        __typename: "Item",
        id: 5,
      },
      ROOT_QUERY: {
        __typename: "Query",
        list: [
          { __ref: "Item:1" },
          { __ref: "Item:2" },
          { __ref: "Item:3" },
          { __ref: "Item:4" },
          { __ref: "Item:5" },
        ],
      },
      __META: {
        extraRootIds: ["Item:2", "Item:3", "Item:4"],
      },
    });
  });

  it("returns data on first render", () => {
    const ItemFragment: TypedDocumentNode<Item> = gql`
      fragment ItemFragment on Item {
        id
        text
      }
    `;
    const cache = new InMemoryCache();
    const item = { __typename: "Item", id: 1, text: "Item #1" };
    cache.writeFragment({
      fragment: ItemFragment,
      data: item,
    });
    const client = new ApolloClient({
      cache,
      link: ApolloLink.empty(),
    });
    function Component() {
      const { data } = useFragment({
        fragment: ItemFragment,
        from: { __typename: "Item", id: 1 },
      });
      return <>{data.text}</>;
    }
    render(
      <ApolloProvider client={client}>
        <Component />
      </ApolloProvider>
    );

    // would throw if not present synchronously
    screen.getByText(/Item #1/);
  });

  it("allows the client to be overridden", () => {
    const ItemFragment: TypedDocumentNode<Item> = gql`
      fragment ItemFragment on Item {
        id
        text
      }
    `;
    const cache = new InMemoryCache();
    const item = { __typename: "Item", id: 1, text: "Item #1" };
    cache.writeFragment({
      fragment: ItemFragment,
      data: item,
    });
    const client = new ApolloClient({
      cache,
      link: ApolloLink.empty(),
    });
    function Component() {
      const { data } = useFragment({
        fragment: ItemFragment,
        from: { __typename: "Item", id: 1 },
        client,
      });
      return <>{data.text}</>;
    }

    // Without a MockedProvider supplying the client via context,
    // the client must be passed directly to the hook or an error is thrown
    expect(() => render(<Component />)).not.toThrow(/pass an ApolloClient/);

    // Item #1 is rendered
    screen.getByText(/Item #1/);
  });

  it("throws if no client is provided", () => {
    function Component() {
      const { data } = useFragment({
        fragment: ItemFragment,
        from: { __typename: "Item", id: 1 },
      });
      return <>{data.text}</>;
    }

    // silence the console error
    {
      using _spy = spyOnConsole("error");
      expect(() => render(<Component />)).toThrow(/pass an ApolloClient/);
    }
  });

  it.each<TypedDocumentNode<{ list: Item[] }>>([
    // This query uses a basic field-level @nonreactive directive.
    gql`
      query GetItems {
        list {
          id
          text @nonreactive
        }
      }
    `,
    // This query uses @nonreactive on an anonymous/inline ...spread directive.
    gql`
      query GetItems {
        list {
          id
          ... @nonreactive {
            text
          }
        }
      }
    `,
    // This query uses @nonreactive on a ...spread with a type condition.
    gql`
      query GetItems {
        list {
          id
          ... on Item @nonreactive {
            text
          }
        }
      }
    `,
    // This query uses @nonreactive directive on a named fragment ...spread.
    gql`
      query GetItems {
        list {
          id
          ...ItemText @nonreactive
        }
      }
      fragment ItemText on Item {
        text
      }
    `,
  ])(
    "Parent list component can use @nonreactive to avoid rerendering",
    async (query) => {
      const cache = new InMemoryCache({
        typePolicies: {
          Query: {
            fields: {
              list: concatPagination(),
            },
          },
          Item: {
            keyFields: ["id"],
            // Configuring keyArgs:false for Item.text is one way to prevent field
            // keys like text@nonreactive, but it's not the only way. Since
            // @nonreactive is now in the KNOWN_DIRECTIVES array defined in
            // utilities/graphql/storeUtils.ts, the '@nonreactive' suffix won't be
            // automatically appended to field keys by default.
            // fields: {
            //   text: {
            //     keyArgs: false,
            //   },
            // },
          },
        },
      });

      const client = new ApolloClient({
        cache,
        link: ApolloLink.empty(),
      });

      const renders: string[] = [];

      function List() {
        const { data } = useQuery(query);

        renders.push("list");

        return (
          <ul>
            {data?.list.map((item) => <Item key={item.id} item={item} />)}
          </ul>
        );
      }

      function Item({ item }: { item: Item }) {
        const { data } = useFragment({
          fragment: ItemFragment,
          fragmentName: "ItemFragment",
          from: item,
        });

        renders.push(`item ${item.id}`);

        if (!data) return null;

        return <li>{`Item #${item.id}: ${data.text}`}</li>;
      }

      act(() => {
        cache.writeQuery({
          query,
          data: {
            list: [
              { __typename: "Item", id: 1, text: "first" },
              { __typename: "Item", id: 2, text: "second" },
              { __typename: "Item", id: 3, text: "third" },
            ],
          },
        });
      });

      expect(cache.extract()).toStrictEqualTyped({
        ROOT_QUERY: {
          __typename: "Query",
          list: [
            { __ref: 'Item:{"id":1}' },
            { __ref: 'Item:{"id":2}' },
            { __ref: 'Item:{"id":3}' },
          ],
        },
        'Item:{"id":1}': {
          __typename: "Item",
          id: 1,
          text: "first",
        },
        'Item:{"id":2}': {
          __typename: "Item",
          id: 2,
          text: "second",
        },
        'Item:{"id":3}': {
          __typename: "Item",
          id: 3,
          text: "third",
        },
      });

      render(
        <ApolloProvider client={client}>
          <List />
        </ApolloProvider>
      );

      function getItemTexts() {
        return screen.getAllByText(/Item #\d+/).map((el) => el.textContent);
      }

      await waitFor(() => {
        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: first",
          "Item #2: second",
          "Item #3: third",
        ]);
      });

      expect(renders).toStrictEqualTyped([
        "list",
        "item 1",
        "item 2",
        "item 3",
      ]);

      function appendLyToText(id: number) {
        act(() => {
          cache.modify({
            id: cache.identify({ __typename: "Item", id })!,
            fields: {
              text(existing) {
                return existing + "ly";
              },
            },
          });
        });
      }

      appendLyToText(2);

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: first",
          "Item #2: secondly",
          "Item #3: third",
        ]);
      });

      appendLyToText(1);

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
          "item 1",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: firstly",
          "Item #2: secondly",
          "Item #3: third",
        ]);
      });

      appendLyToText(3);

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
          "item 1",
          "item 3",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: firstly",
          "Item #2: secondly",
          "Item #3: thirdly",
        ]);
      });

      act(() => {
        cache.writeQuery({
          query,
          data: {
            list: [
              { __typename: "Item", id: 4, text: "fourth" },
              { __typename: "Item", id: 5, text: "fifth" },
            ],
          },
        });
      });

      expect(cache.extract()).toStrictEqualTyped({
        ROOT_QUERY: {
          __typename: "Query",
          list: [
            { __ref: 'Item:{"id":1}' },
            { __ref: 'Item:{"id":2}' },
            { __ref: 'Item:{"id":3}' },
            { __ref: 'Item:{"id":4}' },
            { __ref: 'Item:{"id":5}' },
          ],
        },
        'Item:{"id":1}': {
          __typename: "Item",
          id: 1,
          text: "firstly",
        },
        'Item:{"id":2}': {
          __typename: "Item",
          id: 2,
          text: "secondly",
        },
        'Item:{"id":3}': {
          __typename: "Item",
          id: 3,
          text: "thirdly",
        },
        'Item:{"id":4}': {
          __typename: "Item",
          id: 4,
          text: "fourth",
        },
        'Item:{"id":5}': {
          __typename: "Item",
          id: 5,
          text: "fifth",
        },
      });

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
          "item 1",
          "item 3",
          // The whole list had to be rendered again to append 4 and 5
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 4",
          "item 5",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: firstly",
          "Item #2: secondly",
          "Item #3: thirdly",
          "Item #4: fourth",
          "Item #5: fifth",
        ]);
      });

      appendLyToText(5);

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
          "item 1",
          "item 3",
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 4",
          "item 5",
          // A single new render:
          "item 5",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: firstly",
          "Item #2: secondly",
          "Item #3: thirdly",
          "Item #4: fourth",
          "Item #5: fifthly",
        ]);
      });

      appendLyToText(4);

      await waitFor(() => {
        expect(renders).toStrictEqualTyped([
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 2",
          "item 1",
          "item 3",
          "list",
          "item 1",
          "item 2",
          "item 3",
          "item 4",
          "item 5",
          "item 5",
          // A single new render:
          "item 4",
        ]);

        expect(getItemTexts()).toStrictEqualTyped([
          "Item #1: firstly",
          "Item #2: secondly",
          "Item #3: thirdly",
          "Item #4: fourthly",
          "Item #5: fifthly",
        ]);
      });
    }
  );

  it("List can use useFragment with ListFragment", async () => {
    const cache = new InMemoryCache({
      typePolicies: {
        Item: {
          fields: {
            text(existing, { readField }) {
              return existing || `Item #${readField("id")}`;
            },
          },
        },
      },
    });

    const listQuery: TypedDocumentNode<QueryDataWithExtra> = gql`
      query {
        ...ListFragment
        list {
          ...ItemFragment
        }
      }
      ${ListFragment}
      ${ItemFragment}
    `;

    cache.writeQuery({
      query: listQuery,
      data: {
        list: [
          { __typename: "Item", id: 1 },
          { __typename: "Item", id: 2 },
          { __typename: "Item", id: 5 },
        ],
        extra: "from ListFragment",
      },
    });

    const renders: string[] = [];

    function List() {
      renders.push("list");
      const { complete, data } = useFragment({
        fragment: ListFragment,
        from: { __typename: "Query" },
      });
      expect(complete).toBe(true);
      assert(!!complete);
      return (
        <ol>
          {data.list.map((item) => (
            <Item key={item.id} id={item.id} />
          ))}
        </ol>
      );
    }

    function Item(props: { id: number }) {
      renders.push("item " + props.id);
      const { complete, data } = useFragment({
        fragment: ItemFragment,
        from: {
          __typename: "Item",
          id: props.id,
        },
      });
      return <li>{complete ? data.text : "incomplete"}</li>;
    }

    render(
      <MockedProvider cache={cache}>
        <List />
      </MockedProvider>
    );

    function getItemTexts() {
      return screen.getAllByText(/^Item/).map(
        // eslint-disable-next-line testing-library/no-node-access
        (li) => li.firstChild!.textContent
      );
    }

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped(["list", "item 1", "item 2", "item 5"]);

    await act(async () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 2,
          text: "Item #2 updated",
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      // Only the second item should have re-rendered.
      "item 2",
    ]);

    await act(async () => {
      cache.modify({
        fields: {
          list(list: readonly Reference[], { readField }) {
            return [
              ...list,
              cache.writeFragment({
                fragment: ItemFragment,
                data: {
                  __typename: "Item",
                  id: 3,
                },
              })!,
              cache.writeFragment({
                fragment: ItemFragment,
                data: {
                  __typename: "Item",
                  id: 4,
                },
              })!,
            ].sort(
              (ref1, ref2) =>
                readField<Item["id"]>("id", ref1)! -
                readField<Item["id"]>("id", ref2)!
            );
          },
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #3",
        "Item #4",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      "item 2",
      // This is what's new:
      "list",
      "item 1",
      "item 2",
      "item 3",
      "item 4",
      "item 5",
    ]);

    await act(async () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 4,
          text: "Item #4 updated",
        },
      });
    });

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        "Item #1",
        "Item #2 updated",
        "Item #3",
        "Item #4 updated",
        "Item #5",
      ]);
    });

    expect(renders).toStrictEqualTyped([
      "list",
      "item 1",
      "item 2",
      "item 5",
      "item 2",
      "list",
      "item 1",
      "item 2",
      "item 3",
      "item 4",
      "item 5",
      // Only the fourth item should have re-rendered.
      "item 4",
    ]);

    expect(cache.extract()).toStrictEqualTyped({
      "Item:1": {
        __typename: "Item",
        id: 1,
      },
      "Item:2": {
        __typename: "Item",
        id: 2,
        text: "Item #2 updated",
      },
      "Item:3": {
        __typename: "Item",
        id: 3,
      },
      "Item:4": {
        __typename: "Item",
        id: 4,
        text: "Item #4 updated",
      },
      "Item:5": {
        __typename: "Item",
        id: 5,
      },
      ROOT_QUERY: {
        __typename: "Query",
        list: [
          { __ref: "Item:1" },
          { __ref: "Item:2" },
          { __ref: "Item:3" },
          { __ref: "Item:4" },
          { __ref: "Item:5" },
        ],
        extra: "from ListFragment",
      },
      __META: {
        extraRootIds: ["Item:2", "Item:3", "Item:4"],
      },
    });
  });

  it("useFragment(...).missing is a tree describing missing fields", async () => {
    const cache = new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            list(items: Reference[] | undefined, { canRead }) {
              // This filtering happens by default currently in the StoreReader
              // execSubSelectedArrayImpl method, but I am beginning to question
              // the wisdom of that automatic filtering. In case we end up
              // changing the default behavior in the future, I've encoded the
              // filtering explicitly here, so this test won't be broken.
              return items && items.filter(canRead);
            },
          },
        },
      },
    });

    const wrapper = ({ children }: any) => (
      <MockedProvider cache={cache}>{children}</MockedProvider>
    );

    const ListAndItemFragments: TypedDocumentNode<QueryData> = gql`
      fragment ListFragment on Query {
        list {
          id
          ...ItemFragment
        }
      }
      ${ItemFragment}
    `;

    const ListQuery: TypedDocumentNode<QueryData> = gql`
      query ListQuery {
        list {
          id
        }
      }
    `;

    const ListQueryWithText: TypedDocumentNode<QueryData> = gql`
      query ListQuery {
        list {
          id
          text
        }
      }
    `;

    const { result: renderResult } = renderHook(
      () =>
        useFragment({
          fragment: ListAndItemFragments,
          fragmentName: "ListFragment",
          from: { __typename: "Query" },
        }),
      { wrapper }
    );

    function checkHistory(expectedResultCount: number) {
      // Temporarily disabling this check until we can come up with a better
      // (more opt-in) system than result.previousResult.previousResult...
      // function historyToArray(
      //   result: UseFragmentResult<QueryData>,
      // ): UseFragmentResult<QueryData>[] {
      //   const array = result.previousResult
      //     ? historyToArray(result.previousResult)
      //     : [];
      //   array.push(result);
      //   return array;
      // }
      // const all = historyToArray(renderResult.current);
      // expect(all.length).toBe(expectedResultCount);
      // expect(all).toStrictEqualTyped(renderResult.all);
      // if (renderResult.current.complete) {
      //   expect(renderResult.current).toBe(
      //     renderResult.current.lastCompleteResult
      //   );
      // } else {
      //   expect(renderResult.current).not.toBe(
      //     renderResult.current.lastCompleteResult
      //   );
      // }
    }

    expect(renderResult.current.complete).toBe(false);
    expect(renderResult.current.data).toStrictEqualTyped({
      __typename: "Query",
    });
    expect(renderResult.current.missing).toStrictEqualTyped({
      list: "Can't find field 'list' on ROOT_QUERY object",
    });

    checkHistory(1);

    const data125 = {
      __typename: "Query" as const,
      list: [
        { __typename: "Item", id: 1 },
        { __typename: "Item", id: 2 },
        { __typename: "Item", id: 5 },
      ],
    };

    await act(async () => {
      cache.writeQuery({
        query: ListQuery,
        data: data125,
      });
    });

    await waitFor(() =>
      expect(renderResult.current.data).toStrictEqualTyped(data125)
    );
    expect(renderResult.current.complete).toBe(false);
    expect(renderResult.current.missing).toStrictEqualTyped({
      list: {
        // Even though Query.list is actually an array in the data, data paths
        // through this array leading to missing fields potentially involve only
        // a small/sparse subset of the array's indexes, so we use objects for
        // the entire MissingTree, to avoid having to worry about sparse arrays.
        // This also means there's no missing.list.length property, which is
        // good because "length" could be a name of an actual field that's
        // missing, and it's somewhat unclear what the length of a sparse array
        // should be, whereas object keys have a less ambiguous interpretation.
        0: { text: "Can't find field 'text' on Item:1 object" },
        1: { text: "Can't find field 'text' on Item:2 object" },
        2: { text: "Can't find field 'text' on Item:5 object" },
      },
    });

    checkHistory(2);

    const data182WithText = {
      __typename: "Query" as const,
      list: [
        { __typename: "Item", id: 1, text: "oyez1" },
        { __typename: "Item", id: 8, text: "oyez8" },
        { __typename: "Item", id: 2, text: "oyez2" },
      ],
    };

    await act(async () => {
      cache.writeQuery({
        query: ListQueryWithText,
        data: data182WithText,
      });
    });

    await waitFor(() =>
      expect(renderResult.current.data).toStrictEqualTyped(data182WithText)
    );
    expect(renderResult.current.complete).toBe(true);
    expect(renderResult.current.missing).toBeUndefined();

    checkHistory(3);

    await act(async () =>
      cache.batch({
        update(cache) {
          cache.evict({
            id: cache.identify({
              __typename: "Item",
              id: 8,
            }),
          });

          cache.evict({
            id: cache.identify({
              __typename: "Item",
              id: 2,
            }),
            fieldName: "text",
          });
        },
      })
    );

    await waitFor(() =>
      expect(renderResult.current.data).toStrictEqualTyped({
        __typename: "Query",
        list: [
          { __typename: "Item", id: 1, text: "oyez1" },
          { __typename: "Item", id: 2 },
        ],
      })
    );
    expect(renderResult.current.complete).toBe(false);
    expect(renderResult.current.missing).toStrictEqualTyped({
      // TODO Figure out why Item:8 is not represented here. Likely because of
      // auto-filtering of dangling references from arrays, but that should
      // still be reflected here, if possible.
      list: {
        1: {
          text: "Can't find field 'text' on Item:2 object",
        },
      },
    });

    checkHistory(4);

    expect(cache.extract()).toStrictEqualTyped({
      "Item:1": {
        __typename: "Item",
        id: 1,
        text: "oyez1",
      },
      "Item:2": {
        __typename: "Item",
        id: 2,
      },
      "Item:5": {
        __typename: "Item",
        id: 5,
      },
      ROOT_QUERY: {
        __typename: "Query",
        list: [{ __ref: "Item:1" }, { __ref: "Item:8" }, { __ref: "Item:2" }],
      },
    });

    expect(cache.gc().sort()).toStrictEqualTyped(["Item:5"]);
  });

  it("returns new diff when UseFragmentOptions change", async () => {
    const ListFragment: TypedDocumentNode<QueryData> = gql`
      fragment ListFragment on Query {
        list {
          id
        }
      }
    `;

    const cache = new InMemoryCache({
      typePolicies: {
        Item: {
          fields: {
            text(existing, { readField }) {
              return existing || `Item #${readField("id")}`;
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
            if (operation.operationName === "ListQueryWithItemFragment") {
              setTimeout(() => {
                observer.next({
                  data: {
                    list: [
                      { __typename: "Item", id: 1 },
                      { __typename: "Item", id: 2 },
                      { __typename: "Item", id: 5 },
                    ],
                  },
                });
                observer.complete();
              }, 10);
            } else {
              observer.error(
                `unexpected query ${operation.operationName || operation.query}`
              );
            }
          })
      ),
    });

    const listQuery: TypedDocumentNode<QueryData> = gql`
      query ListQueryWithItemFragment {
        list {
          id
          ...ItemFragment
        }
      }
      ${ItemFragment}
    `;

    function List() {
      const [currentItem, setCurrentItem] = React.useState(1);
      useQuery(listQuery);

      const { complete, data } = useFragment({
        fragment: ListFragment,
        from: { __typename: "Query" },
      });

      return complete ?
          <>
            <select
              onChange={(e) => {
                setCurrentItem(parseInt(e.currentTarget.value));
              }}
            >
              {data.list.map((item) => (
                <option key={item.id} value={item.id}>
                  Select item {item.id}
                </option>
              ))}
            </select>
            <div>
              <Item id={currentItem} />
            </div>
            <ol>
              {data.list.map((item) => (
                <Item key={item.id} id={item.id} />
              ))}
            </ol>
          </>
        : null;
    }

    function Item({ id }: { id: number }) {
      const { complete, data } = useFragment({
        fragment: ItemFragment,
        from: {
          __typename: "Item",
          id,
        },
      });
      return <li>{complete ? data.text : "incomplete"}</li>;
    }

    render(
      <ApolloProvider client={client}>
        <List />
      </ApolloProvider>
    );

    function getItemTexts() {
      return screen.getAllByText(/^Item/).map(
        // eslint-disable-next-line testing-library/no-node-access
        (li) => li.firstChild!.textContent
      );
    }

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        // On initial render, Item #1 is selected
        // and renders above the list
        "Item #1",
        "Item #1",
        "Item #2",
        "Item #5",
      ]);
    });

    // Select "Item #2" via <select />
    const user = userEvent.setup();
    await user.selectOptions(
      screen.getByRole("combobox"),
      screen.getByRole("option", { name: "Select item 2" })
    );

    await waitFor(() => {
      expect(getItemTexts()).toStrictEqualTyped([
        // Now the selected item at the top should render
        // "Item #2" + the list of items below
        "Item #2",
        "Item #1",
        "Item #2",
        "Item #5",
      ]);
    });
  });

  it("returns correct data when from changes", async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });
    type User = { __typename: "User"; id: number; name: string };
    const fragment: TypedDocumentNode<User> = gql`
      fragment UserFragment on User {
        id
        name
      }
    `;

    client.writeFragment({
      fragment,
      data: { __typename: "User", id: 1, name: "Alice" },
    });

    client.writeFragment({
      fragment,
      data: { __typename: "User", id: 2, name: "Charlie" },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
      ({ id }) => useFragment({ fragment, from: { __typename: "User", id } }),
      {
        initialProps: { id: 1 },
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    {
      const snapshot = await takeSnapshot();

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: { __typename: "User", id: 1, name: "Alice" },
        dataState: "complete",
      });
    }

    await rerender({ id: 2 });

    {
      const snapshot = await takeSnapshot();

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: { __typename: "User", id: 2, name: "Charlie" },
        dataState: "complete",
      });
    }

    await expect(takeSnapshot).not.toRerender();
  });

  it("returns correct data when options change", async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });
    type User = { __typename: "User"; id: number; name: string };
    const fragment: TypedDocumentNode<User> = gql`
      fragment UserFragment on User {
        id
        name(casing: $casing)
      }
    `;

    client.writeFragment({
      fragment,
      data: { __typename: "User", id: 1, name: "ALICE" },
      variables: { casing: "upper" },
    });

    client.writeFragment({
      fragment,
      data: { __typename: "User", id: 1, name: "alice" },
      variables: { casing: "lower" },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
      ({ casing }) =>
        useFragment({
          fragment,
          from: { __typename: "User", id: 1 },
          variables: { casing },
        }),
      {
        initialProps: { casing: "upper" },
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    {
      const snapshot = await takeSnapshot();

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: { __typename: "User", id: 1, name: "ALICE" },
        dataState: "complete",
      });
    }

    await rerender({ casing: "lower" });

    {
      const snapshot = await takeSnapshot();

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: { __typename: "User", id: 1, name: "alice" },
        dataState: "complete",
      });
    }

    await expect(takeSnapshot).not.toRerender();
  });

  it("does not rerender when fields with @nonreactive change", async () => {
    type Post = {
      __typename: "Post";
      id: number;
      title: string;
      updatedAt: string;
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    const fragment: TypedDocumentNode<Post> = gql`
      fragment PostFragment on Post {
        id
        title
        updatedAt @nonreactive
      }
    `;

    client.writeFragment({
      fragment,
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
        updatedAt: "2024-01-01",
      },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () => useFragment({ fragment, from: { __typename: "Post", id: 1 } }),
      {
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    {
      const snapshot = await takeSnapshot();

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
          updatedAt: "2024-01-01",
        },
        dataState: "complete",
      });
    }

    client.writeFragment({
      fragment,
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
        updatedAt: "2024-02-01",
      },
    });

    await expect(takeSnapshot).not.toRerender();
  });

  it("does not rerender when fields with @nonreactive on nested fragment change", async () => {
    type Post = {
      __typename: "Post";
      id: number;
      title: string;
      updatedAt: string;
    };

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    const fragment: TypedDocumentNode<Post> = gql`
      fragment PostFragment on Post {
        id
        title
        ...PostFields @nonreactive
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
        useFragment({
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

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
          updatedAt: "2024-01-01",
        },
        dataState: "complete",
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

  it("warns once when passing parent object to `from` when key fields are missing", async () => {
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

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
      () => useFragment({ fragment, from: { __typename: "User" } }),
      {
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    {
      const { data, complete } = await takeSnapshot();

      expect(data).toStrictEqualTyped({});
      // TODO: Update when https://github.com/apollographql/apollo-client/issues/12003 is fixed
      expect(complete).toBe(true);
    }

    await rerender();

    {
      const { data, complete } = await takeSnapshot();

      expect(data).toStrictEqualTyped({});
      expect(complete).toBe(true);
    }

    await rerender();

    {
      const { data, complete } = await takeSnapshot();

      expect(data).toStrictEqualTyped({});
      expect(complete).toBe(true);
    }

    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      "Could not identify object passed to `from` for '%s' fragment, either because the object is non-normalized or the key fields are missing. If you are masking this object, please ensure the key fields are requested by the parent object.",
      "UserFields"
    );
  });

  it("allows `null` as valid `from` value without warning", async () => {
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

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () => useFragment({ fragment, from: null }),
      {
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    {
      const { data, complete } = await takeSnapshot();

      expect(data).toStrictEqualTyped({});
      expect(complete).toBe(false);
    }

    expect(console.warn).not.toHaveBeenCalled();
  });

  it("properly handles changing from null to valid from value", async () => {
    using _ = spyOnConsole("warn");

    interface Fragment {
      __typename: "User";
      id: string;
      age: number;
    }

    const fragment: TypedDocumentNode<Fragment, Record<string, never>> = gql`
      fragment UserFields on User {
        __typename
        id
        age
      }
    `;

    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    client.writeFragment({
      fragment,
      data: {
        __typename: "User",
        id: "1",
        age: 30,
      },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot, rerender } = await renderHookToSnapshotStream(
      ({ from }) => useFragment({ fragment, from }),
      {
        initialProps: {
          from: null as useFragment.Options<any, never, never>["from"],
        },
        wrapper: ({ children }) => (
          <ApolloProvider client={client}>{children}</ApolloProvider>
        ),
      }
    );

    await expect(takeSnapshot()).resolves.toStrictEqualTyped({
      data: {},
      dataState: "partial",
      complete: false,
    });

    await rerender({ from: { __typename: "User", id: "1" } });

    await expect(takeSnapshot()).resolves.toStrictEqualTyped({
      data: { __typename: "User", id: "1", age: 30 },
      dataState: "complete",
      complete: true,
    });
    expect(console.warn).not.toHaveBeenCalled();
  });

  describe("tests with incomplete data", () => {
    let cache: InMemoryCache, wrapper: React.FunctionComponent;
    const ItemFragment = gql`
      fragment ItemFragment on Item {
        id
        text
      }
    `;

    beforeEach(() => {
      cache = new InMemoryCache();
      wrapper = ({ children }: any) => (
        <MockedProvider cache={cache}>{children}</MockedProvider>
      );

      // silence the console for the incomplete fragment write
      {
        using _spy = spyOnConsole("error");
        cache.writeFragment({
          fragment: ItemFragment,
          data: {
            __typename: "Item",
            id: 5,
          },
        });
      }
    });

    it("assumes `returnPartialData: true` per default", () => {
      const { result } = renderHook(
        () =>
          useFragment({
            fragment: ItemFragment,
            from: { __typename: "Item", id: 5 },
          }),
        { wrapper }
      );

      expect(result.current.data).toStrictEqualTyped({
        __typename: "Item",
        id: 5,
      });
      expect(result.current.complete).toBe(false);
    });
  });

  describe("return value `complete` property", () => {
    let cache: InMemoryCache, wrapper: React.FunctionComponent;
    const ItemFragment: TypedDocumentNode<{
      __typename: "Item";
      id: number;
      text: string;
    }> = gql`
      fragment ItemFragment on Item {
        id
        text
      }
    `;

    beforeEach(() => {
      cache = new InMemoryCache();
      wrapper = ({ children }: any) => (
        <MockedProvider cache={cache}>{children}</MockedProvider>
      );
    });

    test("if all data is available, `complete` is `true`", () => {
      cache.writeFragment({
        fragment: ItemFragment,
        data: {
          __typename: "Item",
          id: 5,
          text: "Item #5",
        },
      });

      const { result } = renderHook(
        () =>
          useFragment({
            fragment: ItemFragment,
            from: { __typename: "Item", id: 5 },
          }),
        { wrapper }
      );

      expect(result.current).toStrictEqualTyped({
        data: { __typename: "Item", id: 5, text: "Item #5" },
        complete: true,
        dataState: "complete",
      });
    });

    test("if only partial data is available, `complete` is `false`", () => {
      {
        using _ = spyOnConsole("error");
        cache.writeFragment({
          fragment: ItemFragment,
          // @ts-expect-error purposefully omitting text
          data: {
            __typename: "Item",
            id: 5,
          },
        });
      }

      const { result } = renderHook(
        () =>
          useFragment({
            fragment: ItemFragment,
            from: { __typename: "Item", id: 5 },
          }),
        { wrapper }
      );

      expect(result.current).toStrictEqualTyped({
        data: { __typename: "Item", id: 5 },
        complete: false,
        missing: {
          text: "Can't find field 'text' on Item:5 object",
        },
        dataState: "partial",
      });
    });

    test("if no data is available, `complete` is `false`", () => {
      const { result } = renderHook(
        () =>
          useFragment({
            fragment: ItemFragment,
            from: { __typename: "Item", id: 5 },
          }),
        { wrapper }
      );

      expect(result.current).toStrictEqualTyped({
        data: {},
        complete: false,
        missing: "Dangling reference to missing Item:5 object",
        dataState: "partial",
      });
    });
  });
});

describe("data masking", () => {
  it("returns masked fragment when data masking is enabled", async () => {
    type Post = {
      __typename: "Post";
      id: number;
      title: string;
    };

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
        // @ts-expect-error Need to determine how to work with masked types
        updatedAt: "2024-01-01",
      },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () =>
        useFragment({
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

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
        },
        dataState: "complete",
      });
    }

    await expect(takeSnapshot).not.toRerender();
  });

  it("does not rerender for cache writes to masked fields", async () => {
    type Post = {
      __typename: "Post";
      id: number;
      title: string;
    };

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
        // @ts-expect-error Need to determine how to work with masked types
        updatedAt: "2024-01-01",
      },
    });

    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () =>
        useFragment({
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

      expect(snapshot).toStrictEqualTyped({
        complete: true,
        data: {
          __typename: "Post",
          id: 1,
          title: "Blog post",
        },
        dataState: "complete",
      });
    }

    client.writeFragment({
      fragment,
      fragmentName: "PostFragment",
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
        // @ts-expect-error Need to determine how to work with masked types
        updatedAt: "2024-02-01",
      },
    });

    await expect(takeSnapshot).not.toRerender();
  });

  it("updates child fragments for cache updates to masked fields", async () => {
    type ParentFragment = {
      __typename: "Post";
      id: number;
      title: string;
    };

    type ChildFragment = {
      __typename: "Post";
      updatedAt: string;
    };

    const client = new ApolloClient({
      dataMasking: true,
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    const childFragment: TypedDocumentNode<ChildFragment> = gql`
      fragment PostFields on Post {
        updatedAt
      }
    `;

    const parentFragment: TypedDocumentNode<ParentFragment> = gql`
      fragment PostFragment on Post {
        id
        title
        ...PostFields
      }

      ${childFragment}
    `;

    client.writeFragment({
      fragment: parentFragment,
      fragmentName: "PostFragment",
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
        // @ts-expect-error Need to determine how to work with masked types
        updatedAt: "2024-01-01",
      },
    });

    const renderStream = createRenderStream({
      initialSnapshot: {
        parent: null as useFragment.Result<ParentFragment> | null,
        child: null as useFragment.Result<ChildFragment> | null,
      },
    });

    function Parent() {
      useTrackRenders();
      const parent = useFragment({
        fragment: parentFragment,
        fragmentName: "PostFragment",
        from: { __typename: "Post", id: 1 },
      });

      renderStream.mergeSnapshot({ parent });

      return parent.complete ? <Child parent={parent.data} /> : null;
    }

    function Child({ parent }: { parent: ParentFragment }) {
      useTrackRenders();
      const child = useFragment({ fragment: childFragment, from: parent });

      renderStream.mergeSnapshot({ child });

      return null;
    }

    using _disabledAct = disableActEnvironment();
    await renderStream.render(<Parent />, {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    });

    {
      const { snapshot, renderedComponents } = await renderStream.takeRender();

      expect(renderedComponents).toStrictEqual([Parent, Child]);
      expect(snapshot).toStrictEqualTyped({
        parent: {
          complete: true,
          data: {
            __typename: "Post",
            id: 1,
            title: "Blog post",
          },
          dataState: "complete",
        },
        child: {
          complete: true,
          data: {
            __typename: "Post",
            updatedAt: "2024-01-01",
          },
          dataState: "complete",
        },
      });
    }

    client.writeFragment({
      fragment: parentFragment,
      fragmentName: "PostFragment",
      data: {
        __typename: "Post",
        id: 1,
        title: "Blog post",
        // @ts-expect-error Need to determine how to work with masked types
        updatedAt: "2024-02-01",
      },
    });

    {
      const { snapshot, renderedComponents } = await renderStream.takeRender();

      expect(renderedComponents).toStrictEqual([Child]);
      expect(snapshot).toStrictEqualTyped({
        parent: {
          complete: true,
          data: {
            __typename: "Post",
            id: 1,
            title: "Blog post",
          },
          dataState: "complete",
        },
        child: {
          complete: true,
          data: {
            __typename: "Post",
            updatedAt: "2024-02-01",
          },
          dataState: "complete",
        },
      });
    }

    await expect(renderStream).not.toRerender();
  });
});

describe("has the same timing as `useQuery`", () => {
  const itemFragment = gql`
    fragment ItemFragment on Item {
      id
      title
    }
  `;

  it("both in same component", async () => {
    const initialItem = { __typename: "Item", id: 1, title: "Item #initial" };
    const updatedItem = { __typename: "Item", id: 1, title: "Item #updated" };

    const query = gql`
      query {
        item {
          ...ItemFragment
        }
      }
      ${itemFragment}
    `;
    let observer: Observer<ApolloLink.Result>;
    const cache = new InMemoryCache();
    const client = new ApolloClient({
      cache,
      link: new ApolloLink(
        (operation) => new Observable((o) => void (observer = o))
      ),
    });

    function Component() {
      const { data: queryData } = useQuery(query, { returnPartialData: true });
      const { data: fragmentData, complete } = useFragment({
        fragment: itemFragment,
        from: initialItem,
      });

      renderStream.replaceSnapshot({ queryData, fragmentData });

      return complete ? JSON.stringify(fragmentData) : "loading";
    }

    using _disabledAct = disableActEnvironment();
    const renderStream = createRenderStream({
      initialSnapshot: {
        queryData: undefined as any,
        fragmentData: undefined as any,
      },
    });
    await renderStream.render(<Component />, {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    });

    {
      const { snapshot } = await renderStream.takeRender();
      expect(snapshot.queryData).toBe(undefined);
      expect(snapshot.fragmentData).toStrictEqualTyped({});
    }

    assert(observer!);
    observer.next({ data: { item: initialItem } });
    observer.complete();

    {
      const { snapshot } = await renderStream.takeRender();
      expect(snapshot.queryData).toStrictEqualTyped({ item: initialItem });
      expect(snapshot.fragmentData).toStrictEqualTyped(initialItem);
    }

    cache.writeQuery({ query, data: { item: updatedItem } });

    {
      const { snapshot } = await renderStream.takeRender();
      expect(snapshot.queryData).toStrictEqualTyped({ item: updatedItem });
      expect(snapshot.fragmentData).toStrictEqualTyped(updatedItem);
    }
  });

  it("`useQuery` in parent, `useFragment` in child", async () => {
    const item1 = { __typename: "Item", id: 1, title: "Item #1" };
    const item2 = { __typename: "Item", id: 2, title: "Item #2" };
    const query: TypedDocumentNode<{ items: Array<typeof item1> }> = gql`
      query {
        items {
          ...ItemFragment
        }
      }
      ${itemFragment}
    `;
    const cache = new InMemoryCache();
    const client = new ApolloClient({
      cache,
      link: ApolloLink.empty(),
    });
    cache.writeQuery({ query, data: { items: [item1, item2] } });

    function Parent() {
      const { data } = useQuery(query);
      if (!data) throw new Error("should never happen");
      return (
        <>
          <div data-testid="parent">
            <p>{JSON.stringify(data)}</p>
          </div>
          <div data-testid="children">
            {data.items.map((item, i) => (
              <p key={i}>
                <Child id={item.id} />
              </p>
            ))}
          </div>
        </>
      );
    }
    function Child({ id }: { id: number }) {
      const { data } = useFragment({
        fragment: itemFragment,
        from: { __typename: "Item", id },
      });
      return <>{JSON.stringify({ item: data })}</>;
    }

    using _disabledAct = disableActEnvironment();
    const renderStream = createRenderStream({
      snapshotDOM: true,
    });
    await renderStream.render(<Parent />, {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    });

    {
      const { withinDOM } = await renderStream.takeRender();
      const parent = withinDOM().getByTestId("parent");
      const children = withinDOM().getByTestId("children");

      expect(within(parent).queryAllByText(/Item #1/).length).toBe(1);
      expect(within(children).queryAllByText(/Item #1/).length).toBe(1);

      expect(within(parent).queryAllByText(/Item #2/).length).toBe(1);
      expect(within(children).queryAllByText(/Item #2/).length).toBe(1);
    }

    cache.evict({
      id: cache.identify(item2),
    });

    {
      const { withinDOM } = await renderStream.takeRender();
      const parent = withinDOM().getByTestId("parent");
      const children = withinDOM().getByTestId("children");

      expect(within(parent).queryAllByText(/Item #1/).length).toBe(1);
      expect(within(children).queryAllByText(/Item #1/).length).toBe(1);

      expect(within(parent).queryAllByText(/Item #2/).length).toBe(0);
      expect(within(children).queryAllByText(/Item #2/).length).toBe(0);
    }

    // currently will fail because of the extra render
    // await expect(renderStream).toRenderExactlyTimes(2);
  });

  /**
   * This would be optimal, but would only work if `useFragment` and
   * `useQuery` had exactly the same timing, which is not the case with
   * the current implementation.
   * The best we can do is to make sure that `useFragment` is not
   * faster than `useQuery` in reasonable cases (of course, `useQuery`
   * could trigger a network request on cache update, which would be slower
   * than `useFragment`, no matter how much we delay it).
   * If we change the core implementation into a more synchronous one,
   * we should try to get this test to work, too.
   */
  it.failing("`useFragment` in parent, `useQuery` in child", async () => {
    const item1 = { __typename: "Item", id: 1, title: "Item #1" };
    const item2 = { __typename: "Item", id: 2, title: "Item #2" };
    const query: TypedDocumentNode<{ items: Array<typeof item1> }> = gql`
      query {
        items {
          ...ItemFragment
        }
      }
      ${itemFragment}
    `;
    const cache = new InMemoryCache();
    const client = new ApolloClient({
      cache,
      link: ApolloLink.empty(),
    });
    cache.writeQuery({ query, data: { items: [item1, item2] } });

    function Parent() {
      const { data: data1 } = useFragment({
        fragment: itemFragment,
        from: { __typename: "Item", id: 1 },
      });
      const { data: data2 } = useFragment({
        fragment: itemFragment,
        from: { __typename: "Item", id: 2 },
      });
      return (
        <>
          <div data-testid="parent">
            <p>{JSON.stringify(data1)}</p>
            <p>{JSON.stringify(data2)}</p>
          </div>
          <div data-testid="children">
            <p>
              <Child />
            </p>
          </div>
        </>
      );
    }
    function Child() {
      const { data } = useQuery(query);
      if (!data) throw new Error("should never happen");
      return <>{JSON.stringify(data)}</>;
    }

    using _disabledAct = disableActEnvironment();
    const renderStream = createRenderStream({
      onRender() {
        const parent = screen.getByTestId("parent");
        const children = screen.getByTestId("children");
        expect(within(parent).queryAllByText(/Item #1/).length).toBe(
          within(children).queryAllByText(/Item #1/).length
        );
        expect(within(parent).queryAllByText(/Item #2/).length).toBe(
          within(children).queryAllByText(/Item #2/).length
        );
      },
    });
    await renderStream.render(<Parent />, {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    });

    {
      const { withinDOM } = await renderStream.takeRender();
      expect(withinDOM().queryAllByText(/Item #2/).length).toBe(2);
    }

    cache.evict({
      id: cache.identify(item2),
    });

    {
      const { withinDOM } = await renderStream.takeRender();
      expect(withinDOM().queryAllByText(/Item #2/).length).toBe(0);
    }

    await expect(renderStream).toRenderExactlyTimes(3);
  });
});

test("runs custom document transforms", async () => {
  const fragment = gql`
    fragment TestFragment on Dog {
      id
      name
      breed @custom
    }
  `;

  const documentTransform = new DocumentTransform((document) => {
    return removeDirectivesFromDocument(
      [{ name: "custom", remove: true }],
      document
    )!;
  });

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache(),
    documentTransform,
  });

  client.writeFragment({
    fragment: gql`
      fragment TestFragment on Dog {
        id
        name
      }
    `,
    data: {
      __typename: "Dog",
      id: 1,
      name: "Buddy",
    },
  });

  using _disabledAct = disableActEnvironment();
  const { takeSnapshot } = await renderHookToSnapshotStream(
    () => useFragment({ fragment, from: { __typename: "Dog", id: 1 } }),
    {
      wrapper: ({ children }) => (
        <ApolloProvider client={client}>{children}</ApolloProvider>
      ),
    }
  );

  await expect(takeSnapshot()).resolves.toStrictEqualTyped({
    data: { __typename: "Dog", id: 1, name: "Buddy" },
    dataState: "complete",
    complete: true,
  });

  await expect(takeSnapshot).not.toRerender();
});

describe("works with skip/non-include of all fields, even if the cache doesn't add a `__typename` field", () => {
  const fragment: TypedDocumentNode<
    { __typename?: string; id?: number; name?: string },
    { shouldSkip: boolean; shouldInclude: boolean }
  > = gql`
    fragment TestFragment on Dog {
      id @skip(if: $shouldSkip)
      name @include(if: $shouldInclude)
    }
  `;

  const cache = new InMemoryCache({});
  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache,
  });
  cache.writeFragment({
    fragment,
    data: {
      __typename: "Dog",
      id: 1,
      name: "Buddy",
    },
    id: "Dog:1",
    variables: { shouldSkip: true, shouldInclude: false },
  });
  // we have no good way to prevent `InMemoryCache` from adding __typename
  // but we want to simulate a 3rd party cache that doesn't add `__typename`
  // without building an entire mock cache in this test. Instead we
  // override the diff method to strip it out again
  (cache as ApolloCache).diff = (options) => {
    const diff = (InMemoryCache.prototype.diff<any>).call(cache, options);
    if (diff.result) {
      const { __typename: _, ...rest } = diff.result;
      diff.result = rest;
    }
    return diff;
  };

  test("single from", async () => {
    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () =>
        useFragment({
          fragment,
          from: { __typename: "Dog", id: 1 },
          variables: { shouldSkip: true, shouldInclude: false },
        }),
      { wrapper: createClientWrapper(client) }
    );

    await expect(takeSnapshot()).resolves.toStrictEqualTyped({
      data: {},
      dataState: "complete",
      complete: true,
    });

    await expect(takeSnapshot).not.toRerender();
  });

  test("single from in array", async () => {
    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () =>
        useFragment({
          fragment,
          from: [{ __typename: "Dog", id: 1 }],
          variables: { shouldSkip: true, shouldInclude: false },
        }),
      { wrapper: createClientWrapper(client) }
    );

    await expect(takeSnapshot()).resolves.toStrictEqualTyped({
      data: [{}],
      dataState: "complete",
      complete: true,
    });

    await expect(takeSnapshot).not.toRerender();
  });

  test("multiple from, mixed presence", async () => {
    using _disabledAct = disableActEnvironment();
    const { takeSnapshot } = await renderHookToSnapshotStream(
      () =>
        useFragment({
          fragment,
          from: [
            { __typename: "Dog", id: 1 },
            { __typename: "Dog", id: 2 },
          ],
          variables: { shouldSkip: true, shouldInclude: false },
        }),
      { wrapper: createClientWrapper(client) }
    );

    await expect(takeSnapshot()).resolves.toStrictEqualTyped({
      data: [{}, null],
      dataState: "partial",
      complete: false,
      missing: {
        1: "Dangling reference to missing Dog:2 object",
      },
    });

    await expect(takeSnapshot).not.toRerender();
  });
});

describe.skip("Type Tests", () => {
  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    useFragment({
      fragment: typedNode,
      from: { __typename: "Query" },
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { foo: "bar" } });
    useFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { foo: "bar" } });
    useFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { foo: "bar" } });
    useFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  it("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, variables: {} });
    // @ts-expect-error unknown variable
    useFragment({ fragment, from: null, variables: { foo: "bar" } });
  });

  it("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    // @ts-expect-error
    useFragment({ fragment, from: null });
    // @ts-expect-error
    useFragment({ fragment, from: null, variables: {} });
    // @ts-expect-error no variables argument allowed
    useFragment({ fragment, from: null, variables: { foo: "bar" } });
  });

  it("optional variables are optional to useFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { limit: 10 } });
    useFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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
    useFragment({ fragment, from: null });
    // @ts-expect-error empty variables
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { id: "1" } });
    useFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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
    useFragment({ fragment, from: null });
    // @ts-expect-error empty variables
    useFragment({ fragment, from: null, variables: {} });
    useFragment({ fragment, from: null, variables: { id: "1" } });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    useFragment({
      fragment,
      from: null,
      variables: { id: "1", language: "en" },
    });
    useFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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

  test("UseFragmentOptions interface shape", <TData, TVariables extends
    OperationVariables, TFragmentVariables extends OperationVariables>() => {
    expectTypeOf<
      useFragment.Base.Options<TData, TVariables, TFragmentVariables>
    >().branded.toEqualTypeOf<{
      from:
        | string
        | StoreObject
        | Reference
        | FragmentType<TData>
        | null
        | Array<string | StoreObject | Reference | FragmentType<TData> | null>;
      fragment:
        | DocumentNode
        | TypedDocumentNode<TData, TVariables>
        | TypedFragmentDocumentNode<TData, TFragmentVariables, TVariables>;
      fragmentName?: string;
      optimistic?: boolean;
      client?: ApolloClient;
    }>();
  });

  test("NoInfer prevents adding arbitrary additional fragment variables", () => {
    const fragment = {} as TypedFragmentDocumentNode<
      { foo: string },
      { bar: number }
    >;
    useFragment({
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

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, fragmentVariables: {} });
    useFragment({ fragment, from: null, fragmentVariables: { foo: "bar" } });
    useFragment({ fragment, from: null, fragmentVariables: { bar: "baz" } });
  });

  test("fragmentVariables are optional and can be anything with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    useFragment({ fragment, from: null, variables: { id: "1" } });
    useFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      fragmentVariables: {},
    });
    useFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    });
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, fragmentVariables: {} });
    useFragment({ fragment, from: null, fragmentVariables: { foo: "bar" } });
    useFragment({ fragment, from: null, fragmentVariables: { bar: "baz" } });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    useFragment({ fragment, from: null, fragmentVariables: { size: 1 } });
    useFragment({
      fragment,
      from: null,
      variables: {},
      fragmentVariables: { size: 1 },
    });
    useFragment({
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

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, fragmentVariables: {} });
    useFragment({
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
    useFragment({ fragment, from: null });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error
      fragmentVariables: {},
    });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to useFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    useFragment({ fragment, from: null });
    useFragment({ fragment, from: null, fragmentVariables: {} });
    useFragment({ fragment, from: null, fragmentVariables: { limit: 10 } });
    useFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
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
    useFragment({ fragment, from: null });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    useFragment({ fragment, from: null, fragmentVariables: { id: "1" } });
    useFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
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
    useFragment({ fragment, from: null });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    useFragment({ fragment, from: null, fragmentVariables: { id: "1" } });
    useFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    useFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1", language: "en" },
    });
    useFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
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

    useFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing variables argument
    useFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables argument
    useFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from: null,
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    useFragment({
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

    useFragment({
      fragment,
      from,
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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

    useFragment({
      fragment,
      from,
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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

    useFragment({
      fragment,
      from,
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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

    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
    });
    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    useFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    useFragment({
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
    useFragment({
      fragment,
      from: "User:1",
    });
    // @ts-expect-error missing variables
    useFragment({
      fragment,
      from: "User:1",
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useFragment({
      fragment,
      from: "User:1",
      variables: { locale: "en" },
    });
    useFragment({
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
    useFragment({
      fragment,
      from,
    });
    // @ts-expect-error missing variables
    useFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useFragment({
      fragment,
      from,
      variables: { locale: "en" },
    });
    useFragment({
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
    useFragment({
      fragment,
      from: null,
    });
    // @ts-expect-error missing variables
    useFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
    });
    useFragment({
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
    useFragment({
      fragment,
      from: ["User:1"],
    });
    // @ts-expect-error missing variables
    useFragment({
      fragment,
      from: ["User:1"],
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables
    useFragment({
      fragment,
      from: ["User:1"],
      variables: { locale: "en" },
    });
    useFragment({
      fragment,
      from: ["User:1"],
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });
});
