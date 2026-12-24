#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/956fb832bd9088a430d3460fa313791113dfa459ed228e0152e745e9aa9deff1/contract';
import startContract from '../../snapshots/956fb832bd9088a430d3460fa313791113dfa459ed228e0152e745e9aa9deff1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d691f14d95022a43e290133d9cf6377b442cce1622f444b12c9b380fde3f7e49/contract';
import endContract from '../../snapshots/d691f14d95022a43e290133d9cf6377b442cce1622f444b12c9b380fde3f7e49/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'pharmacies',
        constraint: 'pharmacies_license_number_key',
      }),
      this.dropColumn({
        schema: 'public',
        table: 'pharmacies',
        column: 'license_number',
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'pharmacy_members',
        column: 'onpb_registration_number',
        type: 'text',
        temporaryDefault: sql`''`,
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'pharmacy_members',
        column: 'onpb_registration_year',
        type: 'int4',
        temporaryDefault: sql`0`,
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'pharmacy_members',
        column: 'onpb_section',
        type: 'text',
        temporaryDefault: sql`'A'`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'pharmacy_members',
        constraint: 'pharmacy_members_onpb_section_check_2141b8fd',
        expression: sql`"onpb_section" IN ('A', 'B', 'C')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
