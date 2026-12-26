import type { DataValue, TypedDocumentNode } from "@apollo/client";
import type { ApolloCache } from "@apollo/client/cache";
import type { MockLink } from "@apollo/client/testing";
import { expectTypeOf } from "expect-type";

declare function test(name: string, fn: () => void): void;

interface Planet {
  __typename: "Planet";
  id: string;
  name: string;
}

interface Person {
  __typename: "Person";
  id: string;
  name: string;
  homeworld: Planet | null;
}

interface PersonQuery {
  person: Person;
}

declare const cache: ApolloCache;
declare const query: TypedDocumentNode<PersonQuery, {}>;

test("resolves to `TData` when no override is declared", () => {
  expectTypeOf<DataValue.Writable<PersonQuery>>().toEqualTypeOf<PersonQuery>();
});

test("requires `__typename` in written data", () => {
  cache.writeQuery({
    query,
    data: {
      // @ts-expect-error __typename is required
      person: { id: "1", name: "Luke", homeworld: null },
    },
  });

  const _mock: MockLink.MockedResponse<PersonQuery> = {
    request: { query },
    result: {
      data: {
        // @ts-expect-error __typename is required
        person: { id: "1", name: "Luke", homeworld: null },
      },
    },
  };
});
