import type { GraphQLSchema } from "graphql";
import {
  buildSchema,
  getNamedType,
  isAbstractType,
  isObjectType,
} from "graphql";

import { ApolloClient, gql, NetworkStatus } from "@apollo/client";
import type { FieldTypesMap, PossibleTypesMap } from "@apollo/client/cache";
import { InMemoryCache } from "@apollo/client/cache";
import { MockLink } from "@apollo/client/testing";
import {
  ObservableStream,
  spyOnConsole,
} from "@apollo/client/testing/internal";

const schema = buildSchema(`
  interface Node {
    id: ID!
  }

  type Person implements Node {
    id: ID!
    name: String!
    homeworld: Planet
    friends(first: Int): [Person!]!
    address: Address
  }

  type Planet implements Node {
    id: ID!
    name: String!
  }

  type Address {
    street: String
    city: String
  }

  union SearchResult = Person | Planet

  type Query {
    person(id: ID): Person
    people: [[Person!]!]!
    node(id: ID): Node
    search: [SearchResult!]!
  }

  type Mutation {
    renamePerson(id: ID!, name: String!): Person
  }
`);

// Shows that the whole configuration can be derived from a schema.
function getCacheConfig(schema: GraphQLSchema) {
  const fieldTypes: FieldTypesMap = {};
  const possibleTypes: PossibleTypesMap = {};

  for (const type of Object.values(schema.getTypeMap())) {
    if (type.name.startsWith("__")) continue;

    if (isAbstractType(type)) {
      possibleTypes[type.name] = schema
        .getPossibleTypes(type)
        .map(({ name }) => name);
    }

    if (isObjectType(type)) {
      for (const field of Object.values(type.getFields())) {
        const fieldType = getNamedType(field.type);
        if (isObjectType(fieldType)) {
          (fieldTypes[type.name] ||= {})[field.name] = fieldType.name;
        }
      }
    }
  }

  return { fieldTypes, possibleTypes };
}

const config = getCacheConfig(schema);

test("only includes fields that return a single object type", () => {
  expect(config.fieldTypes).toStrictEqual({
    Person: { homeworld: "Planet", friends: "Person", address: "Address" },
    Query: { person: "Person", people: "Person" },
    Mutation: { renamePerson: "Person" },
  });
});

test("stores the same data with and without `__typename`", () => {
  using _ = spyOnConsole("warn", "error");
  const query = gql`
    query {
      luke: person(id: 1) {
        id
        name
        homeworld {
          id
          name
        }
        friends(first: 1) {
          id
          name
        }
        address {
          city
        }
      }
      people {
        id
        name
      }
    }
  `;

  const withTypename = new InMemoryCache();
  withTypename.writeQuery({
    query,
    data: {
      luke: {
        __typename: "Person",
        id: 1,
        name: "Luke",
        homeworld: { __typename: "Planet", id: 1, name: "Tatooine" },
        friends: [{ __typename: "Person", id: 2, name: "Han" }],
        address: { __typename: "Address", city: "Anchorhead" },
      },
      people: [
        [{ __typename: "Person", id: 1, name: "Luke" }],
        [{ __typename: "Person", id: 3, name: "Leia" }],
      ],
    },
  });

  const withoutTypename = new InMemoryCache(config);
  withoutTypename.writeQuery({
    query,
    data: {
      luke: {
        id: 1,
        name: "Luke",
        homeworld: { id: 1, name: "Tatooine" },
        friends: [{ id: 2, name: "Han" }],
        address: { city: "Anchorhead" },
      },
      people: [[{ id: 1, name: "Luke" }], [{ id: 3, name: "Leia" }]],
    },
  });

  expect(withoutTypename.extract()).toStrictEqual(withTypename.extract());
  expect(Object.keys(withoutTypename.extract()).sort()).toStrictEqual([
    "Person:1",
    "Person:2",
    "Person:3",
    "Planet:1",
    "ROOT_QUERY",
  ]);
  expect(withoutTypename.readQuery({ query })).toStrictEqual(
    withTypename.readQuery({ query })
  );
  expect(console.warn).not.toHaveBeenCalled();
  expect(console.error).not.toHaveBeenCalled();
});

test("prefers the `__typename` in the data over the inferred type", () => {
  const cache = new InMemoryCache({ fieldTypes: { Query: { me: "User" } } });

  cache.writeQuery({
    query: gql`
      query {
        me {
          id
        }
      }
    `,
    data: { me: { __typename: "Admin", id: 1 } },
  });

  expect(cache.extract()).toStrictEqual({
    ROOT_QUERY: { __typename: "Query", me: { __ref: "Admin:1" } },
    "Admin:1": { __typename: "Admin", id: 1 },
  });
});

test("matches fragments against the inferred type", () => {
  using _ = spyOnConsole("warn", "error");
  const cache = new InMemoryCache(config);
  const query = gql`
    query {
      person {
        ...NodeFields
        ...PersonFields
        ... on Planet {
          climate
        }
      }
    }

    fragment NodeFields on Node {
      id
    }

    fragment PersonFields on Person {
      name
      homeworld {
        ...NodeFields
      }
    }
  `;

  cache.writeQuery({
    query,
    data: { person: { id: 1, name: "Luke", homeworld: { id: 1 } } },
  });

  expect(cache.extract()).toStrictEqual({
    ROOT_QUERY: { __typename: "Query", person: { __ref: "Person:1" } },
    "Person:1": {
      __typename: "Person",
      id: 1,
      name: "Luke",
      homeworld: { __ref: "Planet:1" },
    },
    "Planet:1": { __typename: "Planet", id: 1 },
  });
  expect(console.warn).not.toHaveBeenCalled();
  expect(console.error).not.toHaveBeenCalled();
});

test("applies the type policies of the inferred type", () => {
  const cache = new InMemoryCache({
    ...config,
    typePolicies: {
      Person: { keyFields: ["name"] },
      Address: { merge: true },
    },
  });

  cache.writeQuery({
    query: gql`
      query {
        person {
          name
          address {
            street
          }
        }
      }
    `,
    data: { person: { name: "Luke", address: { street: "Main" } } },
  });
  cache.writeQuery({
    query: gql`
      query {
        person {
          name
          address {
            city
          }
        }
      }
    `,
    data: { person: { name: "Luke", address: { city: "Anchorhead" } } },
  });

  expect(cache.extract()).toStrictEqual({
    ROOT_QUERY: {
      __typename: "Query",
      person: { __ref: 'Person:{"name":"Luke"}' },
    },
    'Person:{"name":"Luke"}': {
      __typename: "Person",
      name: "Luke",
      address: { __typename: "Address", street: "Main", city: "Anchorhead" },
    },
  });
});

test("infers types below a custom root query type", () => {
  const cache = new InMemoryCache({
    fieldTypes: { RootQuery: { person: "Person" } },
    typePolicies: { RootQuery: { queryType: true } },
  });

  cache.writeQuery({
    query: gql`
      query {
        person {
          id
        }
      }
    `,
    data: { person: { id: 1 } },
  });

  expect(cache.extract()).toStrictEqual({
    ROOT_QUERY: { __typename: "RootQuery", person: { __ref: "Person:1" } },
    "Person:1": { __typename: "Person", id: 1 },
  });
});

test("infers types below an entity written with `writeFragment`", () => {
  const cache = new InMemoryCache(config);

  cache.writeFragment({
    fragment: gql`
      fragment PersonFields on Person {
        id
        homeworld {
          id
        }
      }
    `,
    data: { __typename: "Person", id: 1, homeworld: { id: 1 } },
  });

  expect(cache.extract()).toStrictEqual({
    "Person:1": {
      __typename: "Person",
      id: 1,
      homeworld: { __ref: "Planet:1" },
    },
    "Planet:1": { __typename: "Planet", id: 1 },
    __META: { extraRootIds: ["Person:1"] },
  });
});

describe("the outermost object written with a fragment", () => {
  const fragment = gql`
    fragment PersonFields on Person {
      id
      name
      homeworld {
        id
      }
    }
  `;
  const nodeFragment = gql`
    fragment NodeFields on Node {
      id
    }
  `;
  const data = { id: 1, name: "Luke", homeworld: { id: 1 } };
  const expected = {
    "Person:1": {
      __typename: "Person",
      id: 1,
      name: "Luke",
      homeworld: { __ref: "Planet:1" },
    },
    "Planet:1": { __typename: "Planet", id: 1 },
    __META: { extraRootIds: ["Person:1"] },
  };

  test.each([
    ["no identifier", {}],
    ["`id`", { id: "Person:1" }],
    ["`from`", { from: { __typename: "Person", id: 1 } }],
  ])("infers the type from the type condition with %s", (_, options) => {
    using _console = spyOnConsole("warn", "error");
    const cache = new InMemoryCache(config);

    const ref = cache.writeFragment({ fragment, data, ...options });

    expect(ref).toStrictEqual({ __ref: "Person:1" });
    expect(cache.extract()).toStrictEqual(expected);
    expect(cache.readFragment({ fragment, id: "Person:1" })).toStrictEqual({
      __typename: "Person",
      id: 1,
      name: "Luke",
      homeworld: { __typename: "Planet", id: 1 },
    });
    expect(console.warn).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  test("uses the fragment selected by `fragmentName`", () => {
    const cache = new InMemoryCache(config);

    cache.writeFragment({
      fragment: gql`
        fragment PlanetFields on Planet {
          id
        }

        fragment PersonFields on Person {
          id
          homeworld {
            ...PlanetFields
          }
        }
      `,
      fragmentName: "PersonFields",
      data: { id: 1, homeworld: { id: 1 } },
    });

    expect(cache.extract()).toStrictEqual({
      "Person:1": {
        __typename: "Person",
        id: 1,
        homeworld: { __ref: "Planet:1" },
      },
      "Planet:1": { __typename: "Planet", id: 1 },
      __META: { extraRootIds: ["Person:1"] },
    });
  });

  test("infers the type of data returned from `updateFragment`", () => {
    const cache = new InMemoryCache(config);
    cache.writeFragment({ fragment, data });

    cache.updateFragment({ fragment, id: "Person:1" }, () => ({
      ...data,
      name: "Luke S.",
    }));

    expect(cache.extract()).toStrictEqual({
      ...expected,
      "Person:1": { ...expected["Person:1"], name: "Luke S." },
    });
  });

  test("writes to the root query with a fragment on the query type", () => {
    const cache = new InMemoryCache(config);

    cache.writeFragment({
      fragment: gql`
        fragment QueryFields on Query {
          person {
            id
          }
        }
      `,
      data: { person: { id: 1 } },
    });

    expect(cache.extract()).toMatchObject({
      ROOT_QUERY: { __typename: "Query", person: { __ref: "Person:1" } },
      "Person:1": { __typename: "Person", id: 1 },
    });
  });

  test("prefers the `__typename` in the data and in the cache over the type condition", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache(config);

    cache.writeFragment({
      fragment: nodeFragment,
      data: { __typename: "Planet", id: 1 },
    });
    cache.writeFragment({
      fragment: nodeFragment,
      id: "Planet:1",
      data: { id: 1 },
    });

    expect(cache.extract()).toStrictEqual({
      "Planet:1": { __typename: "Planet", id: 1 },
      __META: { extraRootIds: ["Planet:1"] },
    });
    expect(console.warn).not.toHaveBeenCalled();
  });

  test("warns once and never uses an abstract type condition as the `__typename`", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache({
      ...config,
      fieldTypes: { ...config.fieldTypes, Query: { node: "Node" } },
    });

    for (const id of [1, 2]) {
      cache.writeFragment({
        fragment: nodeFragment,
        id: `Person:${id}`,
        data: { id },
      });
    }

    expect(cache.extract()).toStrictEqual({
      "Person:1": {},
      "Person:2": {},
      __META: { extraRootIds: ["Person:1", "Person:2"] },
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("written with a fragment on '%s'"),
      "Node",
      "Node",
      "Node"
    );
  });

  test("infers types that `fieldTypes` lists without any fields", () => {
    using _ = spyOnConsole("warn");
    const options = {
      fragment: gql`
        fragment DroidFields on Droid {
          id
        }
      `,
      id: "Droid:1",
      data: { id: 1 },
    };

    const cache = new InMemoryCache(config);
    cache.writeFragment(options);

    expect(cache.extract()).toStrictEqual({
      "Droid:1": {},
      __META: { extraRootIds: ["Droid:1"] },
    });
    expect(console.warn).toHaveBeenCalledTimes(1);

    const cacheWithDroid = new InMemoryCache({
      ...config,
      fieldTypes: { ...config.fieldTypes, Droid: {} },
    });
    cacheWithDroid.writeFragment(options);

    expect(cacheWithDroid.readFragment(options)).toStrictEqual({
      __typename: "Droid",
      id: 1,
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  test("does not infer the type when a query spreads several fragments", () => {
    const cache = new InMemoryCache(config);

    cache.writeQuery({
      query: gql`
        query {
          ... on Person {
            id
          }
          ... on Planet {
            id
          }
        }
      `,
      id: "Planet:1",
      data: { id: 1 },
    });

    expect(cache.extract()).toStrictEqual({
      "Planet:1": {},
      __META: { extraRootIds: ["Planet:1"] },
    });
  });

  test("does not infer the type when `fieldTypes` is not configured", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache();

    cache.writeFragment({ fragment, id: "Person:1", data });

    expect(cache.extract()).toStrictEqual({
      "Person:1": {},
      __META: { extraRootIds: ["Person:1"] },
    });
    expect(console.warn).not.toHaveBeenCalled();
  });
});

test("does not report an inferred `__typename` as a missing field", () => {
  using _ = spyOnConsole("error");
  const cache = new InMemoryCache(config);
  const query = gql`
    query {
      person {
        __typename
        id
      }
    }
  `;

  cache.writeQuery({ query, data: { person: { id: 1 } } });

  expect(cache.readQuery({ query })).toStrictEqual({
    person: { __typename: "Person", id: 1 },
  });
  expect(console.error).not.toHaveBeenCalled();
});

describe("fields that return an abstract type", () => {
  const query = gql`
    query {
      node {
        id
        ... on Person {
          homeworld {
            id
          }
        }
      }
    }
  `;

  test("warns once and does not normalize the object", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache(config);

    cache.writeQuery({ query, data: { node: { id: 1 } } });
    cache.writeQuery({ query, data: { node: { id: 2 } } });

    expect(cache.extract()).toStrictEqual({
      ROOT_QUERY: { __typename: "Query", node: { id: 2 } },
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("Could not infer the `__typename`"),
      "Query.node"
    );
  });

  test("never uses an abstract type from `fieldTypes` as the `__typename`", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache({
      ...config,
      fieldTypes: { Query: { node: "Node" } },
    });

    cache.writeQuery({ query, data: { node: { id: 1 } } });

    expect(cache.extract()).toStrictEqual({
      ROOT_QUERY: { __typename: "Query", node: { id: 1 } },
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  test("resumes inference below an object that includes its `__typename`", () => {
    using _ = spyOnConsole("warn");
    const cache = new InMemoryCache(config);

    cache.writeQuery({
      query,
      data: { node: { __typename: "Person", id: 1, homeworld: { id: 1 } } },
    });

    expect(cache.extract()).toStrictEqual({
      ROOT_QUERY: { __typename: "Query", node: { __ref: "Person:1" } },
      "Person:1": {
        __typename: "Person",
        id: 1,
        homeworld: { __ref: "Planet:1" },
      },
      "Planet:1": { __typename: "Planet", id: 1 },
    });
    expect(console.warn).not.toHaveBeenCalled();
  });
});

test("does not change writes when `fieldTypes` is not configured", () => {
  using _ = spyOnConsole("warn");
  const cache = new InMemoryCache();

  cache.writeQuery({
    query: gql`
      query {
        person {
          id
        }
      }
    `,
    data: { person: { id: 1 } },
  });

  expect(cache.extract()).toStrictEqual({
    ROOT_QUERY: { __typename: "Query", person: { id: 1 } },
  });
  expect(console.warn).not.toHaveBeenCalled();
});

test("works with mocks and optimistic responses that omit `__typename`", async () => {
  using _ = spyOnConsole("warn", "error");
  const query = gql`
    query {
      person(id: 1) {
        id
        name
      }
    }
  `;
  const mutation = gql`
    mutation {
      renamePerson(id: 1, name: "Luke S.") {
        id
        name
      }
    }
  `;
  const client = new ApolloClient({
    cache: new InMemoryCache(config),
    link: new MockLink([
      {
        request: { query },
        result: { data: { person: { id: 1, name: "Luke" } } },
        delay: 0,
      },
      {
        request: { query: mutation },
        result: { data: { renamePerson: { id: 1, name: "Luke S." } } },
        delay: 20,
      },
    ]),
  });

  const stream = new ObservableStream(
    client.watchQuery({ query, notifyOnNetworkStatusChange: false })
  );

  await expect(stream).toEmitTypedValue({
    data: { person: { __typename: "Person", id: 1, name: "Luke" } },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });

  const promise = client.mutate({
    mutation,
    optimisticResponse: { renamePerson: { id: 1, name: "Optimistic" } },
  });

  await expect(stream).toEmitTypedValue({
    data: { person: { __typename: "Person", id: 1, name: "Optimistic" } },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });
  await expect(stream).toEmitTypedValue({
    data: { person: { __typename: "Person", id: 1, name: "Luke S." } },
    dataState: "complete",
    loading: false,
    networkStatus: NetworkStatus.ready,
    partial: false,
  });

  await promise;
  await expect(stream).not.toEmitAnything();
  expect(console.warn).not.toHaveBeenCalled();
  expect(console.error).not.toHaveBeenCalled();
});
