/** Format a scaled quantity with light fraction niceties. */
export function formatScaledAmount(amount: number, unit: string): string {
  const rounded = Math.round(amount * 100) / 100;
  const display = formatNumber(rounded);
  if (!unit) return display;
  return `${display} ${unit}`;
}

function formatNumber(n: number): string {
  if (n === 0) return "0";
  const whole = Math.floor(n);
  const frac = Math.round((n - whole) * 100) / 100;
  const fraction =
    frac === 0
      ? ""
      : frac === 0.25
        ? "¼"
        : frac === 0.5
          ? "½"
          : frac === 0.75
            ? "¾"
            : frac === 0.33 || frac === 0.34
              ? "⅓"
              : frac === 0.66 || frac === 0.67
                ? "⅔"
                : String(frac).replace(/^0/, "");
  if (whole === 0 && fraction) return fraction;
  if (fraction) return `${whole}${fraction.startsWith(".") ? fraction : fraction}`;
  return String(whole);
}

export function scaleAmount(
  baseAmount: number,
  baseServings: number,
  servings: number,
): number {
  if (baseServings <= 0) return baseAmount;
  return (baseAmount * servings) / baseServings;
}
