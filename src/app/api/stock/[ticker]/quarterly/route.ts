import { collectQuarters, fields } from '@/lib/quarterly';

export async function GET(_: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const code = (await params).ticker.trim().toUpperCase().replace(/\.JK$/, '');
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return Response.json([], { status: 400 });

  const symbol = code + '.JK';
  const end = Math.floor(Date.now() / 1000);
  const query = new URLSearchParams({
    symbol,
    type: fields.map(field => 'quarterly' + field).join(','),
    period1: String(end - 2 * 366 * 86400),
    period2: String(end),
  });
  try {
    const response = await fetch(
      `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${symbol}?${query}`,
      { signal: AbortSignal.timeout(12000) },
    );
    const data = response.ok && (await response.json()).timeseries;
    if (data?.error || !Array.isArray(data?.result)) throw new Error('Invalid timeseries');
    return Response.json(collectQuarters(data.result), {
      headers: { 'Cache-Control': 'public, max-age=900, s-maxage=3600' },
    });
  } catch {
    return Response.json({ error: 'Gagal memuat laporan kuartalan.' }, { status: 502 });
  }
}
