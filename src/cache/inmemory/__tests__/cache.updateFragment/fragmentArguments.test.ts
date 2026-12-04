import type { TypedDocumentNode } from "@apollo/client";
import { enableExperimentalFragmentVariables, gql } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import type { WithFragmentInfo } from "@apollo/client/testing/internal";
import { fragmentInfoSymbol } from "@apollo/client/utilities/internal";

enableExperimentalFragmentVariables();

test("binds fragmentVariables to the fragment arguments of the root fragment", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const cache = new InMemoryCache();

  cache.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  cache.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  const update = jest.fn((data: any) => ({
    ...data,
    avatar: "large-updated.png",
  }));

  const result = cache.updateFragment(
    { fragment, id: "User:1", fragmentVariables: { size: 96 } },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    avatar: "large.png",
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large-updated.png",
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":96})': "large-updated.png",
      'avatar({"size":32})': "small.png",
    },
  });

  const updateWithVariables = jest.fn(() => ({
    __typename: "User",
    id: "1",
    avatar: "default.png",
  }));

  cache.updateFragment(
    { fragment, id: "User:1", variables: { size: 96 } },
    updateWithVariables
  );

  expect(updateWithVariables).toHaveBeenCalledTimes(1);
  expect(updateWithVariables).toHaveBeenCalledWith(null);

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      avatar: "default.png",
      'avatar({"size":96})': "large-updated.png",
      'avatar({"size":32})': "small.png",
    },
  });
});

test("applies fragment argument defaults of the root fragment when fragmentVariables omit them", () => {
  const fragment = gql`
    fragment UserCard($size: Int = 48) on User {
      id
      avatar(size: $size)
    }
  `;

  const cache = new InMemoryCache();

  cache.writeFragment({
    fragment,
    fragmentVariables: { size: 48 },
    data: { __typename: "User", id: "1", avatar: "medium.png" },
  });

  const update = jest.fn((data: any) => ({
    ...data,
    avatar: "medium-updated.png",
  }));

  cache.updateFragment({ fragment, id: "User:1" }, update);

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    avatar: "medium.png",
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":48})': "medium-updated.png",
    },
  });

  const updateWithVariables = jest.fn((data: any) => ({
    ...data,
    avatar: "medium-updated-2.png",
  }));

  cache.updateFragment(
    { fragment, id: "User:1", variables: { size: 96 } },
    updateWithVariables
  );

  expect(updateWithVariables).toHaveBeenCalledTimes(1);
  expect(updateWithVariables).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    avatar: "medium-updated.png",
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":48})': "medium-updated-2.png",
    },
  });
});

test("passes null to the update function when there is no data for the root fragment arguments", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  const cache = new InMemoryCache();

  cache.writeFragment({
    fragment,
    fragmentVariables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  const update = jest.fn(() => ({
    __typename: "User",
    id: "1",
    avatar: "small.png",
  }));

  cache.updateFragment(
    { fragment, id: "User:1", fragmentVariables: { size: 32 } },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith(null);

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":96})': "large.png",
      'avatar({"size":32})': "small.png",
    },
  });
});

test("updates operation variables of a nested fragment shadowed by a parent fragment argument from a query result passed to from", () => {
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

  const cache = new InMemoryCache();

  cache.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  const data = cache.readQuery({ query, variables: { x: 99 } });

  expect(data).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 1,
      value: 99,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {
          Foo: { variables: { x: 1 } },
        },
      },
    },
  });

  const update = jest.fn((data: any) => ({
    ...data,
    fooValue: 2,
    value: 100,
  }));

  const result = cache.updateFragment(
    { fragment: fooFragment, fragmentName: "Foo", from: data!.user },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    fooValue: 1,
    value: 99,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 2,
    value: 100,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    ROOT_QUERY: {
      __typename: "Query",
      user: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'value({"x":1})': 2,
      'value({"x":99})': 100,
    },
  });

  expect(cache.readQuery({ query, variables: { x: 99 } })).toStrictEqualTyped({
    user: {
      __typename: "User",
      id: "1",
      fooValue: 2,
      value: 100,
      [fragmentInfoSymbol]: {
        operationVariables: { x: 99 },
        fragments: {
          Foo: { variables: { x: 1 } },
        },
      },
    },
  });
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

  const cache = new InMemoryCache();

  cache.writeQuery({
    query,
    data: { user: { __typename: "User", id: "1", avatar: "large.png" } },
  });

  cache.writeFragment({
    fragment,
    fragmentVariables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small.png" },
  });

  const data = cache.readQuery({ query });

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

  const update = jest.fn((data: any) => ({
    ...data,
    avatar: "small-updated.png",
  }));

  const result = cache.updateFragment(
    { fragment, from: data!.user, fragmentVariables: { size: 32 } },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    avatar: "small.png",
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "small-updated.png",
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    ROOT_QUERY: {
      __typename: "Query",
      user: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":96})': "large.png",
      'avatar({"size":32})': "small-updated.png",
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

  const cache = new InMemoryCache();

  cache.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  cache.writeQuery({
    query: query,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 55 },
    },
  });

  const data = cache.readQuery({ query, variables: { x: 99 } });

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

  const update = jest.fn((data: any) => ({
    ...data,
    fooValue: 2,
    value: 56,
  }));

  const result = cache.updateFragment(
    {
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
    },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    fooValue: 1,
    value: 55,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 2,
    value: 56,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    ROOT_QUERY: {
      __typename: "Query",
      user: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'value({"x":1})': 2,
      'value({"x":99})': 99,
      'value({"x":5})': 56,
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

  const cache = new InMemoryCache();

  cache.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  cache.writeQuery({
    query: otherQuery,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 22, value: 99 },
    },
  });

  const data = cache.readQuery({ query, variables: { x: 99 } });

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

  const update = jest.fn((data: any) => ({
    ...data,
    fooValue: 23,
    value: 100,
  }));

  const result = cache.updateFragment(
    {
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      fragmentVariables: { x: 2 },
    },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    fooValue: 22,
    value: 99,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 23,
    value: 100,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 99 },
      fragments: {},
    },
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    ROOT_QUERY: {
      __typename: "Query",
      user: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'value({"x":1})': 1,
      'value({"x":2})': 23,
      'value({"x":99})': 100,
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

  const cache = new InMemoryCache();

  cache.writeQuery({
    query,
    variables: { x: 99 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 1, value: 99 },
    },
  });

  cache.writeQuery({
    query: otherQuery,
    variables: { x: 5 },
    data: {
      user: { __typename: "User", id: "1", fooValue: 22, value: 55 },
    },
  });

  const data = cache.readQuery({ query, variables: { x: 99 } });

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

  const update = jest.fn((data: any) => ({
    ...data,
    fooValue: 23,
    value: 56,
  }));

  const result = cache.updateFragment(
    {
      fragment: fooFragment,
      fragmentName: "Foo",
      from: data!.user,
      variables: { x: 5 },
      fragmentVariables: { x: 2 },
    },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    fooValue: 22,
    value: 55,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    fooValue: 23,
    value: 56,
    [fragmentInfoSymbol]: {
      operationVariables: { x: 5 },
      fragments: {},
    },
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    ROOT_QUERY: {
      __typename: "Query",
      user: { __ref: "User:1" },
    },
    "User:1": {
      __typename: "User",
      id: "1",
      'value({"x":1})': 1,
      'value({"x":2})': 23,
      'value({"x":5})': 56,
      'value({"x":99})': 99,
    },
  });
});
