import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const MODULES_DIR = import.meta.dir;

/**
 * Propriétaire exclusif de chaque table Prisma exposée via `.orm.public.<Table>`.
 * Toute table accédée hors de son module propriétaire doit passer par
 * les fonctions publiques / `*.internal.ts` du module concerné.
 */
const TABLE_OWNERS: Record<string, string> = {
  // access
  Account: 'access',
  Invitation: 'access',
  Session: 'access',
  TwoFactor: 'access',
  User: 'access',
  Verification: 'access',

  // audit
  AuditLog: 'audit',

  // billing
  Dispute: 'billing',
  Payment: 'billing',
  RevenueSplit: 'billing',

  // jobs
  JobRun: 'jobs',

  // meal-plans
  MealPlan: 'meal-plans',
  MealPlanVersion: 'meal-plans',

  // missions
  Application: 'missions',
  Mission: 'missions',
  MissionMessage: 'missions',
  Review: 'missions',

  // notifications
  Notification: 'notifications',
  PushToken: 'notifications',

  // patients
  Patient: 'patients',
  PatientTransfer: 'patients',

  // pharmacies
  PrintLog: 'pharmacies',

  // profiles
  NutritionistProfile: 'profiles',
  Pharmacy: 'profiles',
  PharmacyMember: 'profiles',

  // reports
  ConsultationReport: 'reports',
  ReportAttachment: 'reports',
};

/**
 * Dettes connues héritées du MVP (à résorber progressivement jusqu'à vider cette liste).
 * Clé : `<module-appelant>:<Table>`
 */
const KNOWN_FOREIGN_TABLE_ACCESSES = new Set<string>([
  'meal-plans:Mission',
  'pharmacies:MealPlan',
  'pharmacies:MealPlanVersion',
  'pharmacies:Patient',
  'pharmacies:Payment',
  'profiles:User',
  'reports:Mission',
]);

/**
 * Fichiers autorisés lorsqu'un module en importe un autre.
 * Tout autre suffixe (*.policies.ts, *.mappers.ts, *.routes.ts, *.audit.ts...)
 * reste strictement privé au module.
 */
const ALLOWED_CROSS_MODULE_FILE_SUFFIXES = [
  '.service',
  '.internal',
  '.guards',
  '.types',
] as const;

/**
 * Dettes connues d'imports de fichiers internes entre modules.
 * Clé : `<module-appelant>-><module-cible>/<fichier-sans-ext>`
 */
const KNOWN_PRIVATE_CROSS_MODULE_IMPORTS = new Set<string>([
  'pharmacies->billing/billing.mappers',
  'pharmacies->billing/billing.pricing',
]);

/**
 * Cycles connus entre sous-dossiers d'un même module.
 */
const KNOWN_SUBMODULE_CYCLES = new Set<string>([
  'missions <-> missions/application',
  'missions <-> missions/collaboration',
]);

function collectModuleSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectModuleSourceFiles(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.test.ts')
    ) {
      files.push(fullPath);
    }
  }

  return files.toSorted();
}

function getTopModule(filePath: string): string {
  const rel = relative(MODULES_DIR, filePath);
  return rel.split('/')[0] ?? '';
}

function getModuleUnit(filePath: string): string {
  const rel = relative(MODULES_DIR, filePath);
  const parts = rel.split('/');
  if (parts.length >= 3) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0] ?? '';
}

function extractRelativeImports(content: string): string[] {
  const specifiers: string[] = [];
  const importRegex =
    /(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;

  for (const match of content.matchAll(importRegex)) {
    const spec = match[1];
    if (spec) {
      specifiers.push(spec);
    }
  }

  return specifiers;
}

function stripTsExtension(fileName: string): string {
  return fileName.replace(/\.ts$/, '');
}

function resolveImportTargetInModules(
  sourceFile: string,
  specifier: string,
): { targetModule: string; targetUnit: string; targetBase: string } | null {
  const resolved = resolve(dirname(sourceFile), specifier);
  const rel = relative(MODULES_DIR, resolved);
  if (rel.startsWith('..')) {
    return null;
  }

  const normalized = stripTsExtension(rel.replace(/\/index$/, ''));
  const parts = normalized.split('/');
  const targetModule = parts[0];
  if (!targetModule) {
    return null;
  }

  const targetUnit =
    parts.length >= 3 ? `${parts[0]}/${parts[1]}` : targetModule;
  const targetBase = parts[parts.length - 1] ?? '';

  return { targetModule, targetUnit, targetBase };
}

function findDirectedCycles(
  graph: Map<string, Set<string>>,
): [string, string][] {
  const cycles: [string, string][] = [];
  const state = new Map<string, 'visiting' | 'visited'>();
  const stack: string[] = [];

  function dfs(node: string) {
    state.set(node, 'visiting');
    stack.push(node);

    const neighbors = [...(graph.get(node) ?? [])].toSorted();
    for (const next of neighbors) {
      const nextState = state.get(next);
      if (nextState === 'visiting') {
        const cycleStart = stack.indexOf(next);
        const cycleNodes = [...stack.slice(cycleStart), next];
        cycles.push([
          cycleNodes.slice(0, -1).toSorted().join(' <-> '),
          cycleNodes.join(' -> '),
        ]);
      } else if (!nextState) {
        dfs(next);
      }
    }

    stack.pop();
    state.set(node, 'visited');
  }

  for (const node of [...graph.keys()].toSorted()) {
    if (!state.has(node)) {
      dfs(node);
    }
  }

  return cycles;
}

describe('architecture — frontières entre modules (apps/api/src/modules)', () => {
  const files = collectModuleSourceFiles(MODULES_DIR);

  it('interdit tout nouvel accès direct .orm.public.<Table> hors du module propriétaire', () => {
    const unexpected: string[] = [];
    const ormAccessRegex = /\.orm\.public\.(\w+)/g;

    for (const file of files) {
      const mod = getTopModule(file);
      const rel = relative(MODULES_DIR, file);
      const content = readFileSync(file, 'utf8');

      for (const match of content.matchAll(ormAccessRegex)) {
        const table = match[1];
        if (!table) continue;

        const owner = TABLE_OWNERS[table];
        if (!owner) {
          unexpected.push(
            `${rel}: table "${table}" non référencée dans TABLE_OWNERS`,
          );
          continue;
        }

        if (owner !== mod) {
          const key = `${mod}:${table}`;
          if (!KNOWN_FOREIGN_TABLE_ACCESSES.has(key)) {
            unexpected.push(
              `${rel}: accès direct à "${table}" (propriété de "${owner}") — passer par ${owner}.service / ${owner}.internal`,
            );
          }
        }
      }
    }

    expect(unexpected).toEqual([]);
  });

  it("interdit tout cycle d'imports entre modules métier", () => {
    const moduleGraph = new Map<string, Set<string>>();
    const unitGraph = new Map<string, Set<string>>();

    for (const file of files) {
      const sourceMod = getTopModule(file);
      const sourceUnit = getModuleUnit(file);
      const content = readFileSync(file, 'utf8');

      if (!moduleGraph.has(sourceMod)) moduleGraph.set(sourceMod, new Set());
      if (!unitGraph.has(sourceUnit)) unitGraph.set(sourceUnit, new Set());

      for (const specifier of extractRelativeImports(content)) {
        const target = resolveImportTargetInModules(file, specifier);
        if (!target) continue;

        if (target.targetModule !== sourceMod) {
          moduleGraph.get(sourceMod)?.add(target.targetModule);
        }
        if (target.targetUnit !== sourceUnit) {
          unitGraph.get(sourceUnit)?.add(target.targetUnit);
        }
      }
    }

    const topLevelCycles = findDirectedCycles(moduleGraph).map(
      ([, path]) => path,
    );
    expect(topLevelCycles).toEqual([]);

    const unexpectedSubmoduleCycles = findDirectedCycles(unitGraph)
      .filter(([signature]) => !KNOWN_SUBMODULE_CYCLES.has(signature))
      .map(([, path]) => path);
    expect(unexpectedSubmoduleCycles).toEqual([]);
  });

  it('interdit les imports inter-modules vers des fichiers privés (*.policies, *.mappers, *.routes, *.audit...)', () => {
    const unexpected: string[] = [];

    for (const file of files) {
      const sourceMod = getTopModule(file);
      const rel = relative(MODULES_DIR, file);
      const content = readFileSync(file, 'utf8');

      for (const specifier of extractRelativeImports(content)) {
        const target = resolveImportTargetInModules(file, specifier);
        if (!target || target.targetModule === sourceMod) {
          continue;
        }

        const isAllowed = ALLOWED_CROSS_MODULE_FILE_SUFFIXES.some((suffix) =>
          target.targetBase.endsWith(suffix),
        );
        if (isAllowed) {
          continue;
        }

        const key = `${sourceMod}->${target.targetModule}/${target.targetBase}`;
        if (!KNOWN_PRIVATE_CROSS_MODULE_IMPORTS.has(key)) {
          unexpected.push(
            `${rel}: import privé interdit vers "${specifier}" (autorisés : ${ALLOWED_CROSS_MODULE_FILE_SUFFIXES.join(', ')})`,
          );
        }
      }
    }

    expect(unexpected).toEqual([]);
  });
});
