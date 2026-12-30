export const metrics = {
  TotalRevenue: 'Pendapatan',
  NetInterestIncome: 'Pendapatan bunga bersih',
  OperatingIncome: 'Laba usaha',
  NetIncome: 'Laba bersih',
  BasicEPS: 'Laba per saham',
  TotalAssets: 'Total aset',
  TotalLiabilitiesNetMinorityInterest: 'Total liabilitas',
  StockholdersEquity: 'Ekuitas pemegang saham',
  OperatingCashFlow: 'Arus kas operasi',
};

export const fields = Object.keys(metrics) as (keyof typeof metrics)[];
export type Quarter = {
  date: string;
  currency: string;
  values: Partial<Record<keyof typeof metrics, number>>;
};

type Entry = {
  asOfDate: string;
  periodType: string;
  currencyCode: string;
  reportedValue?: { raw?: number };
};

export function collectQuarters(series: Record<string, (Entry | null)[]>[]) {
  const periods = new Map<string, Quarter>();
  for (const group of series) {
    for (const field of fields) {
      for (const item of group['quarterly' + field] ?? []) {
        if (item?.periodType !== '3M') continue;
        const { asOfDate: date, currencyCode: currency } = item;
        const value = item.reportedValue?.raw;
        if (!Number.isFinite(value) || !currency || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const key = date + currency;
        const period: Quarter = periods.get(key) ?? { date, currency, values: {} };
        period.values[field] = value;
        periods.set(key, period);
      }
    }
  }
  return [...periods.values()].sort((a, b) => b.date.localeCompare(a.date));
}
