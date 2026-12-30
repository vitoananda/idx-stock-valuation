import { NextResponse } from 'next/server';
import YahooFinance from 'yahoo-finance2';
import { calculateFundamentalValuation, quoteFundamentals } from '@/lib/valuation';

const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });

import idxTickers from '@/data/idx-tickers.json';

// Saham raksasa / mega cap yang dikecualikan dari Swing/Scalping karena gerakannya lambat & defensif
const DEFENSIVE_BIG_CAPS = new Set([
  'BBCA.JK', 'BBRI.JK', 'BMRI.JK', 'BBNI.JK', 'TLKM.JK', 'ASII.JK',
  'ICBP.JK', 'UNVR.JK', 'KLBF.JK', 'INDF.JK', 'AMMN.JK', 'BREN.JK', 'TPIA.JK'
]);

// Daftar saham solid & liquid untuk Investasi Jangka Panjang (Value & Dividend)
const INVEST_TICKERS = [
  'BBCA.JK', 'BBRI.JK', 'BMRI.JK', 'BBNI.JK', 'ASII.JK', 'TLKM.JK',
  'ICBP.JK', 'INDF.JK', 'UNVR.JK', 'KLBF.JK', 'ADRO.JK', 'PTBA.JK',
  'ITMG.JK', 'PGAS.JK', 'JSMR.JK', 'ACES.JK', 'MYOR.JK', 'CPIN.JK',
  'MAPI.JK', 'SMGR.JK', 'BSDE.JK', 'PWON.JK', 'CTRA.JK', 'AKRA.JK',
];

interface ScreenerStock {
  ticker: string;
  name: string;
  price: number;
  changePercent?: number;
  marketCap: number;
  marketCapFormatted: string;
  per: number | null;
  pbv: number | null;
  dividendYield: number | null;
  payoutsPerYear?: number | null;
  payoutFrequencyText?: string | null;
  marginOfSafety: number | null;
  status: 'undervalued' | 'fair' | 'expensive' | 'unavailable';
  // Properti Trading / Swing Momentum
  rsi?: number | null;
  ma5?: number | null;
  ma10?: number | null;
  ma20?: number | null;
  isBullishAlignment?: boolean; // P >= MA5 >= MA10 >= MA20
  isGoldenCross?: boolean; // MA5 crossing or above MA10
  volSpike?: number | null;
  trend?: 'uptrend' | 'downtrend' | 'sideways';
  swingPotential?: number; // Potensi kenaikan jangka pendek ke resistance (%)
  riskPercent?: number; // Toleransi cut loss / risiko (%)
  swingSignal?: string;
  swingSignalBadge?: string;
  signalTags?: { label: string; badge: string; tooltip: string }[];
}

function calculateStats(values: number[]) {
  const valid = values.filter((v) => v !== null && !isNaN(v) && v > 0);
  if (valid.length === 0) return { mean: 0, std: 0 };
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / valid.length;
  return { mean, std: Math.sqrt(variance) };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') === 'swing' ? 'swing' : 'invest';
    const minCapParam = searchParams.get('minMarketCap');
    const parsedMinCap = minCapParam ? parseFloat(minCapParam) : NaN;
    // Default filter minimal Market Cap Rp 1 Triliun (atau nilai custom dari user input)
    const MIN_MARKET_CAP = !isNaN(parsedMinCap) && parsedMinCap >= 0 ? parsedMinCap : 1_000_000_000_000;

    // Kurs USDIDR untuk normalisasi emiten pembukuan USD (seperti ADRO, PTRO, MEDC)
    const fxQuote = await yahooFinance.quote('USDIDR=X').catch(() => null);
    const usdIdrRate = fxQuote?.regularMarketPrice || null;

    const now = new Date();
    const past = new Date();
    past.setFullYear(now.getFullYear() - 5);

    let targetTickers: { ticker: string; quote: any }[] = [];

    // Ambil data quote LIVE untuk SELURUH 955 emiten IDX
    const allSymbols = (idxTickers as string[]).map((t) => `${t}.JK`);
    const allQuotes = await yahooFinance.quote(allSymbols).catch(() => []);

    if (mode === 'swing') {
      // Filter: Saham aktif transaksi, harga >= Rp 50, Market Cap >= MIN_MARKET_CAP, turnover >= 500 Juta, EXCLUDE suspended/raksasa defensif & Anti-FOMO (> +8.0%)
      const activeSwings = allQuotes.filter((q: any) => {
        const price = q.regularMarketPrice || 0;
        const volume = q.regularMarketVolume || 0;
        const turnover = price * volume;
        const changePercent = q.regularMarketChangePercent || 0;
        const avgVol10D = q.averageDailyVolume10Day || 0;

        // Filter Saham Suspended / Tidak Aktif:
        if (!q.regularMarketTime) return false;
        const marketTimeDiffDays = (Date.now() - new Date(q.regularMarketTime).getTime()) / (1000 * 3600 * 24);
        if (marketTimeDiffDays > 5) return false; // Exclude jika tidak ada transaksi > 5 hari (Suspended/Halt)
        if (avgVol10D <= 0) return false; // Exclude jika rata-rata volume 10 hari 0

        if (price < 50) return false; // Filter saham penny di bawah Rp 50
        if ((q.marketCap || 0) < MIN_MARKET_CAP) return false;
        if (DEFENSIVE_BIG_CAPS.has(q.symbol)) return false; // Exclude BBCA, BBRI, BMRI, BBNI, TLKM, ASII, dll
        if (volume < 50000) return false;
        if (turnover < 500_000_000) return false;

        // Anti-FOMO: Hindari saham yang sudah terbang tinggi (> 8.0%) karena sangat rawan dibanting bandar
        if (changePercent > 8.0) return false;

        return true;
      });

      // Urutkan berdasarkan lonjakan volume (spike) + momentum awal yang sehat
      const topActive = activeSwings
        .sort((a: any, b: any) => {
          const volA = a.regularMarketVolume || 0;
          const volB = b.regularMarketVolume || 0;
          const avgA = a.averageDailyVolume10Day || volA;
          const avgB = b.averageDailyVolume10Day || volB;
          const spikeA = avgA > 0 ? volA / avgA : 1;
          const spikeB = avgB > 0 ? volB / avgB : 1;
          const sweetChangeA = Math.min(Math.max(a.regularMarketChangePercent || 0, -2), 6);
          const sweetChangeB = Math.min(Math.max(b.regularMarketChangePercent || 0, -2), 6);
          const scoreA = sweetChangeA * 3 + spikeA * 10;
          const scoreB = sweetChangeB * 3 + spikeB * 10;
          return scoreB - scoreA;
        })
        .slice(0, 60);

      targetTickers = topActive.map((q: any) => ({ ticker: q.symbol, quote: q }));
    } else {
      // MODE INVESTASI: Saring dari 955 emiten IDX yang memenuhi kriteria Market Cap & fundamental sehat
      const investSet = new Set(INVEST_TICKERS);
      
      // 1. Saham dari daftar unggulan yang lolos filter Market Cap
      const investMatches = allQuotes.filter(
        (q: any) => investSet.has(q.symbol) && (q.marketCap || 0) >= MIN_MARKET_CAP && (q.regularMarketPrice || 0) > 0
      );

      // 2. Saham sehat lainnya dari seluruh IDX yang lolos filter Market Cap dan kriteria fundamental
      const normalizedPBV = (q: (typeof allQuotes)[number]) => {
        const { bvps } = quoteFundamentals({
          financialCurrency: q.financialCurrency, bookValue: q.bookValue,
        }, usdIdrRate);
        return bvps && bvps > 0 && q.regularMarketPrice ? q.regularMarketPrice / bvps : null;
      };
      const broadMatches = allQuotes.filter((q: any) => {
        if (investSet.has(q.symbol)) return false;
        if (!q.regularMarketPrice || q.regularMarketPrice < 50) return false;
        if ((q.marketCap || 0) < MIN_MARKET_CAP) return false;
        if (!q.regularMarketVolume || q.regularMarketVolume < 10000) return false;
        if (!q.epsTrailingTwelveMonths || q.epsTrailingTwelveMonths <= 0) return false;
        if (!q.trailingPE || q.trailingPE < 1.5 || q.trailingPE > 35) return false;
        const pbv = normalizedPBV(q);
        if (!pbv || pbv < 0.15 || pbv > 6) return false;
        return true;
      });

      // Urutkan broad matches berdasarkan rasio valuasi awal (PE rendah, PBV rendah, Dividend yield)
      broadMatches.sort((a: any, b: any) => {
        const yieldA = a.trailingAnnualDividendYield || 0;
        const yieldB = b.trailingAnnualDividendYield || 0;
        const scoreA = (a.trailingPE || 15) * Math.sqrt(normalizedPBV(a) || 1) / (1 + yieldA * 2);
        const scoreB = (b.trailingPE || 15) * Math.sqrt(normalizedPBV(b) || 1) / (1 + yieldB * 2);
        return scoreA - scoreB;
      });

      // Gabungkan emiten unggulan + kandidat tersehat lainnya (maksimal 50 emiten untuk analisa valuasi mendalam)
      const combined = [...investMatches, ...broadMatches.slice(0, Math.max(25, 50 - investMatches.length))];
      targetTickers = combined.map((q: any) => ({ ticker: q.symbol, quote: q }));
    }

    // Ambil data quote dan chart historis secara paralel untuk semua emiten
    const stockResults = await Promise.all(
      targetTickers.map(async ({ ticker, quote }) => {
        try {
          const past90d = new Date();
          past90d.setDate(now.getDate() - 90);

          // Untuk mode invest, sertakan events: 'div' pada chartMonthly untuk mendeteksi frekuensi dividen
          const [chartMonthly, chartDaily] = await Promise.all([
            yahooFinance.chart(ticker, { period1: past, interval: '1mo', events: 'div' }).catch(() => null),
            mode === 'swing'
              ? yahooFinance.chart(ticker, { period1: past90d, interval: '1d' }).catch(() => null)
              : Promise.resolve(null),
          ]);

          const price = quote.regularMarketPrice || quote.currentPrice;
          const marketCap = quote.marketCap || 0;

          // Filter anti-gorengan: hanya saham dengan Market Cap >= MIN_MARKET_CAP
          if (!price || marketCap < MIN_MARKET_CAP) return null;

          const { eps, bvps: bookValue } = quoteFundamentals(quote, usdIdrRate);
          const valuation = calculateFundamentalValuation({ price, eps, bvps: bookValue });
          const mos = valuation.marginOfSafety;
          if (mode !== 'swing' && mos === null) return null;

          // Format Market Cap dalam Triliun Rupiah (T)
          const triliun = marketCap / 1_000_000_000_000;
          const marketCapFormatted = `Rp ${triliun.toFixed(1)} T`;

          // Dividend Yield
          let divYield: number | null = null;
          const rawYield = quote.trailingAnnualDividendYield ?? quote.dividendYield;
          if (rawYield !== null && rawYield !== undefined && rawYield > 0) {
            divYield = rawYield < 1 ? rawYield * 100 : rawYield;
          }

          const trailingPE = valuation.per.current;
          const currentPBV = valuation.pbv.current;

          // Hitung frekuensi dividen per tahun berdasarkan histori riil
          let payoutsPerYear: number | null = null;
          let payoutFrequencyText: string | null = null;
          const divEvents = chartMonthly?.events?.dividends;
          if (divEvents && divEvents.length > 0) {
            const byYear: Record<number, number> = {};
            divEvents.forEach((d: any) => {
              const y = new Date(d.date).getFullYear();
              if (y) byYear[y] = (byYear[y] || 0) + 1;
            });

            const currentYear = now.getFullYear();
            const distinctYears = Object.keys(byYear).map(Number).sort((a, b) => b - a);
            const completedYears = distinctYears.filter((y) => y < currentYear);

            if (completedYears.length > 0) {
              const recentCompleted = completedYears.slice(0, 3);
              const totalPayouts = recentCompleted.reduce((sum, y) => sum + byYear[y], 0);
              const avg = totalPayouts / recentCompleted.length;
              payoutsPerYear = Math.round(avg);
            } else if (distinctYears.length > 0) {
              payoutsPerYear = byYear[distinctYears[0]] || 1;
            }

            if (payoutsPerYear !== null && payoutsPerYear > 0) {
              if (payoutsPerYear === 1) {
                payoutFrequencyText = '1x / thn';
              } else if (payoutsPerYear === 2) {
                payoutFrequencyText = '2x / thn';
              } else if (payoutsPerYear === 3) {
                payoutFrequencyText = '3x / thn';
              } else if (payoutsPerYear >= 4) {
                payoutFrequencyText = `${payoutsPerYear}x / thn`;
              } else {
                payoutFrequencyText = `${payoutsPerYear}x / thn`;
              }
            }
          }

          // Kalkulasi Indikator Swing & Momentum
          const dailyQuotes = (chartDaily?.quotes || []).filter((q: any) => q.close && q.close > 0);
          let rsi: number | null = null;
          let volSpike: number | null = null;
          let trend: 'uptrend' | 'downtrend' | 'sideways' = 'sideways';
          let swingPotential = 0;
          let swingSignal = 'Neutral';
          let swingSignalBadge = 'bg-slate-100 text-slate-700 border-slate-200';
          let stockItem: ScreenerStock;

          if (dailyQuotes.length >= 20) {
            // RSI 14
            let gains = 0;
            let losses = 0;
            for (let i = dailyQuotes.length - 14; i < dailyQuotes.length; i++) {
              const prev = Number(dailyQuotes[i - 1]?.close || 0);
              const curr = Number(dailyQuotes[i]?.close || 0);
              const diff = curr - prev;
              if (diff >= 0) gains += diff;
              else losses += Math.abs(diff);
            }
            const avgGain = gains / 14;
            const avgLoss = losses / 14;
            const calculatedRsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
            rsi = Math.round(calculatedRsi * 10) / 10;

            // MA5, MA10, MA20
            const last5 = dailyQuotes.slice(-5);
            const last10 = dailyQuotes.slice(-10);
            const last20 = dailyQuotes.slice(-20);

            const ma5 = last5.length >= 5 ? last5.reduce((acc: number, q: any) => acc + q.close, 0) / 5 : null;
            const ma10 = last10.length >= 10 ? last10.reduce((acc: number, q: any) => acc + q.close, 0) / 10 : null;
            const ma20 = last20.length >= 20 ? last20.reduce((acc: number, q: any) => acc + q.close, 0) / 20 : null;

            // Status Alignment MA & Golden Cross (MA5 vs MA10)
            const isBullishAlignment = !!(ma5 && ma10 && ma20 && price >= ma5 && ma5 >= ma10 && ma10 >= ma20);
            const isGoldenCross = !!(ma5 && ma10 && ma5 >= ma10 && (dailyQuotes.length >= 6 ? dailyQuotes.slice(-6, -1).reduce((acc: number, q: any) => acc + q.close, 0) / 5 < (dailyQuotes.length >= 11 ? dailyQuotes.slice(-11, -1).reduce((acc: number, q: any) => acc + q.close, 0) / 10 : 0) : false));

            // Volume Spike
            const avgVol = last20.reduce((acc: number, q: any) => acc + (q.volume || 0), 0) / 20;
            const todayVol = dailyQuotes[dailyQuotes.length - 1].volume || 0;
            volSpike = avgVol > 0 ? Math.round((todayVol / avgVol) * 10) / 10 : 1;

            // Resistance 20D & Support 20D
            const resistance = Math.max(...last20.map((q: any) => q.high || q.close));
            const support = Math.min(...last20.map((q: any) => q.low || q.close));
            swingPotential = resistance > price ? Math.round(((resistance - price) / price) * 1000) / 10 : 5.0;
            const slCandidate = Math.min(Math.round(price * 0.96), Math.round(support * 0.98));
            const stopLoss = slCandidate < price ? slCandidate : Math.round(price * 0.95);
            const riskPercent = Math.round(Math.abs((price - stopLoss) / price) * 1000) / 10;

            if (price > (ma20 || 0)) {
              trend = 'uptrend';
            } else if (price < (ma20 || 0)) {
              trend = 'downtrend';
            }

            // Evaluasi SEMUA sinyal aktif secara independen (Multi-tagging)
            const activeTags: { label: string; badge: string; tooltip: string }[] = [];

            // 1. Tag Oversold
            if (rsi <= 35) {
              activeTags.push({
                label: '🟢 Oversold',
                badge: 'bg-emerald-50 text-emerald-800 border-emerald-300',
                tooltip: `RSI ${rsi} (Jenuh Jual, potensi pantulan teknikal dekat)`,
              });
            } else if (rsi >= 70) {
              activeTags.push({
                label: '⚠️ Overbought',
                badge: 'bg-rose-50 text-rose-800 border-rose-300',
                tooltip: `RSI ${rsi} (Jenuh Beli, rawan profit taking)`,
              });
            }

            // 2. Tag Volume Breakout
            if (volSpike >= 1.5) {
              activeTags.push({
                label: '🚀 Volume Breakout',
                badge: 'bg-indigo-50 text-indigo-800 border-indigo-300 font-bold',
                tooltip: `Volume spike ${volSpike}x rata-rata 20 hari (Akumulasi dana besar)`,
              });
            }

            // 3. Tag Momentum Uptrend
            if (isBullishAlignment) {
              activeTags.push({
                label: '🔥 Bullish MA (5>10>20)',
                badge: 'bg-amber-100 text-amber-900 border-amber-300 font-extrabold',
                tooltip: 'Harga di atas MA5 > MA10 > MA20 (Susunan tren naik sempurna)',
              });
            } else if (isGoldenCross) {
              activeTags.push({
                label: '⚡ Golden Cross',
                badge: 'bg-indigo-100 text-indigo-900 border-indigo-300 font-bold',
                tooltip: 'MA5 memotong ke atas MA10 (Akselerasi tren baru)',
              });
            } else if (trend === 'uptrend' && rsi >= 45 && rsi <= 68) {
              activeTags.push({
                label: '📈 Momentum Uptrend',
                badge: 'bg-blue-50 text-blue-800 border-blue-300',
                tooltip: 'Harga bertahan di atas MA20 dengan momentum stabil',
              });
            }

            // Sinyal Utama (Highlight Badge terkuat)
            if (activeTags.length > 0) {
              swingSignal = activeTags[0].label;
              swingSignalBadge = activeTags[0].badge;
            } else {
              swingSignal = 'Neutral';
              swingSignalBadge = 'bg-slate-100 text-slate-700 border-slate-200';
            }

            stockItem = {
              ticker: quote.symbol.replace('.JK', ''),
              name: quote.shortName || quote.longName || quote.symbol.replace('.JK', ''),
              price,
              changePercent: quote.regularMarketChangePercent ? Math.round(quote.regularMarketChangePercent * 10) / 10 : 0,
              marketCap,
              marketCapFormatted,
              per: trailingPE ? Math.round(trailingPE * 10) / 10 : null,
              pbv: currentPBV ? Math.round(currentPBV * 100) / 100 : null,
              dividendYield: divYield ? Math.round(divYield * 10) / 10 : null,
              payoutsPerYear,
              payoutFrequencyText,
              marginOfSafety: mos,
              status: valuation.status,
              rsi,
              ma5: ma5 ? Math.round(ma5) : null,
              ma10: ma10 ? Math.round(ma10) : null,
              ma20: ma20 ? Math.round(ma20) : null,
              isBullishAlignment,
              isGoldenCross,
              volSpike,
              trend,
              swingPotential,
              riskPercent,
              swingSignal,
              swingSignalBadge,
              signalTags: activeTags,
            };
          } else {
            stockItem = {
              ticker: quote.symbol.replace('.JK', ''),
              name: quote.shortName || quote.longName || quote.symbol.replace('.JK', ''),
              price,
              changePercent: quote.regularMarketChangePercent ? Math.round(quote.regularMarketChangePercent * 10) / 10 : 0,
              marketCap,
              marketCapFormatted,
              per: trailingPE ? Math.round(trailingPE * 10) / 10 : null,
              pbv: currentPBV ? Math.round(currentPBV * 100) / 100 : null,
              dividendYield: divYield ? Math.round(divYield * 10) / 10 : null,
              payoutsPerYear,
              payoutFrequencyText,
              marginOfSafety: mos,
              status: valuation.status,
            };
          }

          return stockItem;
        } catch {
          return null;
        }
      })
    );

    const stocks: ScreenerStock[] = stockResults.filter(
      (s): s is ScreenerStock => s !== null
    );

    if (mode === 'swing') {
      // Urutkan ranking untuk SWING TRADE:
      // Prioritaskan saham yang bisa cepat untung:
      // Skor swing = (oversold bonus) + (volume breakout bonus) + (potensi kenaikan resistance) + (rebound momentum) + (MA 5/10/20 Bullish Alignment)
      stocks.sort((a, b) => {
        const getSwingScore = (s: ScreenerStock) => {
          let score = (s.swingPotential || 0) * 1.5;
          // MA Alignment Bonus (Super Bullish Setup)
          if (s.isBullishAlignment) score += 35; // Susunan tangga naik sempurna P > MA5 > MA10 > MA20
          else if (s.isGoldenCross) score += 20; // MA5 di atas MA10
          else if (s.ma5 && s.price >= s.ma5) score += 10; // Menjaga support mingguan MA5

          if (s.rsi && s.rsi <= 35) score += 30; // Sangat murah teknikal, pantulan dekat
          else if (s.rsi && s.rsi <= 45) score += 15;
          if (s.volSpike && s.volSpike >= 1.5) score += 25; // Ledakan volume
          if (s.changePercent && s.changePercent > 0) score += s.changePercent * 3; // Sedang bergerak naik
          return score;
        };
        return getSwingScore(b) - getSwingScore(a);
      });
    } else {
      // Mode Invest: Urutkan dengan Formula Komposit Investasi Unggul
      // Menggabungkan:
      // 1. Margin of Safety (MoS) - Bobot Utama (50%)
      // 2. Diskon PBV terhadap nilai buku wajar (25%)
      // 3. Imbal Hasil Dividen (Dividend Yield Bonus) (15%)
      // 4. Kesehatan PER (Reward untuk PER murah yang realistis 3x-18x) (10%)
      stocks.sort((a, b) => {
        const getInvestScore = (s: ScreenerStock) => {
          // 1. Margin of Safety (0 - 100)
          const mosPart = Math.min(100, Math.max(-50, s.marginOfSafety ?? -50)) * 0.50;
          
          // 2. Diskon PBV: saham dengan PBV di bawah 1.0 atau rendah mendapat skor ekstra
          const pbv = s.pbv || 2.0;
          let pbvScore = 0;
          if (pbv > 0 && pbv <= 0.5) pbvScore = 25; // Diskon ekstrim di bawah nilai buku
          else if (pbv <= 1.0) pbvScore = 18;
          else if (pbv <= 2.0) pbvScore = 10;
          else if (pbv <= 3.5) pbvScore = 5;

          // 3. Dividend Yield: imbal hasil kas riil kepada pemegang saham
          const divYield = s.dividendYield || 0;
          const divScore = Math.min(15, divYield * 2.0); // Misal yield 7.5% dapat poin penuh 15

          // 4. Rasio PER Sehat: emiten dengan laba solid (PER 3 - 15) mendapat poin stabilitas
          const per = s.per;
          let peScore = 0;
          if (per && per >= 2.0 && per <= 12.0) peScore = 10;
          else if (per && per <= 18.0) peScore = 6;
          else if (per && per <= 25.0) peScore = 2;

          return mosPart + pbvScore + divScore + peScore;
        };

        return getInvestScore(b) - getInvestScore(a);
      });
    }

    const minCapDisplay = MIN_MARKET_CAP >= 1_000_000_000_000
      ? `Rp ${(MIN_MARKET_CAP / 1_000_000_000_000).toLocaleString('id-ID')} Triliun`
      : `Rp ${(MIN_MARKET_CAP / 1_000_000_000).toLocaleString('id-ID')} Miliar`;

    return NextResponse.json({
      timestamp: new Date().toISOString(),
      minMarketCap: minCapDisplay,
      minMarketCapRaw: MIN_MARKET_CAP,
      count: stocks.length,
      stocks,
    });
  } catch (error: any) {
    console.error('Error fetching screener data:', error?.message || error);
    return NextResponse.json(
      { error: 'Gagal memuat ranking saham undervalued.' },
      { status: 500 }
    );
  }
}
