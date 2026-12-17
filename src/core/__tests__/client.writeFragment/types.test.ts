import type {
  OperationVariables,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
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

  test("NoInfer prevents adding arbitrary additional fragment variables", () => {
    const fragment = {} as TypedFragmentDocumentNode<
      { foo: string },
      { bar: number }
    >;
    client.writeFragment({
      fragment,
      id: "ROOT_QUERY",
      data: { foo: "value" },
      fragmentVariables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("does not allow fragmentVariables with an untyped DocumentNode", () => {
    const fragment = gql``;

    client.writeFragment({ fragment, id: "User:1", data: {} });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { bar: "baz" },
    });

    const options = {
      fragment,
      id: "User:1",
      data: {},
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    client.writeFragment(options);
  });

  test("does not allow fragmentVariables with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });

    const options = {
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    client.writeFragment(options);
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { bar: "baz" },
    });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { size: 1 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: {},
      fragmentVariables: { size: 1 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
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

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      // @ts-expect-error
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to client.writeFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    client.writeFragment({ fragment, id: "User:1", data: { posts: [] } });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: { limit: 10 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1", language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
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

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing variables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error operation variable passed to fragmentVariables
        locale: "en",
      },
    });
  });

  test("infers TData from a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {
        // @ts-expect-error data is typed from the fragment
        avatar: 1,
      },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
  });

  test("allows explicit TData and TVariables generic arguments", () => {
    const fragment = gql``;

    client.writeFragment<{ greeting: string }, { id: string }>({
      fragment,
      id: "User:1",
      data: { greeting: "hello" },
      variables: { id: "1" },
    });
    client.writeFragment<{ greeting: string }, { id: string }>({
      fragment,
      id: "User:1",
      data: { greeting: "hello" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("does not allow an explicit TFragmentVariables generic argument", () => {
    const fragment = gql``;

    client.writeFragment<
      // @ts-expect-error TFragmentVariables cannot be specified
      { greeting: string },
      { size: number },
      { id: string }
    >({
      fragment,
      id: "User:1",
      data: { greeting: "hello" },
      variables: { id: "1" },
      fragmentVariables: { size: 32 },
    });
  });

  test("does not allow explicit generic arguments with a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number }
    > = gql``;

    client.writeFragment<{ avatar: string }>({
      // @ts-expect-error TypedFragmentDocumentNode requires type inference
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      // @ts-expect-error fragmentVariables requires type inference
      fragmentVariables: { size: 32 },
    });
  });
});
