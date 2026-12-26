import { extname } from "node:path";

import type {
  PluginFunction,
  PluginValidateFn,
  Types,
} from "@graphql-codegen/plugin-helpers";
import type { GraphQLSchema } from "graphql";
import {
  getNamedType,
  isAbstractType,
  isIntrospectionType,
  isObjectType,
  Kind,
  TypeInfo,
  visit,
  visitWithTypeInfo,
} from "graphql";

import type { FieldTypesPluginConfig } from "./config.js";

// Use a shim to avoid the need to add `@apollo/client` as a peer dependency
type FieldTypesMap = {
  [__typename: string]: {
    [fieldName: string]: string;
  };
};

const SUPPORTED_EXTENSIONS = {
  ts: [".ts", ".tsx"],
  js: [".js", ".jsx"],
};

export const plugin: PluginFunction<FieldTypesPluginConfig, string> = async (
  schema,
  documents,
  config,
  info
) => {
  const { filterByDocuments = true } = config;
  const ext = extname(info?.outputFile ?? "").toLowerCase();
  const fieldTypes: FieldTypesMap = {};

  let usedFields: Map<string, Set<string>> | undefined;
  let fragmentTypes: Set<string> | undefined;

  if (filterByDocuments) {
    usedFields = getUsedFields(schema, documents);
    fragmentTypes = getFragmentTypes(documents);
  }

  const objectTypes = Object.values(schema.getTypeMap())
    .filter(isObjectType)
    .filter((type) => !isIntrospectionType(type));

  for (const type of objectTypes) {
    const fields: Record<string, string> = {};

    for (const [fieldName, field] of Object.entries(type.getFields())) {
      const fieldType = getNamedType(field.type);

      // Fields that return an interface or union are omitted because the schema
      // can't determine which object type is returned.
      if (!isObjectType(fieldType)) {
        continue;
      }

      if (!usedFields || usedFields.get(type.name)?.has(fieldName)) {
        fields[fieldName] = fieldType.name;
      }
    }

    if (Object.keys(fields).length > 0) {
      fieldTypes[type.name] = fields;
    }
  }

  // `InMemoryCache` treats every type in the output as an object type, which
  // allows it to infer the type of data written with a fragment. Add the types
  // that aren't part of the output yet.
  const outputTypes = new Set(
    Object.entries(fieldTypes).flatMap(([typename, fields]) => [
      typename,
      ...Object.values(fields),
    ])
  );

  for (const { name } of objectTypes) {
    if (!outputTypes.has(name) && (!fragmentTypes || fragmentTypes.has(name))) {
      fieldTypes[name] = {};
    }
  }

  return buildOutput(fieldTypes, ext);
};

export const validate: PluginValidateFn<FieldTypesPluginConfig> = (
  _schema,
  _documents,
  _config,
  outputFile
) => {
  const ext = extname(outputFile).toLowerCase();
  const all = Object.values(SUPPORTED_EXTENSIONS).flat();

  if (!all.includes(ext)) {
    throw new Error(
      `Plugin "@apollo/client-graphql-codegen/field-types" requires extension to be one of ${all.join(
        ", "
      )}.`
    );
  }
};

function buildOutput(fieldTypes: FieldTypesMap, ext: string) {
  const value = JSON.stringify(fieldTypes, null, 2);

  if (SUPPORTED_EXTENSIONS.ts.includes(ext)) {
    return `
import type { FieldTypesMap } from "@apollo/client/cache";

export const fieldTypes: FieldTypesMap = ${value};
`.trim();
  }

  if (SUPPORTED_EXTENSIONS.js.includes(ext)) {
    return `
/** @type {import("@apollo/client/cache").FieldTypesMap} */
export const fieldTypes = ${value};
`.trim();
  }

  throw new Error(`Cannot build output for unknown extension '${ext}'.`);
}

function getFragmentTypes(documents: Types.DocumentFile[]) {
  const fragmentTypes = new Set<string>();

  for (const { document } of documents) {
    for (const definition of document?.definitions ?? []) {
      if (definition.kind === Kind.FRAGMENT_DEFINITION) {
        fragmentTypes.add(definition.typeCondition.name.value);
      }
    }
  }

  return fragmentTypes;
}

function getUsedFields(schema: GraphQLSchema, documents: Types.DocumentFile[]) {
  const usedFields = new Map<string, Set<string>>();
  const typeInfo = new TypeInfo(schema);

  const visitor = visitWithTypeInfo(typeInfo, {
    Field(node) {
      const parentType = typeInfo.getParentType();

      if (!parentType || !node.selectionSet) {
        return;
      }

      // The type returned by the field isn't checked here because an object type
      // can narrow a field that returns an abstract type on its interface.
      let types = [parentType.name];

      if (isAbstractType(parentType)) {
        types = schema.getPossibleTypes(parentType).map((type) => type.name);
      }

      for (const typename of types) {
        let fields = usedFields.get(typename);
        if (!fields) {
          usedFields.set(typename, (fields = new Set()));
        }
        fields.add(node.name.value);
      }
    },
  });

  for (const { document } of documents) {
    if (document) {
      visit(document, visitor);
    }
  }

  return usedFields;
}
