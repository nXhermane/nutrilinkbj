/**
 * Configuration paramétrable pour le calcul des frais et la répartition financière.
 */

export interface PricingConfig {
  /** Frais fixes d'impression par exemplaire */
  printingFeeFCFA: number;
  /** Part reversée à l'officine pour le service de délivrance */
  pharmacyServiceFeeFCFA: number;
  /** Pourcentage de commission de la plateforme NutriLink (ex: 0.10 pour 10%) */
  platformCommissionRate: number;
}

/**
 * Configuration par défaut du système.
 */
export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  printingFeeFCFA: 500, // 500 FCFA pour l'impression papier
  pharmacyServiceFeeFCFA: 500, // 500 FCFA pour la pharmacie
  platformCommissionRate: 0.1, // 10% de commission plateforme sur les honoraires
};

export interface FeeCalculationParams {
  missionFee: number;
  isReprint: boolean;
  config?: Partial<PricingConfig>;
}

export interface FixedRulesSnapshot {
  appliedConfig: Record<string, number>;
  isReprint: boolean;
  calculatedAt: string;
  version: string;
  [key: string]: unknown;
}

export interface FeeBreakdown {
  missionFee: number;
  printingFee: number;
  platformFee: number;
  pharmacyFee: number;
  totalAmount: number;
  fixedRules: FixedRulesSnapshot;
}

/**
 * Calcule la décomposition financière d'un encaissement.
 *
 * Selon les règles métier :
 * - Lors du reprint, le patient paie le même montant et le même recalcul de prix est appliqué.
 * - Le snapshot `fixedRules` est persisté de manière immuable dans le `Payment`.
 */
export function calculateFees(params: FeeCalculationParams): FeeBreakdown {
  const cfg: PricingConfig = {
    ...DEFAULT_PRICING_CONFIG,
    ...params.config,
  };

  const missionFee = params.missionFee;
  const printingFee = cfg.printingFeeFCFA;
  const pharmacyFee = cfg.pharmacyServiceFeeFCFA;
  const platformFee = Math.round(missionFee * cfg.platformCommissionRate);
  const totalAmount = missionFee + printingFee + platformFee + pharmacyFee;

  return {
    missionFee,
    printingFee,
    platformFee,
    pharmacyFee,
    totalAmount,
    fixedRules: {
      appliedConfig: { ...cfg },
      isReprint: params.isReprint,
      calculatedAt: new Date().toISOString(),
      version: '1.0.0',
    },
  };
}
