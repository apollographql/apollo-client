import { TDataTVariablesOrder } from "./generics.ts";
import { ruleTester } from "./testSetup.ts";

ruleTester.run("tdata-tvariables-order", TDataTVariablesOrder, {
  valid: [
    `type Foo<TData, TVariables> = {};`,
    `type Foo<TData> = {};`,
    `type Foo<TVariables> = {};`,
    `type Foo<TData, TVariables, TOther> = {};`,
    `type Foo<TData, TFragmentVariables, TVariables> = {};`,
    `function foo<TData, TFragmentVariables, TVariables, TOther>() {}`,
  ],
  invalid: [
    {
      code: `type Foo<TVariables, TData> = {};`,
      errors: [{ messageId: "TDataTVariablesOrder" }],
    },
    {
      code: `type Foo<TData, TOther, TVariables> = {};`,
      errors: [{ messageId: "TDataTVariablesOrder" }],
    },
    {
      code: `type Foo<TData, TVariables, TFragmentVariables> = {};`,
      errors: [{ messageId: "TDataTFragmentVariablesTVariablesOrder" }],
    },
    {
      code: `type Foo<TFragmentVariables, TData, TVariables> = {};`,
      errors: [{ messageId: "TDataTFragmentVariablesTVariablesOrder" }],
    },
    {
      code: `type Foo<TData, TFragmentVariables, TOther, TVariables> = {};`,
      errors: [{ messageId: "TDataTFragmentVariablesTVariablesOrder" }],
    },
  ],
});
