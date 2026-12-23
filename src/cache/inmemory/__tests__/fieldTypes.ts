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
