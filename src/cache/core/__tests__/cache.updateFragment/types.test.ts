import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
import { gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const cache = new InMemoryCache();

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    cache.updateFragment(
      {
        fragment: typedNode,
        id: "ROOT_QUERY",
        variables: {
          bar: 4,
          // @ts-expect-error
          nonExistingVariable: "string",
        },
      },
      (data) => data
    );
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error no variables argument allowed
        variables: {
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("optional variables are optional to cache.updateFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { limit: 10 } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          limit: 10,
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const fragment: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { id: "1" } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("requires variables with mixed TVariables", () => {
    const fragment: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { id: "1" } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error missing required variable
        variables: { language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { id: "1", language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          language: "en",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });
});
