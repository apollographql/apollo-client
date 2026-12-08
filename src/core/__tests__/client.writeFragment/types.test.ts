import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
import { ApolloClient, ApolloLink, gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    client.writeFragment({
      fragment: typedNode,
      id: "ROOT_QUERY",
      data: { foo: "foo" },
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    client.writeFragment({ fragment, id: "User:1", data: {} });
    client.writeFragment({ fragment, id: "User:1", data: {}, variables: {} });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    // @ts-expect-error
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      // @ts-expect-error
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to client.writeFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    client.writeFragment({ fragment, id: "User:1", data: { posts: [] } });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: { limit: 10 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: {
        limit: 10,
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const fragment: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("requires variables with mixed TVariables", () => {
    const fragment: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1", language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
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
