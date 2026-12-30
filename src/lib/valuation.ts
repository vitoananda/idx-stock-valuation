export const requiredReturn = 0.12;
export const safetyMargin = 0.15;
const stableGrowth = 0.04;

interface Inputs {
  price: number;
  eps: number | null;
  bvps: number | null;
}

export function quoteFundamentals(quote: {
  epsTrailingTwelveMonths?: number | null;
  bookValue?: number | null;
  financialCurrency?: string | null;
}, usdIdr: number | null) {
  const eps = quote.epsTrailingTwelveMonths ?? null;
  const book = quote.bookValue ?? null;
  const rate = quote.financialCurrency === 'USD' ? usdIdr : 1;
  return {
    eps: Number.isFinite(eps) ? eps : null,
    bvps: book !== null && Number.isFinite(book) && rate && rate > 0 ? book * rate : null,
  };
}

export function calculateFundamentalValuation({ price, eps, bvps }: Inputs) {
  const positive = (x: number | null): x is number => x !== null && Number.isFinite(x) && x > 0;
  const ratio = (base: number | null) => positive(price) && positive(base) ? price / base : null;
  const multiples = { per: { current: ratio(eps) }, pbv: { current: ratio(bvps) } };
  const unavailable = {
    ...multiples, fairPrice: null, buyLimit: null, marginOfSafety: null,
    growth: null, low: null, high: null, status: 'unavailable' as const,
  };

  if (!positive(eps)) return unavailable;
  const growth = positive(bvps) && eps / bvps > requiredReturn ? stableGrowth : 0;
  const distributable = growth && bvps ? eps - growth * bvps : eps;
  const valueAt = (rate: number) => distributable / (rate - growth);
  const fairPrice = Number(valueAt(requiredReturn).toFixed(6));
  if (!positive(fairPrice) || fairPrice * (1 - safetyMargin) < 1) return unavailable;

  const buyLimit = Math.floor(fairPrice * (100 - safetyMargin * 100) / 100);
  const discount = positive(price) ? (fairPrice - price) / fairPrice : null;
  const status = discount === null ? 'unavailable' as const
    : price <= buyLimit ? 'undervalued' as const
    : discount <= -safetyMargin ? 'expensive' as const : 'fair' as const;

  return {
    ...multiples, fairPrice, buyLimit, growth, status,
    low: valueAt(requiredReturn + 0.02),
    high: valueAt(requiredReturn - 0.02),
    marginOfSafety: discount === null ? null : Math.round(discount * 1000) / 10,
  };
}

export type Valuation = ReturnType<typeof calculateFundamentalValuation>;
