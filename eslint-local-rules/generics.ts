import { ESLintUtils } from "@typescript-eslint/utils";

export const TVariablesShouldExtendOperationVariables =
  ESLintUtils.RuleCreator.withoutDocs({
    create(context) {
      return {
        TSTypeParameter(node) {
          if (node.parent.type !== "TSTypeParameterDeclaration") {
            return;
          }
          if (
            node.name.name === "TVariables" &&
            !(
              node.constraint &&
              node.constraint.type === "TSTypeReference" &&
              node.constraint.typeName.type === "Identifier" &&
              node.constraint.typeName.name === "OperationVariables"
            )
          ) {
            context.report({
              messageId: "TVariablesShouldExtendOperationVariables",
              node: node,
              fix:
                node.constraint ? undefined : (
                  (fixer) => {
                    return fixer.insertTextAfter(
                      node.name,
                      " extends OperationVariables"
                    );
                  }
                ),
            });
          }
        },
      };
    },
    meta: {
      messages: {
        TVariablesShouldExtendOperationVariables:
          "`TVariables` should extend `OperationVariables`.",
      },
      type: "problem",
      fixable: "code",
      schema: [],
    },
    defaultOptions: [],
  });

export const TDataTVariablesOrder = ESLintUtils.RuleCreator.withoutDocs({
  create(context) {
    return {
      TSTypeParameter(node) {
        if (node.parent.type !== "TSTypeParameterDeclaration") {
          return;
        }
        if (node.name.name === "TData") {
          const { params } = node.parent;
          const tVariables = params.find(
            (param) => param.name.name === "TVariables"
          );
          if (!tVariables) {
            return;
          }
          const tFragmentVariables = params.find(
            (param) => param.name.name === "TFragmentVariables"
          );
          const tDataIndex = params.indexOf(node);

          if (tFragmentVariables) {
            if (
              params.indexOf(tFragmentVariables) - tDataIndex !== 1 ||
              params.indexOf(tVariables) - tDataIndex !== 2
            ) {
              context.report({
                messageId: "TDataTFragmentVariablesTVariablesOrder",
                node: node,
              });
            }
          } else if (params.indexOf(tVariables) - tDataIndex !== 1) {
            context.report({
              messageId: "TDataTVariablesOrder",
              node: node,
            });
          }
        }
      },
    };
  },
  meta: {
    messages: {
      TDataTVariablesOrder:
        "`TVariables` should follow directly after `TData`.",
      TDataTFragmentVariablesTVariablesOrder:
        "`TFragmentVariables` should follow directly after `TData`, and `TVariables` should follow directly after `TFragmentVariables`.",
    },
    type: "problem",
    schema: [],
  },
  defaultOptions: [],
});
