import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
import { gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const cache = new InMemoryCache();

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    cache.updateQuery(
      {
        query: typedNode,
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
    const query = gql``;

    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery({ query, variables: {} }, (data) => data);
    cache.updateQuery({ query, variables: { foo: "bar" } }, (data) => data);
    cache.updateQuery({ query, variables: { bar: "baz" } }, (data) => data);
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery({ query, variables: {} }, (data) => data);
    cache.updateQuery({ query, variables: { foo: "bar" } }, (data) => data);
    cache.updateQuery({ query, variables: { bar: "baz" } }, (data) => data);
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }, OperationVariables> =
      gql``;

    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery({ query, variables: {} }, (data) => data);
    cache.updateQuery({ query, variables: { foo: "bar" } }, (data) => data);
    cache.updateQuery({ query, variables: { bar: "baz" } }, (data) => data);
  });

  test("variables are optional when TVariables are empty", () => {
    const query: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery({ query, variables: {} }, (data) => data);
    cache.updateQuery(
      {
        query,
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("is invalid with TVariables as `never`", () => {
    const query: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.updateQuery(
      {
        query,
        // @ts-expect-error
        variables: {},
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
        // @ts-expect-error no variables argument allowed
        variables: {
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("optional variables are optional to cache.updateQuery", () => {
    const query: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery({ query, variables: {} }, (data) => data);
    cache.updateQuery({ query, variables: { limit: 10 } }, (data) => data);
    cache.updateQuery(
      {
        query,
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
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
    const query: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery(
      {
        query,
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateQuery({ query, variables: { id: "1" } }, (data) => data);
    cache.updateQuery(
      {
        query,
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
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
    const query: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    cache.updateQuery({ query }, (data) => data);
    cache.updateQuery(
      {
        query,
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateQuery({ query, variables: { id: "1" } }, (data) => data);
    cache.updateQuery(
      {
        query,
        // @ts-expect-error missing required variable
        variables: { language: "en" },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
        variables: { id: "1", language: "en" },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateQuery(
      {
        query,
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
