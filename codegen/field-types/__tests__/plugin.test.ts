import { codegen } from "@graphql-codegen/core";
import type { Types } from "@graphql-codegen/plugin-helpers";
import { gql } from "graphql-tag";

import * as fieldTypesPlugin from "../plugin.js";

const schema = gql`
  interface Node {
    id: ID!
  }

  interface Character {
    id: ID!
    home: Location
    friends: [Character!]!
  }

  interface Location {
    name: String!
  }

  enum Color {
    BLUE
    GREEN
  }

  type Planet implements Location {
    name: String!
    residents(first: Int): [Human!]!
  }

  type Ship implements Location {
    name: String!
    captain: Human
  }

  type Human implements Node & Character {
    id: ID!
    home: Planet
    friends: [Character!]!
    ships: [[Ship!]!]!
    eyeColor: Color
  }

  type Droid implements Node & Character {
    id: ID!
    home: Ship
    friends: [Character!]!
    owner: Human
  }

  union SearchResult = Human | Droid | Planet

  type Query {
    human(id: ID!): Human
    node(id: ID!): Node
    character: Character
    search(text: String): [SearchResult!]!
  }

  type Mutation {
    addShip(name: String!): Ship
  }

  type Subscription {
    shipAdded: Ship
  }
`;

describe("without filtering by documents", () => {
  const config = { filterByDocuments: false };

  test("outputs every field that returns an object type", async () => {
    // Fields that return an interface or union (`node`, `character`, `search`
    // and `friends`), a scalar or an enum are omitted. The `home` field returns
    // an interface on `Character`, but an object type on `Human` and `Droid`.
    await expect(generateConfig({ schema, config })).resolves.toStrictEqual({
      Planet: { residents: "Human" },
      Ship: { captain: "Human" },
      Human: { home: "Planet", ships: "Ship" },
      Droid: { home: "Ship", owner: "Human" },
      Query: { human: "Human" },
      Mutation: { addShip: "Ship" },
      Subscription: { shipAdded: "Ship" },
    });
  });

  test("outputs the names of custom root types", async () => {
    await expect(
      generateConfig({
        schema: gql`
          schema {
            query: RootQuery
          }

          type RootQuery {
            user: User
          }

          type User {
            id: ID!
          }
        `,
        config,
      })
    ).resolves.toStrictEqual({ RootQuery: { user: "User" } });
  });

  test("outputs an empty entry for object types that are not listed otherwise", async () => {
    await expect(
      generateConfig({
        schema: gql`
          union SearchResult = Book | Author

          type Book {
            title: String
            author: Author
          }

          type Author {
            name: String
          }

          type Magazine {
            title: String
          }

          type Query {
            search: [SearchResult!]!
          }
        `,
        config,
      })
    ).resolves.toStrictEqual({
      Book: { author: "Author" },
      Magazine: {},
      Query: {},
    });
  });
});

describe("filtering by documents", () => {
  test("outputs an empty object when there are no documents", async () => {
    await expect(generateConfig({ schema })).resolves.toStrictEqual({});
  });

  test("outputs only fields selected by the documents", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query GetHuman {
                human(id: 1) {
                  id
                  home {
                    name
                  }
                }
              }
            `,
          },
          {
            document: gql`
              mutation AddShip {
                addShip(name: "Falcon") {
                  name
                }
              }

              subscription ShipAdded {
                shipAdded {
                  captain {
                    id
                  }
                }
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({
      Ship: { captain: "Human" },
      Human: { home: "Planet" },
      Query: { human: "Human" },
      Mutation: { addShip: "Ship" },
      Subscription: { shipAdded: "Ship" },
    });
  });

  test("uses the field name instead of the alias", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query {
                luke: human(id: 1) {
                  id
                }
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({ Query: { human: "Human" } });
  });

  test("collects fields from fragments and inline fragments", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query {
                search {
                  ... on Droid {
                    owner {
                      ...HumanFields
                    }
                  }
                  ... on Planet {
                    residents {
                      id
                    }
                  }
                }
              }
            `,
          },
          {
            document: gql`
              fragment HumanFields on Human {
                ships {
                  name
                }
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({
      Planet: { residents: "Human" },
      Human: { ships: "Ship" },
      Droid: { owner: "Human" },
    });
  });

  test("outputs the type returned by each object type when a field is selected on an interface", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query {
                character {
                  home {
                    name
                  }
                }
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({
      Human: { home: "Planet" },
      Droid: { home: "Ship" },
    });
  });

  test("outputs an empty entry for fragments on object types that are not listed otherwise", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query {
                human(id: 1) {
                  ...HumanFields
                }
                node(id: 1) {
                  ...NodeFields
                }
              }

              fragment HumanFields on Human {
                id
              }

              fragment NodeFields on Node {
                id
              }

              fragment DroidFields on Droid {
                id
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({ Query: { human: "Human" }, Droid: {} });
  });

  test("ignores introspection fields", async () => {
    await expect(
      generateConfig({
        schema,
        documents: [
          {
            document: gql`
              query {
                __schema {
                  queryType {
                    name
                  }
                }
              }
            `,
          },
        ],
      })
    ).resolves.toStrictEqual({});
  });
});

const formatSchema = gql`
  type Query {
    user: User
  }

  type User {
    id: ID!
  }
`;

test.each(["field-types.ts", "field-types.tsx"])(
  "outputs TypeScript format for %s",
  async (filename) => {
    await expect(
      runCodegen({
        schema: formatSchema,
        config: { filterByDocuments: false },
        filename,
      })
    ).resolves.toBe(
      `
import type { FieldTypesMap } from "@apollo/client/cache";

export const fieldTypes: FieldTypesMap = {
  "Query": {
    "user": "User"
  }
};
`.trim()
    );
  }
);

test.each(["field-types.js", "field-types.jsx"])(
  "outputs JSDoc format for %s",
  async (filename) => {
    await expect(
      runCodegen({
        schema: formatSchema,
        config: { filterByDocuments: false },
        filename,
      })
    ).resolves.toBe(
      `
/** @type {import("@apollo/client/cache").FieldTypesMap} */
export const fieldTypes = {
  "Query": {
    "user": "User"
  }
};
`.trim()
    );
  }
);

test.each(["field-types.json", "field-types"])(
  "throws on unsupported file extension for %s",
  async (filename) => {
    await expect(
      runCodegen({ schema: formatSchema, filename })
    ).rejects.toThrow(/requires extension to be one of/);
  }
);

async function runCodegen(
  options: Partial<Omit<Types.GenerateOptions, "schema">> &
    Pick<Types.GenerateOptions, "schema">
) {
  return await codegen({
    filename: "field-types.ts",
    documents: [],
    plugins: [{ "@apollo/client-graphql-codegen/field-types": {} }],
    pluginMap: {
      "@apollo/client-graphql-codegen/field-types": fieldTypesPlugin,
    },
    config: {},
    ...options,
  });
}

async function generateConfig(options: Parameters<typeof runCodegen>[0]) {
  const output = await runCodegen(options);

  return JSON.parse(
    output.slice(output.lastIndexOf(" = ") + 3, output.lastIndexOf(";"))
  );
}
