import { createMemo, createSignal } from 'solid-js';
import type { ContactFailureReason, VolumeBand } from '../shared/contact';
import {
  currencyToSymbol,
  detectBrowserLocale,
  detectDisplayCurrency,
  getNumberLocale,
  type DisplayCurrency,
  type Locale,
} from './locale';
import { setCurrencySymbol } from './scrollStore';

export type BreakdownCategoryId = 'carrier' | 'erp' | 'payments' | 'accounting';

export type LeakEventId =
  | 'lk-01'
  | 'lk-02'
  | 'lk-03'
  | 'lk-04'
  | 'lk-05'
  | 'lk-06'
  | 'lk-07'
  | 'lk-08';

export type ValidationErrorKey =
  | 'contactRequired'
  | 'workEmail'
  | 'phone'
  | 'fullName'
  | 'company'
  | 'stack'
  | 'form'
  | 'unexpected'
  | 'network';

export interface Translations {
  readonly meta: {
    readonly title: string;
    readonly description: string;
  };
  readonly nav: {
    readonly leaks: string;
    readonly estimateAndDemo: string;
    readonly liquidSettings: string;
    readonly bookDemo: string;
  };
  readonly hero: {
    readonly title: string;
    readonly subtitle: string;
    readonly cta: string;
  };
  readonly leaks: {
    readonly title: string;
    readonly subtitle: string;
    readonly pillars: readonly [
      { readonly title: string; readonly detail: string },
      { readonly title: string; readonly detail: string },
      { readonly title: string; readonly detail: string },
    ];
    readonly flagged: string;
    readonly feedReasons: Record<LeakEventId, string>;
  };
  readonly demo: {
    readonly title: string;
    readonly perYear: string;
    readonly perMonth: string;
    readonly perOrder: string;
    readonly monthlyOrdersLabel: string;
    readonly monthlyOrdersAria: string;
    readonly avgOrderValueLabel: string;
    readonly avgOrderValueAria: string;
    readonly connectedSystems: (count: number) => string;
    readonly breakdownLabels: Record<BreakdownCategoryId, string>;
    readonly challengeTitle: string;
    readonly challengeBody: string;
    readonly websiteHoneypot: string;
    readonly fullNameLabel: string;
    readonly fullNamePlaceholder: string;
    readonly workEmailLabel: string;
    readonly workEmailPlaceholder: string;
    readonly phoneLabel: string;
    readonly phoneCountryAria: string;
    readonly phoneSearchPlaceholder: string;
    readonly phoneNoResults: string;
    readonly companyLabel: string;
    readonly companyPlaceholder: string;
    readonly monthlyVolumeLabel: string;
    readonly volumeBands: Record<VolumeBand, string>;
    readonly notesLabel: string;
    readonly notesPlaceholder: string;
    readonly submitIdle: string;
    readonly submitBusy: string;
    readonly confirmationEyebrow: (referenceId: string) => string;
    readonly confirmationEmailEyebrow: (referenceId: string) => string;
    readonly confirmationTitle: (phone: string) => string;
    readonly confirmationEmailTitle: (company: string) => string;
    readonly confirmationClockPrefix: string;
    readonly confirmationFollowUpMid: string;
    readonly confirmationPhoneOnlySuffix: (
      connectedStackCount: number,
      estimatedAuditHours: number,
    ) => string;
    readonly confirmationEmailPrefix: string;
    readonly confirmationFollowUpSuffix: (
      connectedStackCount: number,
      estimatedAuditHours: number,
    ) => string;
    readonly submitAnother: string;
  };
  readonly errors: Record<ValidationErrorKey, string> & Record<ContactFailureReason, string>;
  readonly liquidDialog: {
    readonly ariaLabel: string;
    readonly title: string;
    readonly description: string;
    readonly closeAria: string;
    readonly toggleTitle: string;
    readonly toggleDescription: string;
    readonly toggleAria: string;
    readonly controls: {
      readonly refraction: string;
      readonly blur: string;
      readonly opacity: string;
    };
    readonly systemNote: string;
    readonly savedNote: string;
    readonly reset: string;
  };
}

const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    meta: {
      title: 'Essor Systems — Recover Unaccounted Margin Across Your Stack',
      description:
        'Essor Systems connects Stripe, SAP, Chronopost, 3PLs, suppliers, and accounting ledgers to find unaccounted cents and recover lost margin.',
    },
    nav: {
      leaks: 'Where it leaks',
      estimateAndDemo: 'Estimate & demo',
      liquidSettings: 'Liquid UI settings',
      bookDemo: 'Book a demo',
    },
    hero: {
      title: 'Stop losing cents in the operational sauce.',
      subtitle:
        "Pennies slip quietly between your 3PLs, carriers, suppliers, SAP, and accounting ledger. Essor Systems connects your stack, traces every unaccounted coin, and recovers what you're owed.",
      cta: 'Claim your free audit',
    },
    leaks: {
      title: 'Where cents disappear across your stack.',
      subtitle:
        'We cross-check every payout, carrier manifest, 3PL ticket, and ERP invoice down to the cent—and surface discrepancies humans miss.',
      pillars: [
        {
          title: 'Payments & FX',
          detail:
            'Gateway fee splits, partial refunds, and currency rounding across Stripe and Shopify.',
        },
        {
          title: '3PL & carriers',
          detail:
            'Dimensional weight bumps, duplicate pick fees, and missed SLA credits across Chronopost, DHL, FedEx, and ShipBob.',
        },
        {
          title: 'ERP & suppliers',
          detail:
            'Unit-price drift, unapplied volume rebates, and auto-approved invoice lines across SAP, NetSuite, Xero, and QuickBooks.',
        },
      ],
      flagged: 'Flagged',
      feedReasons: {
        'lk-01': 'Dim-weight bracket +0.4kg over actual SKU spec',
        'lk-02': 'Interchange++ rounding variance on EUR→USD payout',
        'lk-03': 'Duplicate kitting fee billed on single-unit bundle',
        'lk-04': 'Uncredited 48h Express SLA guarantee miss',
        'lk-05': 'Supplier volume rebate tier missed on line #14',
        'lk-06': 'Residential surcharge applied to B2B warehouse',
        'lk-07': 'Partial refund retained original gateway fee',
        'lk-08': 'Label voided in WMS, still invoiced by carrier',
      },
    },
    demo: {
      title: "That's how much you're losing.",
      perYear: '/yr',
      perMonth: '/ mo',
      perOrder: 'per order',
      monthlyOrdersLabel: 'Monthly orders / shipments',
      monthlyOrdersAria: 'Monthly orders',
      avgOrderValueLabel: 'Average order value',
      avgOrderValueAria: 'Average order value',
      connectedSystems: (count) => `Connected systems (${count})`,
      breakdownLabels: {
        carrier: '3PL & Carrier Surcharges',
        erp: 'SAP / ERP & Supplier Drift',
        payments: 'Stripe & FX Micro-Splits',
        accounting: 'Unapplied Credits & VAT',
      },
      challengeTitle: 'We call you back in 60 seconds.',
      challengeBody:
        "Put us to the test — drop your number and stack, and we'll call you back within a minute to kick off your free leakage audit.",
      websiteHoneypot: 'Website',
      fullNameLabel: 'Full name *',
      fullNamePlaceholder: 'Camille Laurent',
      workEmailLabel: 'Work email',
      workEmailPlaceholder: 'camille@acme.com',
      phoneLabel: 'Phone number (for the 60s callback)',
      phoneCountryAria: 'Phone country code',
      phoneSearchPlaceholder: 'Search country or +code...',
      phoneNoResults: 'No matching country',
      companyLabel: 'Company *',
      companyPlaceholder: 'Maison Nord Logistics',
      monthlyVolumeLabel: 'Monthly volume',
      volumeBands: {
        '5,000 – 20,000 orders / mo': '5,000 – 20,000 orders / mo',
        '20,000 – 75,000 orders / mo': '20,000 – 75,000 orders / mo',
        '75,000 – 250,000 orders / mo': '75,000 – 250,000 orders / mo',
        '250,000+ orders / mo': '250,000+ orders / mo',
      },
      notesLabel: 'Notes (optional)',
      notesPlaceholder: "e.g., Chronopost & DHL invoices don't match our SAP landed costs...",
      submitIdle: 'Take the 60s challenge',
      submitBusy: 'Starting clock...',
      confirmationEyebrow: (referenceId) => `Challenge accepted · ${referenceId}`,
      confirmationEmailEyebrow: (referenceId) => `Request confirmed · ${referenceId}`,
      confirmationTitle: (phone) => `We're calling ${phone} now.`,
      confirmationEmailTitle: (company) => `Ready to audit ${company}.`,
      confirmationClockPrefix: "Clock's running for ",
      confirmationFollowUpMid: ". We'll also follow up at ",
      confirmationPhoneOnlySuffix: (count, hours) =>
        `. We'll walk you through read-only connectors for your ${count} selected platforms — first leakage report in ${hours}h.`,
      confirmationEmailPrefix: "We'll reach out to ",
      confirmationFollowUpSuffix: (count, hours) =>
        ` with read-only connectors for your ${count} selected platforms — first leakage report in ${hours}h.`,
      submitAnother: 'Submit another request',
    },
    errors: {
      contactRequired: 'Enter at least a phone number or a work email.',
      workEmail: 'Enter a valid work email address.',
      phone: 'Enter a valid phone number for the selected country (or include + country code).',
      fullName: 'Please enter your full name.',
      company: 'Please enter your company name.',
      stack: 'Select at least one system in your stack.',
      form: 'Please fill out all required fields.',
      unexpected: 'Unexpected response from the server. Please try again.',
      network:
        'Network error while sending your request. Please try again or email contact@essorsystems.com.',
      invalid: 'Please verify your details and include at least a phone number or work email.',
      unavailable:
        'The form is temporarily unavailable. Please email us directly at contact@essorsystems.com.',
      delivery:
        'We could not confirm delivery right now. Please try again or email contact@essorsystems.com.',
    },
    liquidDialog: {
      ariaLabel: 'Liquid UI settings',
      title: 'Liquid UI.',
      description: 'Tune the liquid glass on the top bar. Changes apply immediately.',
      closeAria: 'Close',
      toggleTitle: 'Liquid UI',
      toggleDescription:
        'Refractive glass across islands, controls, and dialogs. Turn off for solid surfaces.',
      toggleAria: 'Liquid UI',
      controls: {
        refraction: 'Refraction',
        blur: 'Blur',
        opacity: 'Opacity',
      },
      systemNote: 'Following your device’s transparency preference.',
      savedNote: 'Saved in this browser.',
      reset: 'Reset liquid UI',
    },
  },
  fr: {
    meta: {
      title: 'Essor Systems — Récupérez la marge perdue dans votre stack',
      description:
        'Essor Systems connecte Stripe, SAP, Chronopost, vos 3PL, fournisseurs et votre comptabilité pour retrouver chaque centime égaré et récupérer votre marge.',
    },
    nav: {
      leaks: 'Où ça fuit',
      estimateAndDemo: 'Estimer & démo',
      liquidSettings: 'Paramètres Liquid UI',
      bookDemo: 'Réserver une démo',
    },
    hero: {
      title: 'Ne perdez plus vos centimes dans la sauce opérationnelle.',
      subtitle:
        'Des centimes disparaissent discrètement entre vos 3PL, transporteurs, fournisseurs, SAP et votre comptabilité. Essor Systems connecte votre stack, trace chaque centime manquant et récupère ce qui vous est dû.',
      cta: 'Demander votre audit gratuit',
    },
    leaks: {
      title: 'Où disparaissent vos centimes dans votre stack.',
      subtitle:
        "Nous croisons chaque versement, bordereau transporteur, ticket 3PL et facture ERP au centime près — et révélons les écarts invisibles à l'œil nu.",
      pillars: [
        {
          title: 'Paiements & devises',
          detail:
            'Frais de passerelle éclatés, remboursements partiels et arrondis de change entre Stripe et Shopify.',
        },
        {
          title: '3PL & transporteurs',
          detail:
            'Majorations de poids volumétrique, frais de picking en double et avoirs SLA oubliés chez Chronopost, DHL, FedEx et ShipBob.',
        },
        {
          title: 'ERP & fournisseurs',
          detail:
            'Dérives de prix unitaires, remises sur volume non appliquées et lignes de factures validées automatiquement entre SAP, NetSuite, Xero et QuickBooks.',
        },
      ],
      flagged: 'Signalé',
      feedReasons: {
        'lk-01': 'Tranche de poids volumétrique +0,4 kg au-dessus de la fiche SKU',
        'lk-02': "Écart d'arrondi Interchange++ sur versement EUR→USD",
        'lk-03': 'Frais de kitting facturés en double sur un lot unitaire',
        'lk-04': 'Garantie SLA Express 48 h dépassée sans avoir émis',
        'lk-05': 'Palier de remise volume fournisseur omis sur la ligne n°14',
        'lk-06': 'Supplément livraison résidentielle appliqué à un entrepôt B2B',
        'lk-07': 'Remboursement partiel conservant les frais de transaction initiaux',
        'lk-08': 'Étiquette annulée dans le WMS mais facturée par le transporteur',
      },
    },
    demo: {
      title: 'Voilà combien vous perdez.',
      perYear: '/an',
      perMonth: '/ mois',
      perOrder: 'par commande',
      monthlyOrdersLabel: 'Commandes / expéditions par mois',
      monthlyOrdersAria: 'Commandes par mois',
      avgOrderValueLabel: 'Panier moyen',
      avgOrderValueAria: 'Panier moyen',
      connectedSystems: (count) => `Systèmes connectés (${count})`,
      breakdownLabels: {
        carrier: 'Surcharges 3PL & transporteurs',
        erp: 'Écarts SAP / ERP & fournisseurs',
        payments: 'Micro-écarts Stripe & change',
        accounting: 'Avoirs non appliqués & TVA',
      },
      challengeTitle: 'On vous rappelle en 60 secondes.',
      challengeBody:
        'Mettez-nous au défi — laissez votre numéro et votre stack, et nous vous rappelons dans la minute pour lancer votre audit gratuit.',
      websiteHoneypot: 'Site web',
      fullNameLabel: 'Nom complet *',
      fullNamePlaceholder: 'Camille Laurent',
      workEmailLabel: 'Email professionnel',
      workEmailPlaceholder: 'camille@acme.com',
      phoneLabel: 'Numéro de téléphone (rappel en 60 s)',
      phoneCountryAria: 'Indicatif téléphonique du pays',
      phoneSearchPlaceholder: 'Rechercher un pays ou +indicatif...',
      phoneNoResults: 'Aucun pays trouvé',
      companyLabel: 'Entreprise *',
      companyPlaceholder: 'Maison Nord Logistics',
      monthlyVolumeLabel: 'Volume mensuel',
      volumeBands: {
        '5,000 – 20,000 orders / mo': '5 000 – 20 000 commandes / mois',
        '20,000 – 75,000 orders / mo': '20 000 – 75 000 commandes / mois',
        '75,000 – 250,000 orders / mo': '75 000 – 250 000 commandes / mois',
        '250,000+ orders / mo': '250 000+ commandes / mois',
      },
      notesLabel: 'Notes (facultatif)',
      notesPlaceholder:
        'ex. : Nos factures Chronopost et DHL ne correspondent pas à nos coûts SAP...',
      submitIdle: 'Relever le défi 60 s',
      submitBusy: 'Lancement du chrono...',
      confirmationEyebrow: (referenceId) => `Défi accepté · ${referenceId}`,
      confirmationEmailEyebrow: (referenceId) => `Demande confirmée · ${referenceId}`,
      confirmationTitle: (phone) => `Nous appelons le ${phone} maintenant.`,
      confirmationEmailTitle: (company) => `Prêt à auditer ${company}.`,
      confirmationClockPrefix: 'Le chrono tourne pour ',
      confirmationFollowUpMid: '. Nous vous écrirons aussi à ',
      confirmationPhoneOnlySuffix: (count, hours) =>
        `. Nous vous présenterons nos connecteurs en lecture seule pour vos ${count} plateformes sélectionnées — premier rapport d'écarts sous ${hours} h.`,
      confirmationEmailPrefix: 'Nous vous écrirons à ',
      confirmationFollowUpSuffix: (count, hours) =>
        ` avec des connecteurs en lecture seule pour vos ${count} plateformes sélectionnées — premier rapport d'écarts sous ${hours} h.`,
      submitAnother: 'Envoyer une autre demande',
    },
    errors: {
      contactRequired: 'Saisissez au moins un numéro de téléphone ou un email professionnel.',
      workEmail: 'Saisissez une adresse email professionnelle valide.',
      phone:
        "Saisissez un numéro de téléphone valide pour le pays sélectionné (ou ajoutez l'indicatif +).",
      fullName: 'Veuillez saisir votre nom complet.',
      company: 'Veuillez saisir le nom de votre entreprise.',
      stack: 'Sélectionnez au moins un système dans votre stack.',
      form: 'Veuillez remplir tous les champs obligatoires.',
      unexpected: 'Réponse inattendue du serveur. Veuillez réessayer.',
      network:
        "Erreur réseau lors de l'envoi de votre demande. Réessayez ou écrivez à contact@essorsystems.com.",
      invalid:
        'Veuillez vérifier vos informations et saisir au moins un téléphone ou un email professionnel.',
      unavailable:
        'Le formulaire est temporairement indisponible. Écrivez-nous directement à contact@essorsystems.com.',
      delivery:
        "Impossible de confirmer l'envoi pour le moment. Réessayez ou écrivez à contact@essorsystems.com.",
    },
    liquidDialog: {
      ariaLabel: 'Paramètres Liquid UI',
      title: 'Liquid UI.',
      description:
        "Ajustez le verre liquide de la barre supérieure. Les changements s'appliquent immédiatement.",
      closeAria: 'Fermer',
      toggleTitle: 'Liquid UI',
      toggleDescription:
        'Verre réfractif sur la barre et les contrôles. Désactivez pour des surfaces opaques.',
      toggleAria: 'Liquid UI',
      controls: {
        refraction: 'Réfraction',
        blur: 'Flou',
        opacity: 'Opacité',
      },
      systemNote: 'Suit le réglage de transparence de votre appareil.',
      savedNote: 'Enregistré dans ce navigateur.',
      reset: 'Réinitialiser Liquid UI',
    },
  },
};

const [locale, setLocale] = createSignal<Locale>(detectBrowserLocale());
const [currency, setCurrency] = createSignal<DisplayCurrency>(detectDisplayCurrency());

const translations = createMemo(() => TRANSLATIONS[locale()]);
const numberLocale = createMemo(() => getNumberLocale(locale()));

const centsCurrencyFormatter = createMemo(
  () =>
    new Intl.NumberFormat(numberLocale(), {
      style: 'currency',
      currency: currency(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
);

const percentFormatter = createMemo(
  () =>
    new Intl.NumberFormat(numberLocale(), {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
);

export interface CounterNumberFormat {
  readonly prefix: string;
  readonly suffix: string;
  readonly separator: string;
  readonly decimalSeparator: string;
}

const currencyFormatConfig = createMemo<CounterNumberFormat>(() => {
  const parts = centsCurrencyFormatter().formatToParts(1234.56);
  let prefix = '';
  let suffix = '';
  let separator = ',';
  let decimalSeparator = '.';
  let seenNumber = false;

  for (const part of parts) {
    if (part.type === 'integer' || part.type === 'fraction') {
      seenNumber = true;
    } else if (part.type === 'group') {
      separator = part.value;
    } else if (part.type === 'decimal') {
      decimalSeparator = part.value;
    } else if (!seenNumber) {
      prefix += part.value;
    } else {
      suffix += part.value;
    }
  }

  return { prefix, suffix, separator, decimalSeparator };
});

export const useLocale = () => locale;
export const useCurrency = () => currency;
export const useTranslations = () => translations;
export const useCurrencyFormatConfig = () => currencyFormatConfig;

export function formatCentsAmount(cents: number): string {
  return centsCurrencyFormatter().format(cents / 100);
}

export function formatPercent(percentValue: number): string {
  return percentFormatter().format(percentValue / 100);
}

export function syncBrowserLocalization(): void {
  const nextLocale = detectBrowserLocale();
  const nextCurrency = detectDisplayCurrency();
  setLocale(nextLocale);
  setCurrency(nextCurrency);
  setCurrencySymbol(currencyToSymbol(nextCurrency));

  if (typeof document !== 'undefined') {
    const copy = TRANSLATIONS[nextLocale];
    document.documentElement.lang = nextLocale;
    document.title = copy.meta.title;
    const descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (descMeta) {
      descMeta.content = copy.meta.description;
    }
  }
}
