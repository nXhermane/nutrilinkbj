import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

import type { Contract } from './contract.d';
import contractJson from './contract.json' with { type: 'json' };

const contract = contractFromJson<Contract>(contractJson);

/**
 * Crée un client Prisma pour l'URL fournie.
 * La fabrique ne lit jamais l'environnement : l'appelant est responsable de la
 * configuration et de l'unicité de l'instance.
 */
export function createDb({ url }: { url: string }) {
  return postgres({ contract, url });
}
