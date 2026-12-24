import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import contractJson from '../src/prisma/contract.json' with { type: 'json' };

type EnumMember = { name: string; value: string };
type EnumDef = { members: EnumMember[] };

const contract = contractJson as unknown as {
  domain: {
    namespaces: Record<
      string,
      {
        enum?: Record<string, EnumDef>;
      }
    >;
  };
};

const here = dirname(fileURLToPath(import.meta.url));
const outputFile = resolve(here, '../src/enums.ts');

const enums: Record<string, EnumDef> = {};
for (const namespace of Object.values(contract.domain.namespaces)) {
  for (const [name, def] of Object.entries(namespace.enum ?? {})) {
    enums[name] = def;
  }
}

const sortedNames = Object.keys(enums).toSorted();
if (sortedNames.length === 0) {
  throw new Error('[generate-enums] aucun enum trouvé dans contract.json');
}

const segments = sortedNames.map((name) => {
  const members = enums[name].members.toSorted((a, b) =>
    a.name.localeCompare(b.name),
  );
  const entries = members
    .map((m) => `  ${JSON.stringify(m.name)}: ${JSON.stringify(m.value)},`)
    .join('\n');
  return [
    `export const ${name} = {`,
    entries,
    '} as const;',
    `export type ${name} = (typeof ${name})[keyof typeof ${name}];`,
  ].join('\n');
});

const output = [
  '// ⚠️ FICHIER GÉNÉRÉ — NE PAS ÉDITER À LA MAIN',
  '// Régénérer avec : pnpm --filter @nutrilink/database generate:enums',
  "// Source : src/prisma/contract.json ('domain.namespaces.*.enum'), produit par `prisma contract emit`.",
  '',
  segments.join('\n\n'),
  '',
].join('\n');

mkdirSync(dirname(outputFile), { recursive: true });
writeFileSync(outputFile, output);

console.log(
  `[generate-enums] ${sortedNames.length} enums écrits dans ${outputFile}`,
);
