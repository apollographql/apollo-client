import type {
  ApolloClient,
  DataValue,
  ObservableQuery,
  TypedDocumentNode,
} from "@apollo/client";
import type { ApolloCache, OptionalTypename } from "@apollo/client/cache";
import type { useMutation } from "@apollo/client/react";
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

interface Droid {
  __typename: "Droid";
  id: string;
  model: string;
}

interface PersonQuery {
  __typename: "Query";
  person: Person;
  people: ReadonlyArray<Person>;
}

type Branded = string & { __brand: "Branded" };

declare module "@apollo/client" {
  export interface TypeOverrides extends OptionalTypename.TypeOverrides {}
}

declare const cache: ApolloCache;
declare const client: ApolloClient;
declare const query: TypedDocumentNode<PersonQuery, {}>;
declare const fragment: TypedDocumentNode<Person, {}>;
declare const observable: ObservableQuery<PersonQuery, {}>;

const homeworld = { id: "1", name: "Tatooine" };
const person = { id: "1", name: "Luke", homeworld };
const data = { person, people: [person, { ...person, homeworld: null }] };

test("makes `__typename` optional at every level", () => {
  expectTypeOf<DataValue.Writable<Person>>().toEqualTypeOf<{
    __typename?: "Person";
    id: string;
    name: string;
    homeworld: {
      __typename?: "Planet";
      id: string;
      name: string;
    } | null;
  }>();
});

test("keeps the other fields and the value of `__typename` checked", () => {
  type Result = DataValue.Writable<Person>;

  const _omitted: Result = person;
  const _included: Result = { __typename: "Person", ...person };
  // @ts-expect-error __typename must match
  const _wrongTypename: Result = { ...person, __typename: "Planet" };
  // @ts-expect-error name is required
  const _missingField: Result = { id: "1", homeworld };
  // @ts-expect-error id must be a string
  const _wrongField: Result = { ...person, id: 1 };
});

test("requires `__typename` on objects that can be one of several types", () => {
  type Union = DataValue.Writable<{ hero: Person | Droid | null }>;

  const _included: Union = { hero: { __typename: "Person", ...person } };
  const _null: Union = { hero: null };
  // @ts-expect-error __typename is required
  const _omitted: Union = { hero: person };

  type Interface = DataValue.Writable<{
    node: { __typename: "Person" | "Droid"; id: string };
  }>;

  const _interfaceIncluded: Interface = {
    node: { __typename: "Droid", id: "1" },
  };
  // @ts-expect-error __typename is required
  const _interfaceOmitted: Interface = { node: { id: "1" } };

  type PartiallySelected = DataValue.Writable<{
    node: { __typename: "Droid"; model: string } | { id: string };
  }>;

  // @ts-expect-error __typename is required to select `model`
  const _partiallySelected: PartiallySelected = { node: { model: "R2" } };
});

test("makes `__typename` optional below objects that require it", () => {
  const _union: DataValue.Writable<{ hero: Person | Droid }> = {
    hero: { __typename: "Person", id: "1", name: "Luke", homeworld },
  };
});

test("makes `__typename` optional when union members share a type", () => {
  type Result = DataValue.Writable<{
    person:
      | { __typename: "Person"; id: string }
      | { __typename: "Person"; id: string; name: string };
  }>;

  const _omitted: Result = { person: { id: "1", name: "Luke" } };
});

test("does not change types without a `__typename`", () => {
  expectTypeOf<DataValue.Writable<any>>().toBeAny();
  expectTypeOf<DataValue.Writable<unknown>>().toBeUnknown();
  expectTypeOf<DataValue.Writable<{ a: any }>>().toEqualTypeOf<{ a: any }>();
  expectTypeOf<DataValue.Writable<Record<string, any>>>().toEqualTypeOf<
    Record<string, any>
  >();
  expectTypeOf<
    DataValue.Writable<{
      readonly a: Branded;
      b?: number | null;
      c: Array<string | null>;
      d: Record<string, unknown>;
    }>
  >().toEqualTypeOf<{
    readonly a: Branded;
    b?: number | null;
    c: Array<string | null>;
    d: Record<string, unknown>;
  }>();

  const _date: DataValue.Writable<{ date: Date }> = { date: new Date() };
});

test("applies to queries", () => {
  cache.writeQuery({ query, data });
  client.writeQuery({ query, data });
  cache.write({ query, result: data });

  cache.writeQuery({
    query,
    // @ts-expect-error people is required
    data: { person },
  });
});

test("applies to fragments", () => {
  cache.writeFragment({ fragment, data: person });
  cache.writeFragment({ fragment, id: "Person:1", data: person });
  client.writeFragment({ fragment, id: "Person:1", data: person });

  cache.writeFragment({
    fragment,
    // @ts-expect-error homeworld is required
    data: { id: "1", name: "Luke" },
  });
});

test("requires `__typename` for fragments on an interface or union type", () => {
  const nodeFragment = {} as TypedDocumentNode<
    { __typename: "Person" | "Droid"; id: string },
    {}
  >;
  const heroFragment = {} as TypedDocumentNode<Person | Droid, {}>;

  cache.writeFragment({
    fragment: nodeFragment,
    data: { __typename: "Droid", id: "1" },
  });
  cache.writeFragment({
    fragment: nodeFragment,
    // @ts-expect-error __typename is required
    data: { id: "1" },
  });
  cache.writeFragment({
    fragment: heroFragment,
    data: { __typename: "Person", ...person },
  });
  cache.writeFragment({
    fragment: heroFragment,
    // @ts-expect-error __typename is required
    data: person,
  });
});

test("applies to the data returned from update functions", () => {
  cache.updateQuery({ query }, (previous) => {
    expectTypeOf(previous).toEqualTypeOf<PersonQuery | null>();

    return data;
  });
  cache.updateQuery({ query }, (previous) => previous);
  cache.updateQuery({ query }, (previous) => {
    if (!previous) return;

    return { ...previous, people: [...previous.people, person] };
  });

  cache.updateFragment({ fragment, id: "Person:1" }, (previous) => {
    expectTypeOf(previous).toEqualTypeOf<Person | null>();
    if (!previous) return;

    return { ...previous, homeworld };
  });
  cache.updateFragment({ fragment, id: "Person:1" }, () => person);

  observable.updateQuery(() => data);
});

test("applies to optimistic responses", () => {
  const mutation = query;

  void client.mutate({ mutation, optimisticResponse: data });
  void client.mutate({ mutation, optimisticResponse: () => data });
  void client.mutate({
    mutation,
    optimisticResponse: (_, { IGNORE }) => IGNORE,
  });
  void client.mutate({
    mutation,
    // @ts-expect-error people is required
    optimisticResponse: { person },
  });

  const _options: useMutation.Options<PersonQuery, {}> = {
    optimisticResponse: data,
  };
});

test("applies to mocks", () => {
  const _object: MockLink.MockedResponse<PersonQuery, {}> = {
    request: { query },
    result: { data },
  };
  const _function: MockLink.MockedResponse<PersonQuery, {}> = {
    request: { query },
    result: () => ({ data }),
  };
  const _invalid: MockLink.MockedResponse<PersonQuery, {}> = {
    request: { query },
    // @ts-expect-error people is required
    result: { data: { person } },
  };
});

test("does not change the data you read", async () => {
  expectTypeOf(cache.readQuery({ query })).toEqualTypeOf<PersonQuery | null>();
  expectTypeOf(
    cache.readFragment({ fragment, id: "Person:1" })
  ).toEqualTypeOf<Person | null>();

  const result = await client.query({ query });

  expectTypeOf(result.data).toEqualTypeOf<PersonQuery | undefined>();
});
