import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
import { ApolloClient, ApolloLink, gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    client.writeQuery({
      query: typedNode,
      data: { foo: "foo" },
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const query = gql``;

    client.writeQuery({ query, data: {} });
    client.writeQuery({ query, data: {}, variables: {} });
    client.writeQuery({
      query,
      data: {},
      variables: { foo: "bar" },
    });
    client.writeQuery({
      query,
      data: {},
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }> = gql``;

    client.writeQuery({
      query,
      data: { greeting: "greeting" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }, OperationVariables> =
      gql``;

    client.writeQuery({
      query,
      data: { greeting: "greeting" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional when TVariables are empty", () => {
    const query: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    client.writeQuery({
      query,
      data: { greeting: "greeting" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const query: TypedDocumentNode<{ greeting: string }, never> = gql``;

    // @ts-expect-error
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      // @ts-expect-error
      variables: {},
    });
    client.writeQuery({
      query,
      data: { greeting: "greeting" },
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to client.writeQuery", () => {
    const query: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    client.writeQuery({ query, data: { posts: [] } });
    client.writeQuery({
      query,
      data: { posts: [] },
      variables: {},
    });
    client.writeQuery({
      query,
      data: { posts: [] },
      variables: { limit: 10 },
    });
    client.writeQuery({
      query,
      data: { posts: [] },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeQuery({
      query,
      data: { posts: [] },
      variables: {
        limit: 10,
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const query: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    client.writeQuery({
      query,
      data: { character: "character" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("requires variables with mixed TVariables", () => {
    const query: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    client.writeQuery({
      query,
      data: { character: "character" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: { id: "1", language: "en" },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeQuery({
      query,
      data: { character: "character" },
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });
});
