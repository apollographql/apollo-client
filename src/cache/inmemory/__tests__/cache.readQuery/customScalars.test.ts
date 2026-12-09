import { gql } from "@apollo/client";
import { InMemoryCache, MissingFieldError } from "@apollo/client/cache";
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

// https://github.com/apollographql/apollo-client/issues/13551
test("does not throw when a field is missing on an embedded object holding a bigint scalar", () => {
  const cache = new InMemoryCache({
    scalars: {
      BigInt: bigIntScalar,
    },
    typePolicies: {
      Details: {
        fields: {
          sid: {
            scalar: "BigInt",
          },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query WriteProduct {
        product {
          id
          details {
            sid
          }
        }
      }
    `,
    data: {
      product: {
        __typename: "Product",
        id: "1",
        details: {
          __typename: "Details",
          sid: 1n,
        },
      },
    },
  });

  const readQuery = gql`
    query ReadProduct {
      product {
        id
        details {
          sid
          extra
        }
      }
    }
  `;

  expect(cache.readQuery({ query: readQuery })).toBeNull();

  const message = `Can't find field 'extra' on object ${JSON.stringify(
    { __typename: "Details", sid: "1" },
    null,
    2
  )}`;

  expect(
    cache.diff({
      query: readQuery,
      returnPartialData: true,
      optimistic: true,
    })
  ).toStrictEqualTyped({
    result: {
      product: {
        __typename: "Product",
        id: "1",
        details: {
          __typename: "Details",
          sid: 1n,
        },
      },
    },
    complete: false,
    missing: new MissingFieldError(
      message,
      {
        product: {
          details: {
            extra: message,
          },
        },
      },
      readQuery,
      {}
    ),
  });
});
