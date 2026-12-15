import { gql } from "@apollo/client";
import { InMemoryCache, MissingFieldError, Scalar } from "@apollo/client/cache";
import {
  bigIntScalar,
  dateScalar,
  jsonObjectScalar,
} from "@apollo/client/testing/internal";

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
    cache.diff({
      query,
      optimistic: false,
      variables: {
        date: new Date(2026, 0, 1),
      },
    })
  ).toStrictEqualTyped({
    complete: true,
    missing: undefined,
    result: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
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
    cache.diff({
      query,
      optimistic: false,
      variables: {
        date: new Date(2026, 0, 1),
      },
    })
  ).toStrictEqualTyped({
    complete: true,
    missing: undefined,
    result: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
    },
  });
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
    cache.diff({
      query,
      optimistic: false,
      variables: {
        filter: {
          date: new Date(2026, 0, 1),
        },
      },
    })
  ).toStrictEqualTyped({
    complete: true,
    missing: undefined,
    result: {
      event: {
        __typename: "Event",
        name: "GraphQL Summit",
      },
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

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: true,
    missing: undefined,
    result: {
      event: {
        __typename: "Event",
        startDate: new Date(2026, 0, 1),
      },
    },
  });
});

test("serializes non-JSON-serializable scalar values in missing field errors", () => {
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

  const query = gql`
    query Product {
      product {
        sku
        name
      }
    }
  `;

  const message = `Can't find field 'name' on object ${JSON.stringify(
    { __typename: "Product", sku: "5" },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { product: { name: message } },
      query,
      {}
    ),
    result: {
      product: { __typename: "Product", sku: 5n },
    },
  });
});

test("serializes non-JSON-serializable scalar list values in missing field errors", () => {
  const cache = new InMemoryCache({
    scalars: { BigInt: bigIntScalar },
    typePolicies: {
      Bundle: {
        fields: {
          productIds: { scalar: "[BigInt]" },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query Bundle {
        bundle {
          productIds
        }
      }
    `,
    data: {
      bundle: { __typename: "Bundle", productIds: ["5", "6"] },
    },
  });

  const query = gql`
    query Bundle {
      bundle {
        productIds
        name
      }
    }
  `;

  const message = `Can't find field 'name' on object ${JSON.stringify(
    { __typename: "Bundle", productIds: ["5", "6"] },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { bundle: { name: message } },
      query,
      {}
    ),
    result: {
      bundle: { __typename: "Bundle", productIds: [5n, 6n] },
    },
  });
});

test("serializes non-JSON-serializable scalar values in nested objects in missing field errors", () => {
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
      query Order {
        order {
          product {
            sku
          }
        }
      }
    `,
    data: {
      order: {
        __typename: "Order",
        product: { __typename: "Product", sku: "5" },
      },
    },
  });

  const query = gql`
    query Order {
      order {
        product {
          sku
        }
        quantity
      }
    }
  `;

  const message = `Can't find field 'quantity' on object ${JSON.stringify(
    {
      __typename: "Order",
      product: { __typename: "Product", sku: "5" },
    },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { order: { quantity: message } },
      query,
      {}
    ),
    result: {
      order: {
        __typename: "Order",
        product: { __typename: "Product", sku: 5n },
      },
    },
  });
});

test("serializes object scalar values in missing field errors", () => {
  const cache = new InMemoryCache({
    scalars: { JSONObject: jsonObjectScalar },
    typePolicies: {
      Product: {
        fields: {
          metadata: { scalar: "JSONObject" },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query Product {
        product {
          metadata
        }
      }
    `,
    data: {
      product: {
        __typename: "Product",
        metadata: { color: "red", size: "large" },
      },
    },
  });

  const query = gql`
    query Product {
      product {
        metadata
        name
      }
    }
  `;

  const message = `Can't find field 'name' on object ${JSON.stringify(
    {
      __typename: "Product",
      metadata: { color: "red", size: "large" },
    },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { product: { name: message } },
      query,
      {}
    ),
    result: {
      product: {
        __typename: "Product",
        metadata: new Map([
          ["color", "red"],
          ["size", "large"],
        ]),
      },
    },
  });
});

test("serializes scalar values with the scalar's serialize function in missing field errors", () => {
  const cache = new InMemoryCache({
    scalars: { Date: dateScalar },
    typePolicies: {
      Event: {
        fields: {
          startDate: { scalar: "Date" },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query Event {
        event {
          startDate
        }
      }
    `,
    data: {
      event: { __typename: "Event", startDate: "2026-01-01" },
    },
  });

  const query = gql`
    query Event {
      event {
        startDate
        name
      }
    }
  `;

  const message = `Can't find field 'name' on object ${JSON.stringify(
    { __typename: "Event", startDate: "2026-01-01" },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { event: { name: message } },
      query,
      {}
    ),
    result: {
      event: { __typename: "Event", startDate: new Date(2026, 0, 1) },
    },
  });
});

test("serializes scalar values for the first missing field when the error is created and for remaining fields when the missing tree is read", () => {
  const serialize = jest.fn((value: Date) => dateScalar.serialize(value));
  const cache = new InMemoryCache({
    scalars: {
      Date: new Scalar<string, Date>({
        serialize,
        parse: (value) => dateScalar.parse(value),
        is: (value) => dateScalar.is(value),
      }),
    },
    typePolicies: {
      Event: {
        fields: {
          startDate: { scalar: "Date" },
        },
      },
    },
  });

  cache.writeQuery({
    query: gql`
      query Event {
        event {
          startDate
        }
      }
    `,
    data: {
      event: { __typename: "Event", startDate: "2026-01-01" },
    },
  });

  const query = gql`
    query Event {
      event {
        startDate
        name
        location
      }
    }
  `;

  const diff = cache.diff({ query, optimistic: false });

  expect(diff.complete).toBe(false);
  expect(serialize).not.toHaveBeenCalled();

  const object = JSON.stringify(
    { __typename: "Event", startDate: "2026-01-01" },
    null,
    2
  );
  const nameMessage = `Can't find field 'name' on object ${object}`;
  const locationMessage = `Can't find field 'location' on object ${object}`;

  const error = diff.missing!;

  expect(error).toBeInstanceOf(MissingFieldError);
  expect(serialize).toHaveBeenCalledTimes(1);

  expect(error.message).toBe(nameMessage);
  expect(serialize).toHaveBeenCalledTimes(1);

  expect(error.missing).toStrictEqualTyped({
    event: { name: nameMessage, location: locationMessage },
  });
  expect(serialize).toHaveBeenCalledTimes(2);

  // The missing tree is cached after the first read
  expect(error.missing).toStrictEqualTyped({
    event: { name: nameMessage, location: locationMessage },
  });
  expect(serialize).toHaveBeenCalledTimes(2);
});

test("reuses missing field messages across diffs until the data changes", () => {
  const serialize = jest.fn((value: Date) => dateScalar.serialize(value));
  const cache = new InMemoryCache({
    scalars: {
      Date: new Scalar<string, Date>({
        serialize,
        parse: (value) => dateScalar.parse(value),
        is: (value) => dateScalar.is(value),
      }),
    },
    typePolicies: {
      Event: {
        fields: {
          startDate: { scalar: "Date" },
        },
      },
    },
  });

  const writeQuery = gql`
    query Event {
      event {
        startDate
      }
    }
  `;

  cache.writeQuery({
    query: writeQuery,
    data: {
      event: { __typename: "Event", startDate: "2026-01-01" },
    },
  });

  const query = gql`
    query Event {
      event {
        startDate
        name
        location
      }
    }
  `;

  function getMessages(startDate: string) {
    const object = JSON.stringify({ __typename: "Event", startDate }, null, 2);

    return {
      name: `Can't find field 'name' on object ${object}`,
      location: `Can't find field 'location' on object ${object}`,
    };
  }

  {
    const error = cache.diff({ query, optimistic: false }).missing!;
    const messages = getMessages("2026-01-01");

    expect(error.message).toBe(messages.name);
    expect(error.missing).toStrictEqualTyped({ event: messages });
    expect(serialize).toHaveBeenCalledTimes(2);
  }

  {
    const error = cache.diff({ query, optimistic: false }).missing!;
    const messages = getMessages("2026-01-01");

    expect(error.message).toBe(messages.name);
    expect(error.missing).toStrictEqualTyped({ event: messages });
    expect(serialize).toHaveBeenCalledTimes(2);
  }

  cache.writeQuery({
    query: writeQuery,
    data: {
      event: { __typename: "Event", startDate: "2026-02-01" },
    },
  });

  {
    const error = cache.diff({ query, optimistic: false }).missing!;
    const messages = getMessages("2026-02-01");

    expect(error.message).toBe(messages.name);
    expect(error.missing).toStrictEqualTyped({ event: messages });
    expect(serialize).toHaveBeenCalledTimes(4);
  }
});

test("does not throw when a non-JSON-serializable value without scalar config is in a missing field error", () => {
  const cache = new InMemoryCache();

  cache.writeQuery({
    query: gql`
      query Product {
        product {
          sku
        }
      }
    `,
    data: {
      product: { __typename: "Product", sku: 5n },
    },
  });

  const query = gql`
    query Product {
      product {
        sku
        name
      }
    }
  `;

  const message = `Can't find field 'name' on object ${JSON.stringify(
    { __typename: "Product", sku: "5" },
    null,
    2
  )}`;

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { product: { name: message } },
      query,
      {}
    ),
    result: {
      product: { __typename: "Product", sku: 5n },
    },
  });
});

test("falls back to the typename when the object in a missing field error cannot be serialized", () => {
  const cache = new InMemoryCache({
    scalars: {
      BigInt: new Scalar<string, bigint>({
        serialize: () => {
          throw new Error("Cannot serialize");
        },
        parse: (value) => BigInt(value),
        is: (value) => typeof value === "bigint",
      }),
    },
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

  const query = gql`
    query Product {
      product {
        sku
        name
      }
    }
  `;

  const message = "Can't find field 'name' on object of type Product";

  expect(cache.diff({ query, optimistic: false })).toStrictEqualTyped({
    complete: false,
    missing: new MissingFieldError(
      message,
      { product: { name: message } },
      query,
      {}
    ),
    result: {
      product: { __typename: "Product", sku: 5n },
    },
  });
});
