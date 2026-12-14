// Helper utility for global currency formatting based on Super Admin system settings

export type SystemCurrencySettings = {
  defaultCurrency: string;
  currencySymbol: string;
  decimalPlaces: number;
  symbolPosition: "before" | "after";
  decimalSeparator: "." | ",";
  thousandsSeparator: "," | "." | " ";
  showDecimals: boolean;
  addSpaceBetweenSymbol: boolean;
};

export const DEFAULT_CURRENCY_SETTINGS: SystemCurrencySettings = {
  defaultCurrency: "INR",
  currencySymbol: "₹",
  decimalPlaces: 2,
  symbolPosition: "before",
  decimalSeparator: ".",
  thousandsSeparator: ",",
  showDecimals: true,
  addSpaceBetweenSymbol: true,
};

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  CAD: "CA$",
  AUD: "A$",
  SGD: "S$",
  AED: "AED",
  SAR: "SAR",
  JPY: "¥",
};

export function getCurrencySymbol(code: string): string {
  const upper = (code || "").toUpperCase().trim();
  return CURRENCY_SYMBOLS[upper] || upper;
}

let activeCurrencySettings: SystemCurrencySettings = { ...DEFAULT_CURRENCY_SETTINGS };

export function updateGlobalCurrencySettings(settings: Partial<SystemCurrencySettings>): void {
  const merged = { ...activeCurrencySettings, ...settings };
  if (settings.defaultCurrency && !settings.currencySymbol) {
    merged.currencySymbol = getCurrencySymbol(settings.defaultCurrency);
  }
  activeCurrencySettings = merged;
}

export function getActiveCurrencySettings(): SystemCurrencySettings {
  return { ...activeCurrencySettings };
}

export function formatSystemAmount(
  amount: number,
  customSettings?: Partial<SystemCurrencySettings>,
): string {
  const cfg = { ...activeCurrencySettings, ...customSettings };

  const num = Math.abs(amount);
  const decimals = cfg.showDecimals ? cfg.decimalPlaces : 0;

  // Format integer and fractional parts
  const fixed = num.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");

  // Apply thousands separator (Indian 2-2-3 grouping for INR)
  const isIndian = String(cfg.defaultCurrency || "").toUpperCase() === "INR" || cfg.currencySymbol === "₹";
  let formattedInt = intPart;
  if (cfg.thousandsSeparator) {
    if (isIndian && intPart.length > 3) {
      const lastThree = intPart.slice(-3);
      const rest = intPart.slice(0, -3);
      formattedInt = `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, cfg.thousandsSeparator)}${cfg.thousandsSeparator}${lastThree}`;
    } else {
      formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, cfg.thousandsSeparator);
    }
  }

  // Combine with decimal separator
  const formattedNum = decPart ? `${formattedInt}${cfg.decimalSeparator}${decPart}` : formattedInt;

  // Space logic
  const space = cfg.addSpaceBetweenSymbol ? " " : "";

  // Combine symbol position
  let result = "";
  if (cfg.symbolPosition === "before") {
    result = `${cfg.currencySymbol}${space}${formattedNum}`;
  } else {
    result = `${formattedNum}${space}${cfg.currencySymbol}`;
  }

  return amount < 0 ? `-${result}` : result;
}

