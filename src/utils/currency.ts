/**
 * Formats integer paise in Indian Rupee notation (e.g., 4900 -> "₹49", 4950 -> "₹49.50").
 */
export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  const hasDecimals = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);
}
