import { gql } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { bigIntScalar, dateScalar } from "@apollo/client/testing/internal";

test("serializes scalar variables used in field arguments", () => {
  const cache = new InMemoryCache({
    scalars: {
      Date: dateScalar,
    },
  });

  const query = gql`
    query Event($date: Date!) {
      event(date: $date) {
        name
      }
    }
  `;

  cache.writeQuery({
    query,
    variables: {
      date: "2026-01-01",
    },
    data: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
    },
  });

  expect(
    cache.readQuery({
      query,
      variables: {
        date: new Date(2026, 0, 1),
      },
    })
  ).toStrictEqualTyped({
    event: {
      __typename: "Event",
      name: "GraphQL Summit",
    },
  });
});

test("serializes scalar variables used in directive arguments", () => {
  const cache = new InMemoryCache({
    scalars: {
      Date: dateScalar,
    },
    typePolicies: {
      Query: {
        fields: {
          event: {
            keyArgs: ["@on", ["date"]],
          },
        },
      },
    },
  });

  const query = gql`
    query Event($date: Date!) {
      event @on(date: $date) {
        name
      }
    }
  `;

  cache.writeQuery({
    query,
    variables: {
      date: "2026-01-01",
    },
    data: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
    },
  });

  expect(
    cache.readQuery({
      query,
      variables: {
        date: new Date(2026, 0, 1),
      },
    })
  ).toStrictEqualTyped({
    event: {
      __typename: "Event",
      name: "GraphQL Summit",
    },
  });
});

test("serializes scalar variables used in field arguments with keyArgs", () => {
  const cache = new InMemoryCache({
    scalars: {
      Date: dateScalar,
    },
    typePolicies: {
      Query: {
        fields: {
          event: {
            keyArgs: ["date"],
          },
        },
      },
    },
  });

  const query = gql`
    query Event($date: Date!) {
      event(date: $date) {
        name
      }
    }
  `;

  cache.writeQuery({
    query,
    variables: {
      date: "2026-01-01",
    },
    data: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
    },
  });

  expect(
    cache.readQuery({
      query,
      variables: {
        date: new Date(2026, 0, 1),
      },
    })
  ).toStrictEqualTyped({
    event: {
      __typename: "Event",
      name: "GraphQL Summit",
    },
  });

  expect(
    cache.readQuery({
      query,
      variables: {
        date: new Date(2026, 1, 2),
      },
    })
  ).toBeNull();
});

test("serializes scalar fields in input object variables", () => {
  const cache = new InMemoryCache({
    scalars: {
      Date: dateScalar,
    },
    inputObjects: {
      EventFilter: {
        fields: {
          date: "Date",
        },
      },
    },
  });

  const query = gql`
    query Event($filter: EventFilter!) {
      event(filter: $filter) {
        name
      }
    }
  `;

  cache.writeQuery({
    query,
    variables: {
      filter: {
        date: "2026-01-01",
      },
    },
    data: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
    },
  });

  expect(
    cache.readQuery({
      query,
      variables: {
        filter: {
          date: new Date(2026, 0, 1),
        },
      },
    })
  ).toStrictEqualTyped({
    event: {
      __typename: "Event",
      name: "GraphQL Summit",
    },
  });
});

test("returns parsed custom scalar fields", () => {
  const cache = new InMemoryCache({
    scalars: {
      Date: dateScalar,
    },
    typePolicies: {
      Event: {
        fields: {
          startDate: {
            scalar: "Date",
          },
        },
      },
    },
  });
  const query = gql`
    query Event {
      event {
        startDate
      }
    }
  `;

  cache.writeQuery({
    query,
    data: {
      event: {
        __typename: "Event",
        startDate: "2026-01-01",
      },
    },
  });

  expect(cache.readQuery({ query })).toStrictEqualTyped({
    event: {
      __typename: "Event",
      startDate: new Date(2026, 0, 1),
    },
  });
});

test("returns null when a field is missing on an object with non-JSON-serializable scalar values", () => {
  const cache = new InMemoryCache({
    scalars: { BigInt: bigIntScalar },
    typePolicies: {
      Product: {
        fields: {
          sku: { scalar: "BigInt" },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query Product {
        product {
          sku
        }
      }
    `,
    data: {
      product: { __typename: "Product", sku: "5" },
    },
  });

  expect(
    cache.readQuery({
      query: gql`
        query Product {
          product {
            sku
            name
          }
        }
      `,
    })
  ).toBeNull();
});
