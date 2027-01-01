import { formatMoney } from "../../../lib/personal/financeModel";

export const HIDE_BALANCES_STORAGE_KEY = "finance-hide-balances";
export const INCLUDE_OWED_STORAGE_KEY = "finance-include-owed";
export const MASKED_AMOUNT = "••••••";
export const MASKED_SHORT = "••••";
export const MASKED_TINY = "••";

export function formatMaybeHidden(
  value: number,
  hidden: boolean,
  currency = "ETB",
  withSymbol = false,
): string {
  if (hidden) {
    return withSymbol ? `${currency} ${MASKED_AMOUNT}` : MASKED_AMOUNT;
  }
  return formatMoney(value, currency, withSymbol);
}
