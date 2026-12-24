import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import contractJson from '../src/prisma/contract.json' with { type: 'json' };

type FieldDef = { nullable: boolean };

const contract = contractJson as unknown as {
  domain: {
    namespaces: Record<
      string,
      {
        models?: Record<string, { fields?: Record<string, FieldDef> }>;
      }
    >;
  };
};

const here = dirname(fileURLToPath(import.meta.url));
const schemaDir = resolve(here, '../src/prisma/schema');
const outputFile = resolve(here, '../src/models.ts');

const DEFAULT_MARKERS = /@default\(|@onCreate\(|@updatedAt|temporal\.UpdatedAt/;

function autoDefaultedFields(): Map<string, Set<string>> {
  const perModel = new Map<string, Set<string>>();
  for (const file of readdirSync(schemaDir)) {
    if (!file.endsWith('.prisma')) continue;
    let model: string | null = null;
    for (const line of readFileSync(resolve(schemaDir, file), 'utf8').split(
      '\n',
    )) {
      const blockMatch = /^\s*model\s+(\w+)\s*\{/.exec(line);
      if (blockMatch) {
        model = blockMatch[1];
        perModel.set(model, new Set());
        continue;
      }
      if (/^\s*\}/.test(line)) {
        model = null;
        continue;
      }
      if (!model || !line.trim() || line.trim().startsWith('//')) continue;
      const fieldMatch = /^\s{2}(\w+)\s+\S/.exec(line);
      if (fieldMatch && DEFAULT_MARKERS.test(line)) {
        perModel.get(model)!.add(fieldMatch[1]);
      }
    }
  }
  return perModel;
}

// Les types XxxCreate sont en pause : ils seront redéclarés en schémas TypeBox
// côté api (validation serveur). Remettre à true pour les régénérer.
const GENERATE_CREATE = false;

const defaults = GENERATE_CREATE ? autoDefaultedFields() : new Map();
const models = contract.domain.namespaces.public?.models ?? {};
const sortedNames = Object.keys(models).toSorted();
if (sortedNames.length === 0) {
  throw new Error('[generate-models] aucun modèle trouvé dans contract.json');
}

const segments = sortedNames.map((name) => {
  const rowType = `export type ${name}Row = Models.public_${name};`;
  if (!GENERATE_CREATE) return rowType;

  const fields = models[name].fields ?? {};
  const defaulted = defaults.get(name);
  if (!defaulted) {
    console.warn(
      `[generate-models] ${name} : modèle absent des .prisma analysés, aucun default détecté`,
    );
  }
  const lines = Object.keys(fields)
    .toSorted()
    .map((field) => {
      const def = fields[field];
      const optional = def.nullable || (defaulted?.has(field) ?? false);
      const nullPart = def.nullable ? ' | null' : '';
      const mark = optional ? '?' : '';
      return `  ${field}${mark}: FieldInputTypes['public']['${name}']['${field}']${nullPart};`;
    });
  return [rowType, '', `export type ${name}Create = {`, ...lines, '};'].join(
    '\n',
  );
});

const imports = GENERATE_CREATE
  ? "import type { FieldInputTypes, Models } from './prisma/contract.d';"
  : "import type { Models } from './prisma/contract.d';";

const output = [
  '// ⚠️ FICHIER GÉNÉRÉ — NE PAS ÉDITER À LA MAIN',
  '// Régénérer avec : pnpm --filter @nutrilink/database generate:models',
  "// Source : src/prisma/contract.json ('domain.namespaces.public.models') + src/prisma/schema/*.prisma (@default/@onUpdate pour l'optionalité en create).",
  '',
  imports,
  '',
  segments.join('\n\n'),
  '',
].join('\n');

mkdirSync(dirname(outputFile), { recursive: true });
writeFileSync(outputFile, output);

console.log(
  `[generate-models] ${sortedNames.length} modèles écrits dans ${outputFile}`,
);
