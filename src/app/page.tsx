'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { StockPriceChart } from '@/components/StockPriceChart';
import { QuarterlyReport } from '@/components/QuarterlyReport';
import { Search, Info, ArrowUpRight, ArrowDownRight, RefreshCw, AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Layers, Compass, ShieldAlert, Award, Filter, Sparkles, Flame, Zap, Loader2 } from 'lucide-react';

import type { Valuation } from '@/lib/valuation';

interface DividendPayment {
  date: string;
  amount: number;
  cumDate?: string | null;
  cumPrice?: number | null;
  yieldOnCum?: number | null;
}

interface DividendData {
  yieldPercent: number | null;
  annualRate: number | null;
  payoutsPerYear?: number | null;
  payoutFrequencyText?: string | null;
  history: DividendPayment[];
}

interface FinancialHealth {
  roe: number | null;
  der: number | null;
  profitMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  isBank: boolean;
}

interface DailyPickItem {
  ticker: string;
  name: string;
  price: number;
  changePercent: number;
  marketCapFormatted: string;
  category: 'super-undervalued' | 'high-dividend' | 'rebound-momentum' | 'oversold-bluechip' | 'volume-breakout' | 'swing-rebound' | 'momentum-runner';
  categoryLabel: string;
  highlightReason: string;
  tagColor: string;
  per: number | null;
  pbv: number | null;
  dividendYield: number | null;
  marginOfSafety: number | null;
  distanceFrom52wLow: number;
  rsi?: number | null;
  volSpike?: number | null;
  swingPotential?: number;
  resistance?: number;
  support?: number;
  idealBuyPrice?: number;
  stopLoss?: number;
  riskPercent?: number;
  ihsgWarning?: string | null;
}

interface IhsgState {
  price: number;
  changePercent: number;
  status: 'bullish' | 'sideways' | 'bearish';
  label: string;
  advice: string;
}

interface TechnicalIndicators {
  rsi: number;
  ma5: number | null;
  ma10: number | null;
  ma20: number | null;
  ma50: number | null;
  isBullishAlignment: boolean;
  isGoldenCross: boolean;
  volSpike: number;
  resistance: number;
  support: number;
  idealBuyPrice?: number;
  stopLoss?: number;
  riskPercent?: number;
  trend: 'uptrend' | 'downtrend' | 'sideways';
  signal: string;
  signalBadge: string;
  activeTags?: { label: string; badge: string; tooltip: string }[];
}

type StockData = Valuation & {
  ticker: string;
  fullTicker: string;
  name: string;
  sector?: string | null;
  industry?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  price: number;
  changePercent: number;
  marketCap?: number | null;
  marketCapFormatted?: string;
  eps: number | null;
  bvps: number | null;
  dividend: DividendData;
  health?: FinancialHealth;
  technicals?: TechnicalIndicators;
  chartHistory?: { date: string; close: number; volume: number }[];
}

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
  rsi?: number | null;
  ma5?: number | null;
  ma10?: number | null;
  ma20?: number | null;
  isBullishAlignment?: boolean;
  isGoldenCross?: boolean;
  volSpike?: number | null;
  trend?: 'uptrend' | 'downtrend' | 'sideways';
  swingPotential?: number;
  riskPercent?: number;
  swingSignal?: string;
  swingSignalBadge?: string;
  signalTags?: { label: string; badge: string; tooltip: string }[];
}

// Helper untuk format angka dengan separator titik (contoh: 10000000 -> 10.000.000)
const formatThousand = (num: number | string): string => {
  if (num === '' || num === null || num === undefined) return '';
  const clean = num.toString().replace(/\D/g, '');
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseThousand = (str: string): number => {
  const clean = str.replace(/\./g, '').trim();
  const val = Number(clean);
  return isNaN(val) ? 0 : val;
};
function figure(value: number | null | undefined, suffix = '') {
  return value == null ? '–' : value.toLocaleString('id-ID', { maximumFractionDigits: 2 }) + suffix;
}

function Indicator({ label, value, children }: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="indicator">
      <dt>{label}</dt>
      <dd>{value}</dd>
      <dd>{children}</dd>
    </div>
  );
}


export default function Home() {
  const [tickerInput, setTickerInput] = useState('BBRI');
  const [missingLogo, setMissingLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stock, setStock] = useState<StockData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<'score' | 'formula' | null>(null);
  const [marketView, setMarketView] = useState<'ranking' | 'daily'>('ranking');
  // State Watchlist Harian (Pilihan Saham Menarik Hari Ini)
  const [dailyPicks, setDailyPicks] = useState<DailyPickItem[]>([]);
  const [dailyLoading, setDailyLoading] = useState<boolean>(false);
  const [dailyDateFormatted, setDailyDateFormatted] = useState<string>('');
  const [ihsg, setIhsg] = useState<IhsgState | null>(null);

  // Refs untuk auto-scroll container list saat pagination diubah
  const screenerListRef = useRef<HTMLDivElement | null>(null);
  const dailyListRef = useRef<HTMLDivElement | null>(null);

  const fetchDailyWatchlist = async (overrideMode?: 'invest' | 'swing') => {
    setDailyLoading(true);
    setDailyPicks([]); // Kosongkan data lama agar saham yang di-exclude tidak muncul sesaat
    setDailyPage(1);
    const activeMode = overrideMode || tradeMode;
    try {
      const res = await fetch(`/api/daily-watchlist?mode=${activeMode}`);
      const data = await res.json();
      if (res.ok && data.picks) {
        setDailyPicks(data.picks);
        setDailyDateFormatted(data.dateFormatted || '');
        if (data.ihsg) {
          setIhsg(data.ihsg);
        }
      }
    } catch (e) {
      console.error('Error fetching daily watchlist:', e);
    } finally {
      setDailyLoading(false);
    }
  };


  // State Tab Kalkulator Average Down:
  const [avgDownTab, setAvgDownTab] = useState<'target' | 'simulate'>('target');

  // State Kalkulator Target Dividen
  const [targetDivInput, setTargetDivInput] = useState<string>('10.000.000');

  // State Kalkulator Average Down
  const [currentLotsInput, setCurrentLotsInput] = useState<string>('50');
  const [currentAvgPriceInput, setCurrentAvgPriceInput] = useState<string>('5.500');
  const [targetAvgPriceInput, setTargetAvgPriceInput] = useState<string>('5.100');
  const [simBuyLotsInput, setSimBuyLotsInput] = useState<string>('25');

  // State Strategi Beli & Money Management (Panel Kanan)
  const [tradeMode, setTradeMode] = useState<'invest' | 'swing'>('invest'); // 'invest' (Long-Term) | 'swing' (Fast/Swing Trade)
  const [hasPosition, setHasPosition] = useState<boolean>(false); // Apakah sudah punya barang atau belum
  const [budgetInput, setBudgetInput] = useState<string>('10.000.000'); // default budget modal Rp 10 Juta
  const [strategyMode, setStrategyMode] = useState<'pyramid' | 'dca' | 'lumpsum'>('pyramid');

  // State Screener Ranking Saham Undervalued
  const [screenerList, setScreenerList] = useState<ScreenerStock[]>([]);
  const [screenerLoading, setScreenerLoading] = useState(false);
  const [screenerMinCapInput, setScreenerMinCapInput] = useState<string>('1'); // Dalam Triliun (default 1T)
  const [activeMinCapDisplay, setActiveMinCapDisplay] = useState<string>('Rp 1 Triliun');
  const [priceFilter, setPriceFilter] = useState<'all' | 'under100' | '100to1000' | 'above1000'>('all');
  const [screenerSort, setScreenerSort] = useState<string>('default');
  const [screenerPage, setScreenerPage] = useState<number>(1);
  const [dailySort, setDailySort] = useState<string>('default');
  const [dailyPage, setDailyPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 8;

  const fetchStock = async (query: string) => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/stock/${query.trim().toUpperCase()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat data saham');
      }

      setStock(data);
      setExpanded(null);
      // Reset semua field rencana ketika ganti saham
      setHasPosition(false);
      setBudgetInput('10.000.000');
      setAvgDownTab('target');
      setCurrentLotsInput('50');
      setSimBuyLotsInput('25');

      setStrategyMode(data.status === 'undervalued' ? 'pyramid' : 'dca');

      if (data.price) {
        // Otomatis set perkiraan avg nyangkut dan target avg sesuai harga saham baru
        setCurrentAvgPriceInput(formatThousand(Math.round(data.price * 1.15)));
        setTargetAvgPriceInput(formatThousand(Math.round(data.price * 1.05)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data saham');
      setStock(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchScreener = async (customCapInTrillion?: number, overrideMode?: 'invest' | 'swing') => {
    setScreenerLoading(true);
    setScreenerList([]); // Kosongkan data lama agar transisi data bersih
    setScreenerPage(1);
    const activeMode = overrideMode || tradeMode;
    try {
      const capTrillion = customCapInTrillion !== undefined ? customCapInTrillion : (parseFloat(screenerMinCapInput.replace(/,/g, '.')) || 1);
      const capInBytes = capTrillion * 1_000_000_000_000;
      const res = await fetch(`/api/screener?minMarketCap=${capInBytes}&mode=${activeMode}`);
      const data = await res.json();
      if (res.ok && data.stocks) {
        setScreenerList(data.stocks);
        if (data.minMarketCap) {
          setActiveMinCapDisplay(data.minMarketCap);
        }
      }
    } catch (err) {
      console.error('Failed to fetch screener ranking', err);
    } finally {
      setScreenerLoading(false);
    }
  };

  const loadInitialData = React.useEffectEvent(() => {
    fetchStock('BBRI');
    fetchScreener(undefined, tradeMode);
    fetchDailyWatchlist(tradeMode);
  });

  useEffect(() => {
    const task = requestAnimationFrame(loadInitialData);
    return () => cancelAnimationFrame(task);
  }, []);

  // Sinkronisasi otomatis saat mode global (Invest vs Swing) berubah
  const handleTradeModeChange = (newMode: 'invest' | 'swing') => {
    setTradeMode(newMode);
    setMarketView(newMode === 'invest' ? 'ranking' : 'daily');
    setScreenerSort('default');
    setScreenerPage(1);
    setDailySort('default');
    setDailyPage(1);
    fetchScreener(undefined, newMode);
    fetchDailyWatchlist(newMode);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchStock(tickerInput);
  };

  const formatRupiah = (val: number | null | undefined) => {
    if (val === null || val === undefined || isNaN(val)) return '-';
    return 'Rp ' + Math.round(val).toLocaleString('id-ID');
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // Evaluasi Status Valuasi Berdasarkan Harga Sekarang vs Harga Wajar
  const getValuationEvaluation = () => {
    if (!stock) return null;

    const { fairPrice, marginOfSafety, status } = stock;
    const base = { fairPrice, marginOfSafety };
    if (marginOfSafety === null || fairPrice === null) return {
      ...base, level: 'unavailable', title: 'Valuasi tidak tersedia',
      badgeClass: 'bg-inset text-plain', cardBorder: 'border-line',
      explanation: 'Model memerlukan laba per saham positif dan batas beli minimal Rp1.',
      actionHint: 'Periksa laporan kuartalan untuk menilai perubahan laba.',
    };
    const cheap = status === 'undervalued';
    const expensive = status === 'expensive';
    return {
      ...base,
      level: cheap ? 'cheap' : expensive ? 'expensive' : 'fair',
      title: cheap ? 'Diskon minimal 15%' : expensive ? 'Premi minimal 15%' : 'Dekat nilai wajar',
      badgeClass: cheap ? 'bg-positive-soft text-positive' : expensive ? 'bg-negative-soft text-negative' : 'bg-warning-soft text-warning',
      cardBorder: cheap ? 'border-positive-line' : expensive ? 'border-negative-line' : 'border-warning-line',
      explanation: `Harga pasar ${figure(Math.abs(marginOfSafety))}% ${marginOfSafety < 0 ? 'di atas' : 'di bawah'} estimasi nilai wajar.`,
      actionHint: 'Estimasi memakai laba 12 bulan terakhir. Laba musiman atau keuntungan sekali waktu dapat mengubah hasil secara signifikan.',
    };
  };

  const evalResult = getValuationEvaluation();

  // 1. Kalkulasi Target Dividen
  const calculateDividendRequirement = () => {
    if (!stock || !stock.dividend.annualRate || stock.dividend.annualRate <= 0) return null;
    const targetDividend = parseThousand(targetDivInput);
    if (targetDividend <= 0) return null;

    const divPerShare = stock.dividend.annualRate;
    const divPerLot = divPerShare * 100;
    const requiredLots = Math.ceil(targetDividend / divPerLot);
    const requiredShares = requiredLots * 100;
    const totalCapitalNeeded = requiredLots * stock.price * 100;

    return {
      divPerShare,
      divPerLot,
      requiredLots,
      requiredShares,
      totalCapitalNeeded,
      yieldPercent: stock.dividend.yieldPercent || (divPerShare / stock.price) * 100,
    };
  };

  // 2. Kalkulasi Average Down - Mode 1: Target Avg
  type AvgDownResult =
    | { possible: false; message: string }
    | {
        possible: true;
        additionalLotsNeeded: number;
        capitalNeeded: number;
        newTotalLots: number;
        actualNewAvg: number;
      };

  const calculateAvgDown = (): AvgDownResult | null => {
    if (!stock || !stock.price) return null;
    const P0 = parseThousand(currentAvgPriceInput);
    const L0 = parseThousand(currentLotsInput);
    const P1 = stock.price;
    const Target = parseThousand(targetAvgPriceInput);

    if (L0 <= 0 || P0 <= 0 || Target <= 0) {
      return {
        possible: false,
        message: 'Masukkan jumlah lot dan harga rata-rata yang lebih besar dari 0.'
      };
    }

    if (Target <= P1) {
      return {
        possible: false,
        message: `Target rata-rata (${formatRupiah(Target)}) tidak boleh lebih rendah atau sama dengan harga beli saat ini (${formatRupiah(P1)}). Anda tidak bisa menurunkan rata-rata di bawah harga pasar beli saat ini.`
      };
    }

    if (Target >= P0) {
      return {
        possible: false,
        message: `Target rata-rata (${formatRupiah(Target)}) harus lebih rendah dari harga rata-rata Anda saat ini (${formatRupiah(P0)}).`
      };
    }

    const additionalLotsNeeded = Math.ceil((L0 * (P0 - Target)) / (Target - P1));
    const capitalNeeded = additionalLotsNeeded * P1 * 100;
    const newTotalLots = L0 + additionalLotsNeeded;
    const actualNewAvg = Math.round(((P0 * L0 * 100) + capitalNeeded) / (newTotalLots * 100));

    return {
      possible: true,
      additionalLotsNeeded,
      capitalNeeded,
      newTotalLots,
      actualNewAvg,
    };
  };

  // 3. Kalkulasi Average Down - Mode 2: "Kalau Saya Beli {n} Lot"
  const calculateSimulatedAvg = () => {
    if (!stock || !stock.price) return null;
    const P0 = parseThousand(currentAvgPriceInput);
    const L0 = parseThousand(currentLotsInput);
    const buyLots = parseThousand(simBuyLotsInput);
    const P1 = stock.price;

    if (L0 <= 0 || P0 <= 0 || buyLots <= 0) return null;

    const oldTotalCost = P0 * L0 * 100;
    const newBuyCost = P1 * buyLots * 100;
    const combinedTotalLots = L0 + buyLots;
    const combinedTotalCost = oldTotalCost + newBuyCost;
    const resultingAvgPrice = Math.round(combinedTotalCost / (combinedTotalLots * 100));
    const avgReduction = P0 - resultingAvgPrice;
    const reductionPercent = ((P0 - resultingAvgPrice) / P0) * 100;

    return {
      buyLots,
      newBuyCost,
      combinedTotalLots,
      resultingAvgPrice,
      avgReduction,
      reductionPercent,
    };
  };

  // 4. Kalkulator Rencana Strategi Beli Berdasarkan Budget
  const calculateBuyStrategy = () => {
    if (!stock || !stock.price || !evalResult) return null;
    const budget = parseThousand(budgetInput);
    if (budget <= 0) return null;

    if (tradeMode !== 'swing' && !stock.buyLimit) return null;
    const P0 = tradeMode === 'swing' ? stock.price : Math.min(stock.price, stock.buyLimit ?? stock.price);
    const valuationLevel = evalResult.level;
    const rationale = P0 < stock.price
      ? `Simulasi memakai batas beli ${formatRupiah(P0)}. Harga pasar saat ini masih di atas batas tersebut.`
      : `Simulasi memakai harga pasar ${formatRupiah(P0)} per saham.`;

    // Piramida (40% - 30% - 30%)
    const p1Price = P0;
    const p2Price = Math.round(P0 * 0.96); // dip -4%
    const p3Price = Math.round(P0 * 0.92); // dip -8%

    const p1Lots = Math.max(0, Math.floor((budget * 0.4) / (p1Price * 100)));
    const p2Lots = Math.max(0, Math.floor((budget * 0.3) / (p2Price * 100)));
    const p3Lots = Math.max(0, Math.floor((budget * 0.3) / (p3Price * 100)));

    const p1Cost = p1Lots * p1Price * 100;
    const p2Cost = p2Lots * p2Price * 100;
    const p3Cost = p3Lots * p3Price * 100;
    const pyramidTotalCost = p1Cost + p2Cost + p3Cost;
    const pyramidRemainingCash = Math.max(0, budget - pyramidTotalCost);
    const pyramidTotalLots = p1Lots + p2Lots + p3Lots;
    const pyramidBlendedAvg = pyramidTotalLots ? Math.round(pyramidTotalCost / (pyramidTotalLots * 100)) : 0;

    // DCA 3 Periode Sama Rata
    const dcaLotsPerStage = Math.max(0, Math.floor((budget / 3) / (P0 * 100)));
    const dcaTotalLots = dcaLotsPerStage * 3;
    const dcaTotalCost = dcaTotalLots * P0 * 100;
    const dcaRemainingCash = Math.max(0, budget - dcaTotalCost);

    // All-In / Lump Sum
    const lumpSumLots = Math.floor(budget / (P0 * 100));
    const lumpSumCost = lumpSumLots * P0 * 100;
    const lumpSumRemaining = budget - lumpSumCost;

    return {
      budget,
      valuationLevel,
      rationale,
      pyramid: {
        t1: { lots: p1Lots, price: p1Price, cost: p1Cost, pct: '40%' },
        t2: { lots: p2Lots, price: p2Price, cost: p2Cost, pct: '30%' },
        t3: { lots: p3Lots, price: p3Price, cost: p3Cost, pct: '30%' },
        totalLots: pyramidTotalLots,
        totalCost: pyramidTotalCost,
        remainingCash: pyramidRemainingCash,
        blendedAvg: pyramidBlendedAvg,
      },
      dca: {
        stages: 3,
        lotsPerStage: dcaLotsPerStage,
        costPerStage: dcaLotsPerStage * P0 * 100,
        totalLots: dcaTotalLots,
        totalCost: dcaTotalCost,
        remainingCash: dcaRemainingCash,
      },
      lumpSum: {
        lots: lumpSumLots,
        cost: lumpSumCost,
        remainingCash: lumpSumRemaining,
        isRisky: valuationLevel !== 'cheap',
      },
      entryPrice: P0,
      takeProfit: {
        tp1: { targetPrice: Math.round(stock.fairPrice ?? 0) },
        tp2: { targetPrice: Math.round(stock.high ?? 0) },
      },
      // TARGET PROFIT & STOP LOSS KHUSUS SWING TRADE (JANGKA PENDEK)
      swingTrade: {
        idealBuyPrice: stock.technicals?.idealBuyPrice || P0,
        tp1: {
          targetPrice: stock.technicals?.resistance ? stock.technicals.resistance : Math.round(P0 * 1.05), // +5% atau Resistance
          gainPercent: stock.technicals?.resistance
            ? Math.round(((stock.technicals.resistance - P0) / P0) * 1000) / 10
            : 5.0,
          label: 'TP 1 Swing: Resistance Terdekat',
          action: 'Amankan cuan 50% saat membentur resistance jangka pendek',
        },
        tp2: {
          targetPrice: Math.round(P0 * 1.10), // +10% target swing
          gainPercent: 10.0,
          label: 'TP 2 Swing: Momentum Breakout (+10%)',
          action: 'Kunci profit sisa 50% saat momentum swing maksimal',
        },
        sl: {
          slPrice: stock.technicals?.stopLoss
            ? stock.technicals.stopLoss
            : stock.technicals?.support
            ? Math.round(stock.technicals.support * 0.98)
            : Math.round(P0 * 0.95),
          lossPercent: stock.technicals?.riskPercent
            ? stock.technicals.riskPercent
            : stock.technicals?.support
            ? Math.round(Math.abs((P0 - Math.round(stock.technicals.support * 0.98)) / P0) * 1000) / 10
            : 5.0,
          label: 'Cut Loss Ketat (SL)',
          action: 'Disiplin cut loss jika breakdown support teknikal 20 hari',
        },
        rrRatio: (() => {
          const potGain = (stock.technicals?.resistance ? stock.technicals.resistance : P0 * 1.05) - P0;
          const slP = stock.technicals?.stopLoss || (stock.technicals?.support ? Math.round(stock.technicals.support * 0.98) : P0 * 0.95);
          const potLoss = P0 - slP;
          if (potLoss <= 0) return '1 : 2.5';
          const r = Math.round((potGain / potLoss) * 10) / 10;
          return `1 : ${r > 0 ? r : 2.0}`;
        })(),
      },
      // STOP LOSS STANDAR INVESTING
      stopLoss: {
        slPrice: Math.round(P0 * 0.92), // -8% batas risiko standar investing
        lossPercent: -8.0,
        action: 'Cut loss jika breakdown di bawah support / terjadi pemburukan fundamental drastis',
      }
    };
  };

  const divTargetResult = calculateDividendRequirement();
  const avgDownResult = calculateAvgDown();
  const simAvgResult = calculateSimulatedAvg();
  const strategyResult = calculateBuyStrategy();

  // Hitung Skor & Rating Saham Menyeluruh (Overall Stock Rating: 1 - 5 Bintang / 0 - 100 Skor Murni Tanpa Base 50)
  const calculateOverallRating = () => {
    if (!stock) return null;

    let score = 0; // Murni mulai dari 0 tanpa angka siluman / base 50
    const breakdown: { category: string; item: string; points: number; note: string }[] = [];

    if (tradeMode === 'swing') {
      // MODE SWING / TRADING (Maksimal 100 Poin Murni)
      // 1. Susunan MA (Bobot Maks: 30 poin)
      if (stock.technicals?.isBullishAlignment) {
        score += 30;
        breakdown.push({ category: 'Tren MA', item: 'Bullish Tangga (P > MA5 > 10 > 20)', points: 30, note: 'Formasi uptrend sempurna' });
      } else if (stock.technicals?.isGoldenCross) {
        score += 22;
        breakdown.push({ category: 'Tren MA', item: 'Golden Cross (MA5 > MA10)', points: 22, note: 'Sinyal awal akselerasi kenaikan' });
      } else if (stock.technicals?.ma5 && stock.price >= stock.technicals.ma5) {
        score += 15;
        breakdown.push({ category: 'Tren MA', item: 'Harga Bertahan di Atas MA5', points: 15, note: 'Menjaga momentum mingguan' });
      } else if (stock.technicals?.ma20 && stock.price >= stock.technicals.ma20) {
        score += 8;
        breakdown.push({ category: 'Tren MA', item: 'Harga di Atas MA20 Bulanan', points: 8, note: 'Di atas batas tren menengah' });
      } else {
        breakdown.push({ category: 'Tren MA', item: 'Downtrend di Bawah MA20', points: 0, note: 'Tren jangka pendek masih tertekan' });
      }

      // 2. Volume Spike / Minat Pasar (Bobot Maks: 25 poin)
      if (stock.technicals?.volSpike && stock.technicals.volSpike >= 2.0) {
        score += 25;
        breakdown.push({ category: 'Volume Transaksi', item: `Volume Spike Jumbo (${stock.technicals.volSpike}x)`, points: 25, note: 'Akumulasi transaksi masif dari rata-rata' });
      } else if (stock.technicals?.volSpike && stock.technicals.volSpike >= 1.5) {
        score += 20;
        breakdown.push({ category: 'Volume Transaksi', item: `Volume Breakout (${stock.technicals.volSpike}x)`, points: 20, note: 'Terjadi lonjakan volume signifikan' });
      } else if (stock.technicals?.volSpike && stock.technicals.volSpike >= 1.1) {
        score += 12;
        breakdown.push({ category: 'Volume Transaksi', item: `Volume Ramai (${stock.technicals.volSpike}x)`, points: 12, note: 'Aktivitas transaksi cukup hidup' });
      } else {
        breakdown.push({ category: 'Volume Transaksi', item: 'Volume Normal / Kering', points: 3, note: 'Minim dorongan minat beli baru' });
      }

      // 3. Momentum RSI (Bobot Maks: 25 poin)
      if (stock.technicals?.rsi) {
        if (stock.technicals.rsi <= 35) {
          score += 25;
          breakdown.push({ category: 'Indikator RSI', item: `RSI Oversold (${stock.technicals.rsi})`, points: 25, note: 'Jenuh jual, potensi pantulan teknikal tinggi' });
        } else if (stock.technicals.rsi >= 45 && stock.technicals.rsi <= 65) {
          score += 18;
          breakdown.push({ category: 'Indikator RSI', item: `RSI Sehat (${stock.technicals.rsi})`, points: 18, note: 'Momentum ekspansi stabil belum overbought' });
        } else if (stock.technicals.rsi < 45 && stock.technicals.rsi > 35) {
          score += 10;
          breakdown.push({ category: 'Indikator RSI', item: `RSI Lemah (${stock.technicals.rsi})`, points: 10, note: 'Tekanan jual masih terasa' });
        } else if (stock.technicals.rsi >= 75) {
          score -= 10;
          breakdown.push({ category: 'Indikator RSI', item: `RSI Sangat Panas (${stock.technicals.rsi})`, points: -10, note: 'Rawan profit taking sewaktu-waktu' });
        }
      }

      // 4. Kenaikan Harga & Sentimen Hari Ini (Bobot Maks: 20 poin - Anti-FOMO)
      if (stock.changePercent > 10.0) {
        score += 2;
        breakdown.push({ 
          category: 'Kenaikan Harian', 
          item: `Overheat / Rawan Guyur (+${stock.changePercent.toFixed(1)}%)`, 
          points: 2, 
          note: 'Sudah terbang tinggi (> +10%), risiko FOMO & terbanting profit taking sangat besar!' 
        });
      } else if (stock.changePercent >= 2.0 && stock.changePercent <= 7.5) {
        score += 20;
        breakdown.push({ 
          category: 'Kenaikan Harian', 
          item: `Breakout Manis (+${stock.changePercent.toFixed(1)}%)`, 
          points: 20, 
          note: 'Momentum ideal di awal kenaikan, belum terlalu jauh dari harga pembukaan' 
        });
      } else if (stock.changePercent > 7.5 && stock.changePercent <= 10.0) {
        score += 12;
        breakdown.push({ 
          category: 'Kenaikan Harian', 
          item: `Rally Lanjutan (+${stock.changePercent.toFixed(1)}%)`, 
          points: 12, 
          note: 'Kenaikan mulai tinggi, wajib pasang trailing/stop loss ketat' 
        });
      } else if (stock.changePercent > 0) {
        score += 10;
        breakdown.push({ 
          category: 'Kenaikan Harian', 
          item: `Naik Positif (+${stock.changePercent.toFixed(1)}%)`, 
          points: 10, 
          note: 'Sentimen pasar hari ini hijau dan aman dari overheat' 
        });
      } else if (stock.changePercent === 0) {
        score += 4;
        breakdown.push({ category: 'Kenaikan Harian', item: 'Harga Sideways (0.0%)', points: 4, note: 'Konsolidasi tanpa perubahan signifikan' });
      } else if (stock.changePercent < -3) {
        score -= 8;
        breakdown.push({ category: 'Kenaikan Harian', item: `Koreksi Tajam (${stock.changePercent.toFixed(1)}%)`, points: -8, note: 'Tekanan jual harian cukup deras' });
      }
    } else {
      // MODE INVESTASI FUNDAMENTAL (Maksimal 100 Poin Murni Blak-blakan)
      // 1. Margin of Safety / Diskon Harga Wajar (Bobot Maks: 30 poin)
      const mos = evalResult?.marginOfSafety;
      if (mos == null) {
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: 'Tidak tersedia', points: 0, note: 'Nilai wajar tidak tersedia' });
      } else if (mos >= 30) {
        score += 30;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Diskon (+${mos.toFixed(1)}%)`, points: 30, note: 'Harga jauh di bawah estimasi nilai wajar' });
      } else if (mos >= 15) {
        score += 22;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Diskon Bagus (+${mos.toFixed(1)}%)`, points: 22, note: 'Memiliki bantalan risiko diskon yang menarik' });
      } else if (mos >= 0) {
        score += 12;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Harga Wajar (+${mos.toFixed(1)}%)`, points: 12, note: 'Harga mendekati estimasi nilai wajar' });
      } else if (mos < -25) {
        score -= 20;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Sangat Overvalued (${mos.toFixed(1)}%)`, points: -20, note: 'Harga terlalu tinggi di atas batas wajar' });
      } else if (mos < -10) {
        score -= 10;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Kemahalan (${mos.toFixed(1)}%)`, points: -10, note: 'Minim ruang diskon fundamental' });
      } else {
        score += 4;
        breakdown.push({ category: 'Diskon Valuasi (MoS)', item: `Sedikit Premium (${mos.toFixed(1)}%)`, points: 4, note: 'Mendekati batas atas harga wajar' });
      }

      // 2. Diskon & Kewajaran Nilai Buku PBV (Bobot Maks: 20 poin)
      const currentPBV = stock.pbv.current;
      if (currentPBV !== null && currentPBV > 0) {
        if (currentPBV <= 0.6) {
          score += 20;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV Sangat Murah (${currentPBV.toFixed(2)}x)`, points: 20, note: 'Diskon besar di bawah total modal/aset bersih' });
        } else if (currentPBV <= 1.0) {
          score += 16;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV di Bawah Nilai Buku (${currentPBV.toFixed(2)}x)`, points: 16, note: 'Harga lebih murah dari modal ekuitas per lembar' });
        } else if (currentPBV <= 1.8) {
          score += 10;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV Wajar Sehat (${currentPBV.toFixed(2)}x)`, points: 10, note: 'Valuasi aset masuk akal untuk emiten sehat' });
        } else if (currentPBV <= 3.5) {
          score += 4;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV Moderat (${currentPBV.toFixed(2)}x)`, points: 4, note: 'Premi nilai buku tergolong standar industri' });
        } else if (currentPBV > 8.0) {
          score -= 15;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV Sangat Mahal (${currentPBV.toFixed(2)}x)`, points: -15, note: 'Premi aset ekstrim, risiko koreksi jika laba melambat' });
        } else if (currentPBV > 4.5) {
          score -= 8;
          breakdown.push({ category: 'Rasio Nilai Buku (PBV)', item: `PBV Cenderung Tinggi (${currentPBV.toFixed(2)}x)`, points: -8, note: 'Harga jauh di atas nilai buku riil perusahaan' });
        }
      }

      // 3. Imbal Hasil Dividen Riil (Bobot Maks: 20 poin)
      const y = stock.dividend.yieldPercent ?? 0;
      if (y >= 7.0) {
        score += 20;
        breakdown.push({ category: 'Dividen Kas', item: `Yield Sangat Tinggi (${y.toFixed(1)}%)`, points: 20, note: 'Berdasarkan dividen tahunan dan harga pasar' });
      } else if (y >= 4.5) {
        score += 15;
        breakdown.push({ category: 'Dividen Kas', item: `Yield Menarik (${y.toFixed(1)}%)`, points: 15, note: 'Arus kas dividen tahunan sehat dan kompetitif' });
      } else if (y >= 2.0) {
        score += 8;
        breakdown.push({ category: 'Dividen Kas', item: `Dividen Rutin (${y.toFixed(1)}%)`, points: 8, note: 'Rutin membagikan dividen tunai kepada investor' });
      } else {
        breakdown.push({ category: 'Dividen Kas', item: 'Dividen Kecil / Nihil (0%)', points: 0, note: 'Tidak membagikan dividen signifikan tahun ini' });
      }

      // 4. Kualitas Laba & Efisiensi ROE (Bobot Maks: 15 poin)
      const roe = stock.health?.roe ?? 0;
      if (roe >= 18) {
        score += 15;
        breakdown.push({ category: 'Efisiensi Modal (ROE)', item: `ROE Prima (${roe}%)`, points: 15, note: 'Pencetak laba unggul atas modal sendiri' });
      } else if (roe >= 10) {
        score += 10;
        breakdown.push({ category: 'Efisiensi Modal (ROE)', item: `ROE Sehat (${roe}%)`, points: 10, note: 'Tingkat pengembalian laba cukup solid' });
      } else if (roe >= 4) {
        score += 4;
        breakdown.push({ category: 'Efisiensi Modal (ROE)', item: `ROE Rendah (${roe}%)`, points: 4, note: 'Efisiensi laba modal tergolong minim' });
      } else {
        score -= 8;
        breakdown.push({ category: 'Efisiensi Modal (ROE)', item: `Laba Anjlok / Merugi (${roe}%)`, points: -8, note: 'Kinerja laba operasional memburuk' });
      }

      // 5. Kesehatan Neraca & Utang DER (Bobot Maks: 15 poin)
      const der = stock.health?.der ?? 0;
      if (stock.health?.isBank) {
        score += 12;
        breakdown.push({ category: 'Stabilitas Utang (DER)', item: 'Perbankan', points: 12, note: 'DER bank dinilai terpisah dari sektor lain' });
      } else if (der !== null && der <= 0.6) {
        score += 15;
        breakdown.push({ category: 'Stabilitas Utang (DER)', item: `Utang Sangat Rendah (${der}x)`, points: 15, note: 'Neraca sangat sehat dan aman dari risiko suku bunga' });
      } else if (der !== null && der <= 1.2) {
        score += 10;
        breakdown.push({ category: 'Stabilitas Utang (DER)', item: `Utang Terkendali (${der}x)`, points: 10, note: 'Rasio utang terhadap modal dalam batas wajar' });
      } else if (der !== null && der <= 2.0) {
        score += 4;
        breakdown.push({ category: 'Stabilitas Utang (DER)', item: `Utang Moderat (${der}x)`, points: 4, note: 'Beban liabilitas mulai perlu diperhatikan' });
      } else if (der !== null && der > 2.0) {
        score -= 10;
        breakdown.push({ category: 'Stabilitas Utang (DER)', item: `Utang Terlalu Tinggi (${der}x)`, points: -10, note: 'Beban bunga utang berisiko menekan laba bersih' });
      }
    }

    return { score: Math.max(0, Math.min(100, score)), breakdown };
  };

  const overallRating = calculateOverallRating();

  return (
    <div className="dashboard">
      <header className="market-head">
        <div className="shell">
          <div className="topline">
            <a href="#search" className="brand" aria-label="IDX Valuation">
              <svg width="33" height="32" viewBox="0 0 33 32" aria-hidden="true">
                <path fill="#4A60FF" d="M0 29 8 12h7L7 29zm10 0L22 3h7L17 29z"/>
                <path fill="white" d="m21 29 7-15 4 8-3 7z"/>
              </svg>
              IDX Valuation
            </a>
            <nav aria-label="Navigasi analisis">
              {stock && <a href="#analysis">Ringkasan</a>}
              {stock && <a href="#quarterly">Laporan kuartal</a>}
              {stock && <a href="#dividends">Dividen</a>}
              <a href="#tools">Rencana beli</a>
              <a href="#market-list">Daftar saham</a>
            </nav>
            {ihsg && <div className="index-quote">IHSG {ihsg.price?.toLocaleString('id-ID')}
              <span className={ihsg.changePercent < 0 ? 'text-negative' : 'text-positive'}>{ihsg.changePercent >= 0 ? '+' : ''}{ihsg.changePercent.toFixed(2)}%</span>
            </div>}
          </div>
          <div id="search" className="search-stage">
            <div className="wave" aria-hidden="true">
              <svg viewBox="0 0 820 320" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="ribbon">
                    <stop stopColor="#2c40ff" stopOpacity="0"/>
                    <stop offset=".38" stopColor="#2c40ff"/>
                    <stop offset=".66" stopColor="#9ebaff"/>
                    <stop offset=".87" stopColor="#344aff"/>
                    <stop offset="1" stopColor="#2c40ff" stopOpacity="0"/>
                  </linearGradient>
                </defs>
                {Array.from({length: 68}, (_, i) => (
                  <path key={i} fill="none" stroke="url(#ribbon)" strokeWidth=".95" opacity={0.92 - i / 100}
                    d={['M 0',220+i*1.4,'C 240',300-i*4,310,65+i*4,460,137+i*1.65,'S 631',-100+i*3.7,820,96+i*2.9].join(' ')} />
                ))}
              </svg>
            </div>
            <div className="mode" role="group" aria-label="Mode analisis">
              <button aria-pressed={tradeMode === 'invest'} onClick={() => handleTradeModeChange('invest')}>Investasi</button>
              <button aria-pressed={tradeMode === 'swing'} onClick={() => handleTradeModeChange('swing')}>Swing trade</button>
            </div>
            <h1>{tradeMode === 'invest' ? 'Valuasi saham' : 'Momentum saham'}<span>.</span></h1>
            <form onSubmit={handleSearch} role="search">
              <Search size={19} aria-hidden="true" />
              <input aria-label="Kode saham" placeholder="Cari kode saham" value={tickerInput} autoComplete="off" spellCheck={false}
                onChange={e => setTickerInput(e.target.value.toUpperCase())} />
              <button disabled={loading || !tickerInput.trim()}>
                {loading ? <Loader2 className="animate-spin" size={17}/> : <>Analisis <ArrowUpRight size={17}/></>}
              </button>
            </form>
          </div>
          <div className="presets" role="group" aria-label="Pilih saham">
            {(tradeMode === 'swing'
              ? ['GOTO', 'BRIS', 'MEDC', 'ANTM', 'TINS', 'PTRO', 'CUAN', 'BREN', 'PANI', 'WIFI', 'BUMI', 'ENRG']
              : ['BBRI', 'BBCA', 'BMRI', 'BBNI', 'ASII', 'TLKM', 'PTBA', 'ITMG', 'ADRO', 'ICBP', 'UNVR', 'KLBF']
            ).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTickerInput(t);
                  fetchStock(t);
                }}
                className="shrink-0 whitespace-nowrap" aria-pressed={stock?.ticker === t} disabled={loading}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="shell space-y-4">

        {/* Error Alert */}
        {error && (
          <div role="alert" className="p-4 rounded-lg bg-negative-soft border border-negative-line text-negative text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TOP PROGRESS BAR LOADING ANIMATION */}
        {loading && (
          <div className="w-full h-1 bg-line rounded-full overflow-hidden shadow-inner">
            <div className="h-full bg-gradient-to-r from-accent via-accent to-positive animate-[indeterminate_1.5s_infinite_linear] origin-left w-full" />
          </div>
        )}

        <div className="bento" aria-busy={loading}>
            {loading && !stock && (
              <div className="bg-surface rounded-lg border border-line p-8 shadow-sm space-y-6 animate-pulse">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-lg bg-line" />
                  <div className="space-y-2 flex-1">
                    <div className="h-5 bg-line rounded w-1/4" />
                    <div className="h-4 bg-inset rounded w-1/2" />
                  </div>
                  <div className="h-10 bg-line rounded-lg w-28" />
                </div>
                <div className="h-28 bg-inset rounded-lg" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-20 bg-inset rounded-lg" />
                  ))}
                </div>
                <div className="py-6 flex flex-col items-center justify-center gap-2 text-muted">
                  <Loader2 className="w-6 h-6 animate-spin text-accent" />
                  <p className="text-xs font-semibold text-plain">Mengambil data valuasi & historis dari BEI / Yahoo Finance...</p>
                </div>
              </div>
            )}

            {stock && evalResult && (
            <>
                <section id="analysis" className="snapshot">
                  <div className="issuer">
                      <div className="issuer-logo w-12 h-12 rounded-lg bg-white border border-line p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                    {missingLogo === stock.ticker ? (
                      <span className="font-mono text-xs">{stock.ticker.slice(0, 2)}</span>
                    ) : (
                      <Image key={stock.ticker} unoptimized width={40} height={40} alt=""
                        src={stock.logoUrl || `https://assets.stockbit.com/logos/companies/${stock.ticker}.png`}
                        className="w-full h-full object-contain"
                        onError={() => setMissingLogo(stock.ticker)}
                      />
                    )}
                      </div>
                    <div className="min-w-0">
                      <h2>{stock.ticker}</h2>
                      <p>{stock.name}</p>
                    </div>
                    <div className="quote">
                      <strong>{formatRupiah(stock.price)}</strong>
                        <span
                          className={`inline-flex items-center text-xs font-semibold ${
                            stock.changePercent >= 0 ? 'text-positive' : 'text-negative'
                          }`}
                        >
                          {stock.changePercent >= 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />
                          )}
                          {stock.changePercent >= 0 ? '+' : ''}
                          {stock.changePercent.toFixed(2)}%
                        </span>
                    </div>
                  </div>
                  <div className="issuer-meta">{[stock.sector, stock.industry, stock.marketCapFormatted && 'Kapitalisasi ' + stock.marketCapFormatted].filter(Boolean).join('  /  ')}</div>
                  <dl className="metrics">
                    <div><dt>Nilai wajar</dt><dd>{formatRupiah(stock.fairPrice)}</dd></div>
                    <div><dt>Batas beli</dt><dd>{formatRupiah(stock.buyLimit)}</dd></div>
                    <div><dt>Diskon harga</dt><dd className={(stock.marginOfSafety ?? 0) < 0 ? 'text-negative' : 'text-positive'}>
                      {stock.marginOfSafety === null ? '–' : stock.marginOfSafety.toLocaleString('id-ID') + '%'}
                    </dd></div>
                  </dl>
                  <p className="verdict">{evalResult.explanation}{' '}
                    {stock.buyLimit !== null && (stock.price <= stock.buyLimit
                      ? 'Harga saat ini sudah memenuhi batas diskon 15%.'
                      : 'Untuk mencapai diskon 15%, harga perlu turun ' + formatRupiah(stock.price - stock.buyLimit) + ' per saham.')}
                  </p>
                  <div className="insights">
                    {stock.fairPrice !== null && (
                      <button aria-expanded={expanded === 'formula'} onClick={() => setExpanded(expanded === 'formula' ? null : 'formula')}>
                        Cara menghitung nilai wajar <ChevronDown size={16}/>
                      </button>
                    )}
                    {overallRating && (
                      <button aria-expanded={expanded === 'score'} onClick={() => setExpanded(expanded === 'score' ? null : 'score')}>
                        {tradeMode === 'invest' ? 'Skor investasi' : 'Skor momentum'}
                        <span>{overallRating.score} / 100</span><ChevronDown size={16}/>
                      </button>
                    )}
                  </div>
                </section>

                <div className="price-view">
                <StockPriceChart
                  ticker={stock.ticker}
                  currentPrice={stock.price}
                  fairPrice={evalResult.fairPrice && Math.round(evalResult.fairPrice)}
                  support={stock.technicals?.support}
                  resistance={stock.technicals?.resistance}
                  ma20={stock.technicals?.ma20}
                  data={stock.chartHistory || []}
                />
                </div>
                {expanded === 'score' && overallRating && (
                  <section className="tile full score-detail">
                    <h3>Rincian skor {stock.ticker}</h3>
                    <p className="hint">Setiap faktor menambah atau mengurangi poin. Skor akhir dibatasi antara 0 dan 100.</p>
                        <div className="grid gap-2 md:grid-cols-2">
                          {overallRating.breakdown.map((b, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between p-2 rounded-lg bg-surface border border-line/80 text-xs gap-2"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-muted text-xs uppercase tracking-wide">
                                    [{b.category}]
                                  </span>
                                  <strong className="text-white">{b.item}</strong>
                                </div>
                                <span className="text-xs text-muted block">{b.note}</span>
                              </div>
                              <span
                                className={`font-mono font-semibold text-xs px-2 py-0.5 rounded border shrink-0 ${
                                  b.points > 0
                                    ? 'bg-positive-soft text-positive border-positive-line'
                                    : b.points < 0
                                    ? 'bg-negative-soft text-negative border-negative-line'
                                    : 'bg-inset text-muted border-line'
                                }`}
                              >
                                {b.points > 0 ? `+${b.points}` : b.points} poin
                              </span>
                            </div>
                          ))}
                        </div>
                  </section>
                )}
                {expanded === 'formula' && stock.fairPrice !== null && (
                  <section className="tile full formula-detail space-y-3 text-sm text-plain">
                    <h3>Asumsi nilai wajar</h3>
                      <p>Model memakai EPS 12 bulan terakhir sebagai perkiraan laba tahun depan.
                        Asumsi imbal hasil 12% berlaku untuk semua emiten.</p>
                      <p>Jika EPS dibagi nilai buku per saham melebihi 12% dan ekuitas positif,
                        model mengasumsikan pertumbuhan 4% per tahun dan menyisihkan 4% nilai buku untuk reinvestasi.
                        Untuk kondisi lain, pertumbuhan diasumsikan nol.</p>
                      <p className="font-mono">
                        Nilai wajar = ({stock.eps?.toLocaleString('id-ID')} − {((stock.growth ?? 0) * 100)}% × {(stock.bvps ?? 0).toLocaleString('id-ID')}) ÷ (12% − {(stock.growth ?? 0) * 100}%) = {formatRupiah(stock.fairPrice)}
                      </p>
                      <div className="grid grid-cols-3 gap-2 border-y border-line py-3 tabular-nums">
                        {[[10, stock.high], [12, stock.fairPrice], [14, stock.low]].map(([rate, value]) => (
                          <div key={rate}>Imbal hasil {rate}%<strong className="block">{formatRupiah(value)}</strong></div>
                        ))}
                      </div>
                      <p>Batas beli = 85% nilai wajar, dibulatkan ke bawah ke rupiah penuh.
                        Diskon = (1 − harga pasar ÷ nilai wajar) × 100%.</p>
                  </section>
                )}

                <section className="tile ratio">
                  <h3>Harga terhadap laba (PER)</h3>
                  <strong>{figure(stock.per.current, '×')}</strong>
                  <p>{stock.per.current === null
                    ? 'PER memerlukan laba per saham yang positif.'
                    : 'Harga satu saham setara dengan ' + figure(stock.per.current) + ' kali laba per saham selama 12 bulan terakhir.'}</p>
                  <footer>Laba per saham (EPS) <span>{stock.eps === null ? '–' : 'Rp ' + figure(stock.eps)}</span></footer>
                </section>
                <section className="tile ratio">
                  <h3>Harga terhadap nilai buku (PBV)</h3>
                  <strong>{figure(stock.pbv.current, '×')}</strong>
                  <p>{stock.pbv.current === null
                    ? 'PBV memerlukan nilai buku per saham yang positif.'
                    : 'Untuk setiap Rp1 ekuitas perusahaan, pasar membayar Rp' + figure(stock.pbv.current) + '.'}</p>
                  <footer>Nilai buku per saham <span>{formatRupiah(stock.bvps)}</span></footer>
                </section>
                <section className="tile ratio">
                  <h3>Imbal hasil dividen</h3>
                  <strong>{figure(stock.dividend.yieldPercent, '%')}</strong>
                  <p>Perbandingan dividen tahunan dengan harga saham saat ini. Jumlah pembayaran berikutnya bisa berubah.</p>
                  <footer>Dividen per saham <a href="#dividends">{formatRupiah(stock.dividend.annualRate)} <ArrowUpRight size={14}/></a></footer>
                </section>

                <QuarterlyReport key={stock.ticker} ticker={stock.ticker} />
                {stock.health && (() => {
                  const h = stock.health;
                  let score = 0;

                  // 1. ROE (Maksimal 30 poin)
                  if (h.roe !== null) {
                    if (h.roe >= 15) {
                      score += 30;
                    } else if (h.roe >= 10) {
                      score += 22;
                    } else if (h.roe >= 5) {
                      score += 14;
                    } else {
                      score += 5;
                    }
                  } else {
                    score += 15;
                  }

                  // 2. DER / Utang (Maksimal 30 poin)
                  if (h.isBank) {
                    score += 25; // Bank wajar leverage tinggi
                  } else if (h.der !== null) {
                    if (h.der <= 0.8) {
                      score += 30;
                    } else if (h.der <= 1.5) {
                      score += 22;
                    } else if (h.der <= 2.2) {
                      score += 12;
                    } else {
                      score += 4;
                    }
                  } else {
                    score += 18;
                  }

                  // 3. Net Margin (Maksimal 20 poin)
                  if (h.profitMargin !== null) {
                    if (h.profitMargin >= 15) {
                      score += 20;
                    } else if (h.profitMargin >= 8) {
                      score += 15;
                    } else if (h.profitMargin >= 2) {
                      score += 10;
                    } else {
                      score += 2;
                    }
                  } else {
                    score += 10;
                  }

                  // 4. Pertumbuhan Laba / Revenue YoY (Maksimal 20 poin)
                  const growth = h.earningsGrowth !== null ? h.earningsGrowth : h.revenueGrowth;
                  if (growth !== null) {
                    if (growth >= 10) {
                      score += 20;
                    } else if (growth >= 0) {
                      score += 14;
                    } else if (growth >= -15) {
                      score += 8;
                    } else {
                      score += 2;
                    }
                  } else {
                    score += 10;
                  }

                  // Tentukan Badge & Status
                  let badgeText = 'Fundamental Sehat';
                  let badgeBg = 'bg-positive-soft text-positive border-positive-line';
                  if (score < 45 || (h.roe !== null && h.roe < 3 && h.der !== null && h.der > 2.0)) {
                    badgeText = 'Waspada Risiko';
                    badgeBg = 'bg-negative-soft text-negative border-negative-line';
                  } else if (score < 68) {
                    badgeText = 'Cukup Solid';
                    badgeBg = 'bg-warning-soft text-warning border-warning-line';
                  }

                  return (
                    <section className="tile diagnostics">
                      <div className="tile-heading">
                        <h3>Kesehatan keuangan</h3>
                        <span className={badgeBg}>{badgeText} · {score}/100</span>
                      </div>
                      <dl>
                        <Indicator label="Imbal hasil ekuitas (ROE)" value={figure(h.roe, '%')}>
                          Laba bersih dibandingkan dengan modal pemegang saham.
                        </Indicator>
                        <Indicator label="Utang terhadap ekuitas (DER)" value={h.isBank ? 'Tidak dinilai' : figure(h.der, '×')}>
                          {h.isBank ? 'Untuk sektor keuangan, model memakai bobot tetap karena struktur pendanaannya berbeda.' : 'Jumlah utang untuk setiap Rp1 modal pemegang saham.'}
                        </Indicator>
                        <Indicator label="Margin laba bersih" value={figure(h.profitMargin, '%')}>
                          Persentase pendapatan yang tersisa sebagai laba setelah semua biaya dan pajak.
                        </Indicator>
                        <Indicator label={h.earningsGrowth !== null ? 'Pertumbuhan laba' : 'Pertumbuhan pendapatan'} value={figure(growth, '%')}>
                          Perubahan dibandingkan dengan periode yang sama tahun lalu.
                        </Indicator>
                      </dl>
                    </section>
                  );
                })()}
                {stock.technicals && (
                  <section className="tile diagnostics">
                    <div className="tile-heading">
                      <h3>Pergerakan harga dan volume</h3>
                      <span className="text-plain bg-inset">{stock.technicals.trend === 'uptrend' ? 'Tren naik' : stock.technicals.trend === 'downtrend' ? 'Tren turun' : 'Tren mendatar'}</span>
                    </div>
                    <dl>
                      <Indicator label="Momentum (RSI 14)" value={figure(stock.technicals.rsi)}>
                        Skala 0–100. Di atas 70, kenaikan mendominasi 14 sesi terakhir. Di bawah 30, penurunan mendominasi.
                      </Indicator>
                      <Indicator label="Volume relatif" value={figure(stock.technicals.volSpike, '×')}>
                        Volume transaksi terakhir dibandingkan dengan rata-rata 20 sesi. Angka 2× berarti dua kali lipat.
                      </Indicator>
                      <Indicator label="Rata-rata harga penutupan" value={formatRupiah(stock.technicals.ma20)}>
                        Rata-rata 20 sesi. Untuk 5 sesi, {formatRupiah(stock.technicals.ma5)}. Untuk 10 sesi, {formatRupiah(stock.technicals.ma10)}.
                      </Indicator>
                      <Indicator label="Rentang 20 sesi" value={formatRupiah(stock.technicals.support) + ' – ' + formatRupiah(stock.technicals.resistance)}>
                        Harga terendah dan tertinggi yang dipakai grafik sebagai acuan support dan resistance.
                      </Indicator>
                    </dl>
                  </section>
                )}
                <section id="dividends" className="tile half dividend-target">
                  <h3>Riwayat dividen</h3>
                  <p className="hint">{stock.dividend.history?.length ? 'Pembeli pada cum date masih berhak atas dividen. Pembeli mulai ex date tidak menerima dividen periode itu.' : 'Belum ada pembayaran dividen yang tercatat.'}</p>
                  {stock.dividend.payoutFrequencyText && <p className="hint">Frekuensi historis {stock.dividend.payoutFrequencyText.toLowerCase()}.</p>}
                  {stock.dividend.history && stock.dividend.history.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-line text-muted font-semibold bg-inset/70">
                            <th className="py-2 px-2.5">Ex date</th>
                            <th className="py-2 px-2.5 text-right">Harga cum date</th>
                            <th className="py-2 px-2.5 text-right">Dividen per saham</th>
                            <th className="py-2 px-2.5 text-right">Imbal hasil</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line text-plain">
                          {stock.dividend.history.slice(0, 5).map((item: DividendPayment, idx: number) => (
                            <tr key={idx} className="hover:bg-inset/80">
                              <td data-title="Ex date" className="py-2 px-2.5 font-medium text-white">{formatDate(item.date)}</td>
                              <td data-title="Harga cum date" className="py-2 px-2.5 text-right font-mono font-semibold text-plain">
                                {item.cumPrice ? formatRupiah(item.cumPrice) : '-'}
                              </td>
                              <td data-title="Dividen per saham" className="py-2 px-2.5 text-right font-mono font-semibold text-positive text-xs">
                                Rp {item.amount.toLocaleString('id-ID')}
                              </td>
                              <td data-title="Imbal hasil" className="py-2 px-2.5 text-right font-mono text-plain">
                                {item.yieldOnCum ? (
                                  <span className="font-semibold text-positive bg-positive-soft px-1.5 py-0.5 rounded border border-positive-line">
                                    {item.yieldOnCum.toFixed(1)}%
                                  </span>
                                ) : (
                                  '-'
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <section className="tile half dividend-target">
                  <h3>Target dividen tahunan</h3>
                  <p className="hint">Hitung jumlah lot dan modal pada harga sekarang jika dividen per saham tetap sama.</p>
                    {stock.dividend.annualRate && stock.dividend.annualRate > 0 ? (
                      <div className="p-3.5 rounded-lg bg-inset border border-line space-y-3 text-xs">
                        <div>
                          <label className="text-xs font-semibold text-plain block mb-1">
                            Target per tahun (Rp)
                          </label>
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <span className="absolute left-2.5 top-2 font-mono font-semibold text-muted text-xs">Rp</span>
                        <input inputMode="numeric" aria-label="Target dividen tahunan"
                                type="text"
                                value={targetDivInput}
                                onChange={(e) => setTargetDivInput(formatThousand(e.target.value))}
                                placeholder="10.000.000"
                                className="w-full bg-surface border border-line rounded-lg pl-8 pr-2.5 py-1.5 text-xs font-semibold font-mono text-white outline-none focus:border-line"
                              />
                            </div>
                            <div className="flex gap-1">
                              {[5000000, 10000000, 25000000].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => setTargetDivInput(formatThousand(amt))}
                                  className="px-2 py-1.5 rounded bg-surface hover:bg-inset border border-line text-plain font-medium text-xs cursor-pointer"
                                >
                                  {amt / 1000000} Jt
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {divTargetResult && (
                          <div className="p-3 rounded-lg bg-positive-soft/70 border border-positive-line/80 space-y-2 text-xs">
                            <div className="flex justify-between items-center">
                              <span className="text-plain">Jumlah lot</span>
                              <span className="font-semibold text-positive font-mono text-xs">
                                {divTargetResult.requiredLots.toLocaleString('id-ID')} Lot ({divTargetResult.requiredShares.toLocaleString('id-ID')} lembar)
                              </span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-plain">Modal pembelian</span>
                              <span className="font-semibold text-white font-mono text-xs">
                                {formatRupiah(divTargetResult.totalCapitalNeeded)}
                              </span>
                            </div>
                            <div className="pt-1 border-t border-positive-line/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="text-xs text-muted">
                                Estimasi dividen tahunan Rp {divTargetResult.divPerShare.toLocaleString('id-ID')} per saham pada harga {formatRupiah(stock.price)}.
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setBudgetInput(formatThousand(divTargetResult.totalCapitalNeeded));
                                  setHasPosition(false);
                                  document.getElementById('tools')?.scrollIntoView();

                                }}
                                className="px-2.5 py-1 rounded bg-primary hover:bg-primary text-white font-semibold text-xs flex items-center justify-center gap-1 shadow-sm transition cursor-pointer self-end sm:self-auto"
                              >
                                <Compass className="w-3 h-3" />
                                <span>Gunakan sebagai anggaran</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-inset border border-line text-xs text-muted">
                        Simulasi belum tersedia karena tidak ada data dividen tahunan untuk {stock.ticker}.
                      </div>
                    )}
                </section>
            </>
          )}
          <section id="tools" className="tile half space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <h3>Simulasi pembelian</h3>
                <span className="font-mono text-xs text-muted">{stock?.ticker} {formatRupiah(stock?.price)}</span>
              </div>
              <p className="hint">Masukkan anggaran untuk melihat jumlah lot yang bisa dibeli. Jika sudah memiliki saham, hitung perubahan harga rata-rata setelah pembelian tambahan.</p>
                {/* PILIHAN: SUDAH PUNYA BARANG ATAU BELUM? */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white block">
                    Kepemilikan saham
                  </label>
                  <div className="grid grid-cols-2 p-1 bg-inset rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setHasPosition(false)}
                      className={`py-2 rounded-md transition text-center cursor-pointer flex items-center justify-center gap-1.5 ${
                        !hasPosition
                          ? 'bg-surface text-accent shadow-sm'
                          : 'text-muted hover:text-white'
                      }`}
                    >
                      <span>Belum punya</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHasPosition(true)}
                      className={`py-2 rounded-md transition text-center cursor-pointer flex items-center justify-center gap-1.5 ${
                        hasPosition
                          ? 'bg-surface text-accent shadow-sm'
                          : 'text-muted hover:text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Sudah punya</span>
                    </button>
                  </div>
                </div>

                {/* KONDISI 1: BELUM PUNYA BARANG (STRATEGI ENTRY DARI BUDGET) */}
                {!hasPosition && (
                  <div className="space-y-3.5">
                    {/* Input Budget Modal */}
                    <div className="space-y-2 text-xs">
                      <label className="font-semibold text-plain block">
                        Anggaran pembelian {stock?.ticker}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2 font-mono font-semibold text-muted">Rp</span>
                        <input inputMode="numeric" aria-label="Anggaran pembelian"
                          type="text"
                          value={budgetInput}
                          onChange={(e) => setBudgetInput(formatThousand(e.target.value))}
                          placeholder="Contoh: 10.000.000"
                          className="w-full bg-inset border border-line rounded-lg pl-10 pr-3 py-1.5 text-white font-semibold font-mono outline-none focus:border-line text-sm"
                        />
                      </div>

                      {/* Quick Chips & Kolaborasi Dividen */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <div className="flex flex-wrap gap-1.5">
                          {[5000000, 10000000, 25000000, 50000000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setBudgetInput(formatThousand(amt))}
                              className="px-2 py-0.5 rounded bg-inset hover:bg-line text-plain font-medium text-xs cursor-pointer"
                            >
                              Rp {amt / 1000000} Juta
                            </button>
                          ))}
                        </div>

                        {stock?.dividend?.annualRate && strategyResult && (
                          <span className="text-xs text-positive font-medium bg-positive-soft px-2 py-0.5 rounded border border-positive-line">
                            Estimasi dividen {formatRupiah((strategyMode === 'pyramid' ? strategyResult.pyramid.totalLots : strategyMode === 'dca' ? strategyResult.dca.totalLots : strategyResult.lumpSum.lots) * (stock.dividend.annualRate * 100))}/thn
                          </span>
                        )}
                      </div>
                    </div>

                    {tradeMode !== 'swing' && stock && !stock.buyLimit && (
                      <p className="text-xs text-plain">Batas beli belum dapat dihitung dari laba emiten ini.</p>
                    )}
                    {strategyResult && (
                      <div className="space-y-3.5 text-xs">
                        {/* Saran All-In vs Cicil */}
                        <div className={`p-3 rounded-lg border space-y-1 ${
                          strategyResult.valuationLevel === 'cheap'
                            ? 'bg-positive-soft/50 border-positive-line text-positive'
                            : strategyResult.valuationLevel === 'expensive'
                            ? 'bg-negative-soft/50 border-negative-line text-negative'
                            : 'bg-warning-soft/50 border-warning-line text-warning'
                        }`}>
                          <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wider">
                            {strategyResult.valuationLevel === 'cheap' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-positive" />
                            ) : strategyResult.valuationLevel === 'expensive' ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-negative" />
                            ) : (
                              <Info className="w-3.5 h-3.5 text-warning" />
                            )}
                            <span>Dasar simulasi</span>
                          </div>
                          <p className="leading-relaxed text-xs">
                            {strategyResult.rationale}
                          </p>
                        </div>

                        {/* Selector Strategi */}
                        <div className="space-y-2">
                          <span className="font-semibold text-white text-xs block">Metode pembelian</span>
                          <div className="grid grid-cols-3 p-1 bg-inset rounded-lg text-xs font-semibold text-center">
                            <button
                              type="button"
                              onClick={() => setStrategyMode('pyramid')}
                              className={`py-1.5 px-1 rounded-md transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                strategyMode === 'pyramid'
                                  ? 'bg-surface text-accent shadow-sm font-semibold'
                                  : 'text-muted hover:text-white'
                              }`}
                            >
                              <span>Bertahap</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStrategyMode('dca')}
                              className={`py-1.5 px-1 rounded-md transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                strategyMode === 'dca'
                                  ? 'bg-surface text-accent shadow-sm font-semibold'
                                  : 'text-muted hover:text-white'
                              }`}
                            >
                              <span>Berkala (DCA)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStrategyMode('lumpsum')}
                              className={`py-1.5 px-1 rounded-md transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                strategyMode === 'lumpsum'
                                  ? 'bg-surface text-accent shadow-sm font-semibold'
                                  : 'text-muted hover:text-white'
                              }`}
                            >
                              <span>Sekaligus</span>
                            </button>
                          </div>

                          {/* Detail Eksekusi Piramida */}
                          {strategyMode === 'pyramid' && (
                            <div className="p-3 rounded-lg bg-inset border border-line space-y-2 text-xs">
                              <p className="text-muted">Alokasi 40% pada harga awal, 30% jika harga turun 4%, dan 30% jika turun 8%. Jumlah pembelian dibulatkan ke bawah ke lot penuh.</p>
                              <div className="space-y-1.5">
                                <div className="p-2 rounded-lg bg-surface border border-line flex items-center justify-between">
                                  <div>
                                    <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-positive-soft text-positive mr-1.5">Tahap 1 (40%)</span>
                                    <span className="font-semibold text-white">Harga awal @ {formatRupiah(strategyResult.pyramid.t1.price)}</span>
                                  </div>
                                  <span className="font-semibold font-mono text-positive">{strategyResult.pyramid.t1.lots} Lot</span>
                                </div>

                                <div className="p-2 rounded-lg bg-surface border border-line flex items-center justify-between">
                                  <div>
                                    <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-line text-plain mr-1.5">Tahap 2 (30%)</span>
                                    <span className="font-semibold text-white">Antre @ {formatRupiah(strategyResult.pyramid.t2.price)}</span>
                                  </div>
                                  <span className="font-semibold font-mono text-white">{strategyResult.pyramid.t2.lots} Lot</span>
                                </div>

                                <div className="p-2 rounded-lg bg-surface border border-line flex items-center justify-between">
                                  <div>
                                    <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-line text-plain mr-1.5">Tahap 3 (30%)</span>
                                    <span className="font-semibold text-white">Cadangan @ {formatRupiah(strategyResult.pyramid.t3.price)}</span>
                                  </div>
                                  <span className="font-semibold font-mono text-white">{strategyResult.pyramid.t3.lots} Lot</span>
                                </div>
                              </div>

                              <div className="pt-2 border-t border-line grid grid-cols-2 gap-2 text-xs">
                                <div>
                                  <span className="text-muted block">Total Lot:</span>
                                  <span className="font-semibold text-white font-mono text-xs">{strategyResult.pyramid.totalLots} Lot</span>
                                </div>
                                <div>
                                  <span className="text-muted block">Harga rata-rata</span>
                                  <span className="font-semibold text-positive font-mono text-xs">~{formatRupiah(strategyResult.pyramid.blendedAvg)}</span>
                                </div>
                                <div>
                                  <span className="text-muted block">Total Modal:</span>
                                  <span className="font-semibold text-white font-mono text-xs">{formatRupiah(strategyResult.pyramid.totalCost)}</span>
                                </div>
                                <div>
                                  <span className="text-muted block">Sisa dana</span>
                                  <span className="font-semibold text-plain font-mono text-xs">{formatRupiah(strategyResult.pyramid.remainingCash)}</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Detail DCA */}
                          {strategyMode === 'dca' && (
                            <div className="p-3 rounded-lg bg-inset border border-line space-y-2.5 text-xs">
                              <div className="p-2.5 rounded-lg bg-surface border border-line space-y-1.5">
                                <div className="flex justify-between items-center">
                                  <span className="text-plain">Alokasi per Pembelian:</span>
                                  <span className="font-semibold font-mono text-accent">{strategyResult.dca.lotsPerStage} Lot / tahap</span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-plain">Budget per Periode:</span>
                                  <span className="font-semibold font-mono text-white">{formatRupiah(strategyResult.dca.costPerStage)}</span>
                                </div>
                                <div className="flex justify-between items-center border-t border-line pt-1">
                                  <span className="text-plain">Total Lot (3 Periode):</span>
                                  <span className="font-semibold font-mono text-white">{strategyResult.dca.totalLots} Lot (~{formatRupiah(strategyResult.dca.totalCost)})</span>
                                </div>
                              </div>

                              <div className="p-2.5 rounded-lg bg-warning-soft/70 border border-warning-line/80 text-xs text-warning space-y-1">
                                <span className="font-semibold flex items-center gap-1 text-warning">
                                  <Info className="w-3.5 h-3.5 text-warning" />
                                  Apa itu Strategi DCA?
                                </span>
                                <p className="leading-relaxed text-plain text-xs">
                                  Simulasi membagi anggaran menjadi tiga periode dengan harga per saham yang sama.
                                </p>
                                <p className="leading-relaxed text-plain text-xs">
                                  Jumlah lot aktual bergantung pada harga saat pembelian.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Detail All-In */}
                          {strategyMode === 'lumpsum' && (
                            <div className="p-3 rounded-lg bg-inset border border-line space-y-2 text-xs">
                              <div className="p-2.5 rounded-lg bg-surface border border-line space-y-1.5">
                                <div className="flex justify-between items-center">
                                  <span className="text-plain">Jumlah lot</span>
                                  <span className="font-semibold font-mono text-accent text-sm">{strategyResult.lumpSum.lots} Lot</span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-plain">Total Dana Terpakai:</span>
                                  <span className="font-semibold font-mono text-white">{formatRupiah(strategyResult.lumpSum.cost)}</span>
                                </div>
                                <div className="flex justify-between items-center border-t border-line pt-1">
                                  <span className="text-plain">Sisa Uang Tunai:</span>
                                  <span className="font-semibold font-mono text-plain">{formatRupiah(strategyResult.lumpSum.remainingCash)}</span>
                                </div>
                              </div>

                              <p className="text-xs text-muted">Seluruh lot dibeli pada satu harga. Sisa dana belum cukup untuk membeli satu lot lagi.</p>
                            </div>
                          )}
                          {/* FITUR 2: TARGET PROFIT & STOP LOSS (RISK MANAGEMENT) */}
                          {strategyResult.takeProfit && (() => {
                            // Hitung total lot yang direncanakan dibeli berdasarkan mode eksekusi yang sedang aktif:
                            const plannedLots =
                              strategyMode === 'pyramid'
                                ? strategyResult.pyramid.totalLots
                                : strategyMode === 'dca'
                                ? strategyResult.dca.totalLots
                                : strategyResult.lumpSum.lots;

                            const entryPrice =
                              strategyMode === 'pyramid'
                                ? strategyResult.pyramid.blendedAvg
                                : strategyResult.entryPrice;
                            if (!plannedLots || !entryPrice) return <p>Anggaran belum cukup untuk pembagian lot ini.</p>;

                            const isSwing = tradeMode === 'swing' && !!strategyResult.swingTrade;
                            const tp1Price = isSwing ? strategyResult.swingTrade!.tp1.targetPrice : strategyResult.takeProfit.tp1.targetPrice;
                            const tp2Price = isSwing ? strategyResult.swingTrade!.tp2.targetPrice : strategyResult.takeProfit.tp2.targetPrice;
                            const slPrice = isSwing
                              ? strategyResult.swingTrade!.sl.slPrice
                              : (strategyResult.stopLoss?.slPrice || Math.round(entryPrice * 0.92));

                            const tp1GainPct = ((tp1Price / entryPrice - 1) * 100).toFixed(1);
                            const tp2GainPct = ((tp2Price / entryPrice - 1) * 100).toFixed(1);
                            const slLossPct = ((slPrice / entryPrice - 1) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 });

                            // Porsi jual bertahap: TP1 jual 50%, TP2 jual 50%
                            const halfLots = Math.max(1, Math.floor(plannedLots * 0.5));
                            const tp1Profit = (tp1Price - entryPrice) * (halfLots * 100);
                            const tp2Profit = (tp2Price - entryPrice) * ((plannedLots - halfLots) * 100);
                            const slLoss = Math.abs(entryPrice - slPrice) * (plannedLots * 100);

                            return (
                              <div className={`p-3.5 rounded-lg border space-y-2.5 text-xs transition-colors ${
                                isSwing ? 'bg-warning-soft/40 border-warning-line' : 'bg-accent-soft/50 border-accent-line'
                              }`}>
                                <div className={`flex items-center justify-between pb-1.5 border-b ${
                                  isSwing ? 'border-warning-line' : 'border-accent-line/60'
                                }`}>
                                  <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-xs">
                                    {isSwing ? (
                                      <>
                                        <Zap className="w-3.5 h-3.5 text-warning" />
                                        <span className="text-warning">Rencana Exit Swing (RR {strategyResult.swingTrade?.rrRatio}):</span>
                                      </>
                                    ) : (
                                      <>
                                        <Sparkles className="w-3.5 h-3.5 text-accent" />
                                        <span className="text-accent">Simulasi penjualan</span>
                                      </>
                                    )}
                                  </div>
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                                    isSwing ? 'text-warning bg-warning-soft' : 'text-accent bg-accent-soft'
                                  }`}>
                                    Basis: {plannedLots} Lot {strategyMode === 'pyramid' ? '(Avg ~' + formatRupiah(entryPrice) + ')' : ''}
                                  </span>
                                </div>

                                <div className="space-y-2">
                                  {/* TP 1 */}
                                  <div className="p-2.5 rounded-lg bg-surface border border-line/80 flex items-center justify-between shadow-xs">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-positive"></span>
                                        <strong className="text-white text-xs">
                                          {isSwing ? 'TP 1 (Area Resistance):' : 'TP 1:'} {formatRupiah(tp1Price)}
                                        </strong>
                                        <span className="text-xs font-semibold text-positive font-mono">
                                          ({Number(tp1GainPct) >= 0 ? '+' : ''}{tp1GainPct}%)
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted">
                                        {isSwing
                                          ? `Amankan profit 50% (${halfLots} lot) saat sentuh resistance terdekat`
                                          : `Jual 50% (${halfLots} lot) saat harga kembali wajar`}
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <span className="text-xs text-muted block">Estimasi hasil</span>
                                      <span className="font-semibold font-mono text-positive text-xs">
                                        {tp1Profit >= 0 ? '+' : ''}{formatRupiah(tp1Profit)}
                                      </span>
                                    </div>
                                  </div>

                                  {/* TP 2 */}
                                  <div className="p-2.5 rounded-lg bg-surface border border-line/80 flex items-center justify-between shadow-xs">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full ${isSwing ? 'bg-warning' : 'bg-accent'}`}></span>
                                        <strong className="text-white text-xs">
                                          {isSwing ? 'TP 2 (Breakout Rally):' : 'TP 2:'} {formatRupiah(tp2Price)}
                                        </strong>
                                        <span className={`text-xs font-semibold font-mono ${isSwing ? 'text-warning' : 'text-accent'}`}>
                                          ({Number(tp2GainPct) >= 0 ? '+' : ''}{tp2GainPct}%)
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted">
                                        {isSwing
                                          ? `Trailing sisa 50% (${plannedLots - halfLots} lot) jika breakout lanjut`
                                          : `Jual sisa 50% (${plannedLots - halfLots} lot) pada skenario imbal hasil 10%`}
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <span className="text-xs text-muted block">Estimasi hasil</span>
                                      <span className={`font-semibold font-mono text-xs ${isSwing ? 'text-warning' : 'text-accent'}`}>
                                        {tp2Profit >= 0 ? '+' : ''}{formatRupiah(tp2Profit)}
                                      </span>
                                    </div>
                                  </div>

                                  {/* STOP LOSS (SL) */}
                                  <div className="p-2.5 rounded-lg bg-negative-soft/70 border border-negative-line flex items-center justify-between">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-negative"></span>
                                        <strong className="text-white text-xs">
                                          {isSwing ? 'Cut Loss Ketat (SL):' : 'Stop Loss (SL):'} {formatRupiah(slPrice)}
                                        </strong>
                                        <span className="text-xs font-semibold text-negative font-mono">
                                          ({slLossPct}%)
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted">
                                        Estimasi hasil jika semua {plannedLots} lot dijual pada harga ini.
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <span className="text-xs text-negative block">Batas Risiko:</span>
                                      <span className="font-semibold font-mono text-negative text-xs">
                                        -{formatRupiah(slLoss)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* KONDISI 2: SUDAH PUNYA BARANG (STRATEGI AVERAGE DOWN & PENYELAMATAN NYANGKUT) */}
                {hasPosition && (
                  <div className="space-y-3.5">
                    {/* Input Kepemilikan Saat Ini */}
                    <div className="p-3 rounded-lg bg-inset border border-line space-y-2 text-xs">
                      <span className="font-semibold text-white text-xs block uppercase tracking-wide">
                        Posisi saat ini
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-plain block mb-1 font-medium">Jumlah lot</label>
                        <input inputMode="numeric" aria-label="Jumlah lot saat ini"
                            type="text"
                            value={currentLotsInput}
                            onChange={(e) => setCurrentLotsInput(formatThousand(e.target.value))}
                            placeholder="Contoh: 50"
                            className="w-full bg-surface border border-line rounded-lg px-2.5 py-1.5 text-white font-semibold font-mono outline-none focus:border-line"
                          />
                        </div>
                        <div>
                          <label className="text-plain block mb-1 font-medium">Harga rata-rata (Rp)</label>
                        <input inputMode="numeric" aria-label="Harga rata-rata per saham"
                            type="text"
                            value={currentAvgPriceInput}
                            onChange={(e) => setCurrentAvgPriceInput(formatThousand(e.target.value))}
                            placeholder="Contoh: 5.500"
                            className="w-full bg-surface border border-line rounded-lg px-2.5 py-1.5 text-white font-semibold font-mono outline-none focus:border-line"
                          />
                        </div>
                      </div>

                      {/* Info Floating PnL / Posisi */}
                      {(() => {
                        const curPrice = stock?.price || 0;
                        const myAvg = parseThousand(currentAvgPriceInput);
                        const myLots = parseThousand(currentLotsInput);
                        if (curPrice > 0 && myAvg > 0 && myLots > 0) {
                          const floatingPct = ((curPrice - myAvg) / myAvg) * 100;
                          const isLoss = floatingPct < 0;
                          return (
                            <div className={`p-2 rounded-lg border text-xs flex items-center justify-between ${
                              isLoss ? 'bg-negative-soft border-negative-line text-negative' : 'bg-positive-soft border-positive-line text-positive'
                            }`}>
                              <span>Hasil posisi</span>
                              <span className="font-semibold font-mono">
                                {isLoss ? 'Rugi' : 'Profit'} {floatingPct.toFixed(1)}% ({formatRupiah(curPrice - myAvg)} / lbr)
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>

                    {evalResult && (
                      <div className="rounded-lg border border-line p-3 text-xs text-plain">
                        <strong className="block text-white mb-1">{evalResult.title}</strong>
                        {evalResult.explanation} {evalResult.actionHint}
                      </div>
                    )}

                    {/* Mode Avg Down: Target Avg vs Beli Lot */}
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 p-1 bg-inset rounded-lg text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setAvgDownTab('target')}
                          className={`py-1.5 rounded-md transition text-center cursor-pointer ${
                            avgDownTab === 'target'
                              ? 'bg-surface text-accent shadow-sm'
                              : 'text-muted hover:text-white'
                          }`}
                        >
                          Target rata-rata
                        </button>
                        <button
                          type="button"
                          onClick={() => setAvgDownTab('simulate')}
                          className={`py-1.5 rounded-md transition text-center cursor-pointer ${
                            avgDownTab === 'simulate'
                              ? 'bg-surface text-accent shadow-sm'
                              : 'text-muted hover:text-white'
                          }`}
                        >
                          Tambah lot
                        </button>
                      </div>

                      {/* SUB-MODE 1: TARGET AVG */}
                      {avgDownTab === 'target' && (
                        <div className="space-y-3 text-xs">
                          <div>
                            <div className="flex justify-between items-baseline mb-1">
                              <label className="font-semibold text-plain">Target rata-rata (Rp)</label>
                              <span className="text-xs text-muted">Harga Pasar: {formatRupiah(stock?.price)}</span>
                            </div>
                        <input inputMode="numeric" aria-label="Target harga rata-rata"
                              type="text"
                              value={targetAvgPriceInput}
                              onChange={(e) => setTargetAvgPriceInput(formatThousand(e.target.value))}
                              placeholder="Contoh: 5.100"
                              className="w-full bg-inset border border-line rounded-lg px-3 py-1.5 text-white font-semibold font-mono outline-none focus:border-line"
                            />
                          </div>

                          {avgDownResult && avgDownResult.possible ? (
                            <div className="p-3.5 rounded-lg bg-accent-soft/50 border border-accent-line space-y-2">
                              <div className="text-xs text-accent font-semibold uppercase tracking-wide">
                                Kebutuhan Dana & Lot:
                              </div>
                              <div className="flex justify-between items-baseline border-b border-accent-line/60 pb-1.5">
                                <span className="text-plain">Perlu Beli Tambahan:</span>
                                <span className="text-sm font-semibold text-accent font-mono">
                                  +{avgDownResult.additionalLotsNeeded.toLocaleString('id-ID')} Lot
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline border-b border-accent-line/60 pb-1.5">
                                <span className="text-plain">Modal Tambahan Diperlukan:</span>
                                <span className="text-sm font-semibold text-white font-mono">
                                  {formatRupiah(avgDownResult.capitalNeeded)}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline pt-0.5 text-xs">
                                <span className="text-plain">Total Lot Nanti:</span>
                                <span className="font-semibold text-white font-mono">
                                  {avgDownResult.newTotalLots.toLocaleString('id-ID')} Lot (~{formatRupiah(avgDownResult.actualNewAvg)})
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 rounded-lg bg-negative-soft border border-negative-line text-negative text-xs leading-relaxed">
                              {avgDownResult?.message || 'Masukkan target avg yang valid.'}
                            </div>
                          )}
                        </div>
                      )}

                      {/* SUB-MODE 2: SIMULASI BELI LOT */}
                      {avgDownTab === 'simulate' && (
                        <div className="space-y-3 text-xs">
                          <div>
                            <div className="flex justify-between items-baseline mb-1">
                              <label className="font-semibold text-plain">Tambahan lot</label>
                              <span className="text-xs text-muted">@ {formatRupiah(stock?.price)}</span>
                            </div>
                        <input inputMode="numeric" aria-label="Jumlah lot tambahan"
                              type="text"
                              value={simBuyLotsInput}
                              onChange={(e) => setSimBuyLotsInput(formatThousand(e.target.value))}
                              placeholder="Contoh: 25"
                              className="w-full bg-inset border border-line rounded-lg px-3 py-1.5 text-white font-semibold font-mono outline-none focus:border-line"
                            />

                            {/* Preset Quick Chips */}
                            <div className="flex gap-1.5 mt-1.5">
                              {[10, 25, 50, 100].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => setSimBuyLotsInput(formatThousand(amt))}
                                  className="px-2 py-0.5 rounded bg-inset hover:bg-line text-plain font-medium text-xs cursor-pointer"
                                >
                                  +{amt} Lot
                                </button>
                              ))}
                            </div>
                          </div>

                          {simAvgResult ? (
                            <div className="p-3.5 rounded-lg bg-positive-soft/50 border border-positive-line space-y-2">
                              <div className="text-xs text-positive font-semibold uppercase tracking-wide">
                                Hasil simulasi
                              </div>
                              <div className="flex justify-between items-baseline border-b border-positive-line/60 pb-1.5">
                                <span className="text-plain">Modal Diperlukan:</span>
                                <span className="font-semibold text-white font-mono">
                                  {formatRupiah(simAvgResult.newBuyCost)}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline border-b border-positive-line/60 pb-1.5">
                                <span className="text-plain">Total Kepemilikan:</span>
                                <span className="font-semibold text-white font-mono">
                                  {simAvgResult.combinedTotalLots.toLocaleString('id-ID')} Lot
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline pt-0.5">
                                <div>
                                  <span className="text-plain font-semibold block">Rata-rata baru</span>
                                  <span className="text-xs text-positive font-medium">
                                    Turun Rp {simAvgResult.avgReduction.toLocaleString('id-ID')} ({simAvgResult.reductionPercent.toFixed(1)}%)
                                  </span>
                                </div>
                                <span className="text-base font-black text-positive font-mono">
                                  {formatRupiah(simAvgResult.resultingAvgPrice)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 rounded-lg bg-inset text-muted text-xs">
                              Masukkan jumlah lot tambahan untuk melihat simulasi.
                            </div>
                          )}
                        </div>
                      )}
                      {/* SUB-MODE 2: SIMULASI BELI LOT SELESAI */}

                      {/* KOLABORASI: TARGET PROFIT & STOP LOSS UNTUK PORTOFOLIO YANG SEDANG DIMILIKI */}
                      {(() => {
                        const myAvg = parseThousand(currentAvgPriceInput);
                        const myLots = parseThousand(currentLotsInput);
                        const curPrice = stock?.price || 0;
                        if (myAvg <= 0 || myLots <= 0 || curPrice <= 0 || !strategyResult?.takeProfit) return null;

                        const isSwing = tradeMode === 'swing' && !!strategyResult.swingTrade;
                        const tp1Price = isSwing ? strategyResult.swingTrade!.tp1.targetPrice : strategyResult.takeProfit.tp1.targetPrice;
                        const tp2Price = isSwing ? strategyResult.swingTrade!.tp2.targetPrice : strategyResult.takeProfit.tp2.targetPrice;
                        // SL untuk posisi pegangan: support teknikal / batas cut loss jika ambrol lebih dalam
                        const slPrice = isSwing ? strategyResult.swingTrade!.sl.slPrice : Math.round(curPrice * 0.92);

                        const halfLots = Math.max(1, Math.floor(myLots * 0.5));
                        // PnL dihitung dari Avg modal nyangkut riil
                        const tp1GainTotal = (tp1Price - myAvg) * (halfLots * 100);
                        const tp2GainTotal = (tp2Price - myAvg) * ((myLots - halfLots) * 100);
                        const slLossTotal = (myAvg - slPrice) * (myLots * 100);

                        const tp1PctFromAvg = ((tp1Price - myAvg) / myAvg) * 100;
                        const tp2PctFromAvg = ((tp2Price - myAvg) / myAvg) * 100;
                        const slPctFromAvg = ((slPrice - myAvg) / myAvg) * 100;

                        return (
                          <div className={`pt-3 border-t border-line space-y-2.5`}>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-xs">
                                {isSwing ? (
                                  <>
                                    <Zap className="w-3.5 h-3.5 text-warning" />
                                    <span className="text-warning">Rencana Exit Swing (RR {strategyResult.swingTrade?.rrRatio}):</span>
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                                    <span className="text-accent">Hasil penjualan dari harga rata-rata</span>
                                  </>
                                )}
                              </div>
                              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                                isSwing ? 'text-warning bg-warning-soft' : 'text-accent bg-accent-soft'
                              }`}>
                                Basis: {myLots} Lot @ {formatRupiah(myAvg)}
                              </span>
                            </div>

                            <div className="space-y-2">
                              {/* TP 1 */}
                              <div className="p-2.5 rounded-lg bg-surface border border-line/80 flex items-center justify-between shadow-xs">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-positive"></span>
                                    <strong className="text-white text-xs">
                                      {isSwing ? 'TP 1 (Area Resistance):' : 'TP 1:'} {formatRupiah(tp1Price)}
                                    </strong>
                                    <span className={`text-xs font-semibold font-mono ${tp1PctFromAvg >= 0 ? 'text-positive' : 'text-negative'}`}>
                                      ({tp1PctFromAvg >= 0 ? '+' : ''}{tp1PctFromAvg.toFixed(1)}% dari rata-rata)
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted">
                                    {isSwing
                                      ? `Jual 50% (${halfLots} lot) saat mendekati resistance`
                                      : `Jual 50% (${halfLots} lot) saat harga wajar tercapai`}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-muted block">Hasil di Portofolio:</span>
                                  <span className={`font-semibold font-mono text-xs ${tp1GainTotal >= 0 ? 'text-positive' : 'text-negative'}`}>
                                    {tp1GainTotal >= 0 ? '+' : ''}{formatRupiah(tp1GainTotal)}
                                  </span>
                                </div>
                              </div>

                              {/* TP 2 */}
                              <div className="p-2.5 rounded-lg bg-surface border border-line/80 flex items-center justify-between shadow-xs">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className={`w-2 h-2 rounded-full ${isSwing ? 'bg-warning' : 'bg-accent'}`}></span>
                                    <strong className="text-white text-xs">
                                      {isSwing ? 'TP 2 (Breakout Rally):' : 'TP 2:'} {formatRupiah(tp2Price)}
                                    </strong>
                                    <span className={`text-xs font-semibold font-mono ${tp2PctFromAvg >= 0 ? 'text-accent' : 'text-negative'}`}>
                                      ({tp2PctFromAvg >= 0 ? '+' : ''}{tp2PctFromAvg.toFixed(1)}% dari rata-rata)
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted">
                                    {isSwing
                                      ? `Trailing profit sisa 50% (${myLots - halfLots} lot) jika momentum breakout berlanjut`
                                      : `Lepas sisa 50% (${myLots - halfLots} lot) pada skenario imbal hasil 10%`}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-muted block">Hasil di Portofolio:</span>
                                  <span className={`font-semibold font-mono text-xs ${tp2GainTotal >= 0 ? 'text-accent' : 'text-negative'}`}>
                                    {tp2GainTotal >= 0 ? '+' : ''}{formatRupiah(tp2GainTotal)}
                                  </span>
                                </div>
                              </div>

                              {/* STOP LOSS */}
                              <div className="p-2.5 rounded-lg bg-negative-soft/70 border border-negative-line flex items-center justify-between">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-negative"></span>
                                    <strong className="text-white text-xs">
                                      {isSwing ? 'Batas Cut Loss Ketat (SL):' : 'Batas Cut Loss (SL):'} {formatRupiah(slPrice)}
                                    </strong>
                                    <span className="text-xs font-semibold text-negative font-mono">
                                      ({slPctFromAvg.toFixed(1)}% dari rata-rata)
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted">
                                    {isSwing
                                      ? 'Disiplin cut loss jika breakdown support teknikal 20D'
                                      : 'Batas risiko toleransi jika penurunan berlanjut di bawah support pasar'}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-negative block">Maksimal Risiko:</span>
                                  <span className="font-semibold font-mono text-negative text-xs">
                                    -{formatRupiah(Math.abs(slLossTotal))}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
          </section>
          <div id="market-list" className="half">
            <div className="tool-tabs" role="group" aria-label="Daftar saham">
              <button aria-pressed={marketView === 'ranking'} onClick={() => setMarketView('ranking')}>Peringkat</button>
              <button aria-pressed={marketView === 'daily'} onClick={() => setMarketView('daily')}>Pantauan hari ini</button>
            </div>
            {marketView === 'ranking' ? (
              <div className="bg-surface rounded-lg border border-line p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-line">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg border ${
                      tradeMode === 'swing'
                        ? 'bg-warning-soft border-warning-line text-warning'
                        : 'bg-warning-soft border-warning-line text-warning'
                    }`}>
                      {tradeMode === 'swing' ? <Zap className="w-4 h-4 text-warning" /> : <Award className="w-4 h-4" />}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {tradeMode === 'swing' ? 'Peringkat momentum' : 'Peringkat saham'}
                      </h3>
                      <p className="text-xs text-muted">
                        {tradeMode === 'swing' ? 'Diurutkan menurut momentum dan jarak ke resistance' : `Kapitalisasi di atas ${activeMinCapDisplay}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchScreener()}
                    disabled={screenerLoading}
                    className="p-1.5 rounded-lg hover:bg-inset text-muted transition cursor-pointer"
                    title="Refresh data ranking"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${screenerLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* INPUT CUSTOM FILTER MARKET CAP */}
                <div className="p-3 rounded-lg bg-inset border border-line space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <label className="font-semibold text-plain block">
                      Kapitalisasi minimum (Rp triliun)
                    </label>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      fetchScreener();
                    }}
                    className="flex gap-2"
                  >
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-2 font-mono font-semibold text-muted text-xs">Rp</span>
                        <input inputMode="decimal" aria-label="Kapitalisasi minimum dalam triliun rupiah"
                        type="text"
                        value={screenerMinCapInput}
                        onChange={(e) => setScreenerMinCapInput(e.target.value)}
                        placeholder="Contoh: 1 (atau 5, 10, 50)"
                        className="w-full bg-surface border border-line rounded-lg pl-9 pr-8 py-1.5 text-white font-semibold font-mono outline-none focus:border-line text-xs"
                      />
                      <span className="absolute right-3 top-2 font-semibold text-muted text-xs">T</span>
                    </div>

                    <button
                      type="submit"
                      disabled={screenerLoading}
                      className="px-3 py-1.5 bg-primary hover:bg-primary disabled:opacity-50 text-white font-semibold rounded-lg text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      <span>Terapkan</span>
                    </button>
                  </form>

                  {/* Quick Chip Presets untuk Market Cap */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-xs text-muted">Pilihan Cepat:</span>
                    {[0.5, 1, 5, 10, 50].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => {
                          setScreenerMinCapInput(cap.toString());
                          fetchScreener(cap);
                        }}
                        className={`px-2 py-0.5 rounded text-xs font-semibold transition cursor-pointer ${
                          screenerMinCapInput === cap.toString()
                            ? 'bg-warning-soft text-warning border border-warning-line font-semibold'
                            : 'bg-surface hover:bg-line text-plain border border-line'
                        }`}
                      >
                        &gt; {cap}T
                      </button>
                    ))}
                  </div>
                </div>

                {/* FILTER DAN SORTING BAR */}
                <div className="p-3 rounded-lg bg-inset border border-line space-y-3 text-xs">
                  {/* Baris 1: Filter Fraksi Harga */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-plain text-xs">Rentang Harga:</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 bg-surface rounded-lg border border-line text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setPriceFilter('all');
                          setScreenerPage(1);
                        }}
                        className={`py-1 rounded-md transition text-center cursor-pointer ${
                          priceFilter === 'all'
                            ? tradeMode === 'swing' ? 'bg-warning text-white font-semibold shadow-xs' : 'bg-primary text-white font-semibold shadow-xs'
                            : 'text-plain hover:text-white'
                        }`}
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPriceFilter('under100');
                          setScreenerPage(1);
                        }}
                        className={`py-1 rounded-md transition text-center cursor-pointer ${
                          priceFilter === 'under100'
                            ? tradeMode === 'swing' ? 'bg-warning text-white font-semibold shadow-xs' : 'bg-primary text-white font-semibold shadow-xs'
                            : 'text-plain hover:text-white'
                        }`}
                      >
                        1 - 100
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPriceFilter('100to1000');
                          setScreenerPage(1);
                        }}
                        className={`py-1 rounded-md transition text-center cursor-pointer ${
                          priceFilter === '100to1000'
                            ? tradeMode === 'swing' ? 'bg-warning text-white font-semibold shadow-xs' : 'bg-primary text-white font-semibold shadow-xs'
                            : 'text-plain hover:text-white'
                        }`}
                      >
                        100 - 1k
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPriceFilter('above1000');
                          setScreenerPage(1);
                        }}
                        className={`py-1 rounded-md transition text-center cursor-pointer ${
                          priceFilter === 'above1000'
                            ? tradeMode === 'swing' ? 'bg-warning text-white font-semibold shadow-xs' : 'bg-primary text-white font-semibold shadow-xs'
                            : 'text-plain hover:text-white'
                        }`}
                      >
                        &gt; 1k
                      </button>
                    </div>
                  </div>

                  {/* Baris 2: Sort Dropdown & Label */}
                  <div className="pt-2 border-t border-line/70 flex items-center justify-between gap-2">
                    <label htmlFor="screener-sort-select" className="flex items-center gap-1.5 text-xs font-semibold text-plain shrink-0 cursor-pointer">
                      <Filter className="w-3.5 h-3.5 text-muted" />
                      <span>Urutkan:</span>
                    </label>

                    <div className="relative flex-1 max-w-[210px]">
                      <select
                        id="screener-sort-select"
                        value={screenerSort}
                        onChange={(e) => {
                          setScreenerSort(e.target.value);
                          setScreenerPage(1);
                        }}
                        className="w-full appearance-none bg-surface border border-line hover:border-line text-white text-xs font-semibold rounded-lg pl-2.5 pr-7 py-1.5 shadow-xs outline-none focus:ring-1 focus:ring-accent-line cursor-pointer transition"
                      >
                        {tradeMode === 'invest' ? (
                          <>
                            <option value="default">Skor valuasi</option>
                            <option value="yield">% Dividend Yield Tertinggi</option>
                            <option value="payouts">Frekuensi Dividen Terbanyak (x/thn)</option>
                            <option value="pbv">PBV Terdiskon (Paling Murah)</option>
                            <option value="per">PER Terendah (Valuasi Laba)</option>
                          </>
                        ) : (
                          <>
                            <option value="default">Rekomendasi Swing (Momentum + Vol)</option>
                            <option value="risk">Toleransi Risiko Terkecil</option>
                            <option value="upside">Target Upside Resistance Tertinggi</option>
                            <option value="volume">Lonjakan Volume (Spike) Terbesar</option>
                            <option value="oversold">Paling Oversold (RSI Terendah)</option>
                            <option value="gain">Kenaikan Hari Ini Terkuat</option>
                          </>
                        )}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-muted absolute right-2 top-2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-inset border border-line text-xs text-plain flex items-start gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                  <span>
                    {tradeMode === 'swing' ? (
                      <>
                        <strong>Mode Swing Trade Aktif:</strong> Memprioritaskan saham dengan <strong>Volume Breakout</strong>, <strong>Pantulan Oversold (RSI)</strong>, dan ruang kenaikan tercepat ke Resistance.
                      </>
                    ) : (
                      <>
                        Skor menggabungkan diskon terhadap nilai wajar, PBV, imbal hasil dividen, dan PER.
                      </>
                    )}
                  </span>
                </div>

                {screenerLoading ? (
                  <div className="py-6 space-y-3">
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-accent bg-accent-soft/70 border border-accent-line/60 py-2 px-3 rounded-lg animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-accent" />
                      <span>{tradeMode === 'swing' ? 'Memindai momentum & sinyal swing cepat...' : 'Memindai valuasi & margin of safety saham IDX...'}</span>
                    </div>
                    <div className="space-y-2">
                      {[...Array(4)].map((_, i) => (
                        <div key={i} className="p-3 rounded-lg border border-line bg-inset/60 animate-pulse flex items-center justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="h-4 bg-line rounded w-1/4" />
                            <div className="h-3 bg-inset rounded w-1/2" />
                          </div>
                          <div className="h-6 bg-line rounded-md w-16" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (() => {
                  let filteredStocks = screenerList.filter((item: ScreenerStock) => {
                    if (priceFilter === 'under100') return item.price >= 1 && item.price <= 100;
                    if (priceFilter === '100to1000') return item.price > 100 && item.price <= 1000;
                    if (priceFilter === 'above1000') return item.price > 1000;
                    return true;
                  });

                  // Sorting dinamis sesuai mode
                  if (tradeMode === 'invest') {
                    if (screenerSort === 'yield') {
                      filteredStocks = [...filteredStocks].sort((a, b) => (b.dividendYield || 0) - (a.dividendYield || 0));
                    } else if (screenerSort === 'payouts') {
                      filteredStocks = [...filteredStocks].sort((a, b) => {
                        const payoutA = a.payoutsPerYear || 0;
                        const payoutB = b.payoutsPerYear || 0;
                        if (payoutB !== payoutA) return payoutB - payoutA;
                        return (b.dividendYield || 0) - (a.dividendYield || 0);
                      });
                    } else if (screenerSort === 'pbv') {
                      filteredStocks = [...filteredStocks].sort((a, b) => {
                        const pbvA = a.pbv && a.pbv > 0 ? a.pbv : 999;
                        const pbvB = b.pbv && b.pbv > 0 ? b.pbv : 999;
                        return pbvA - pbvB;
                      });
                    } else if (screenerSort === 'per') {
                      filteredStocks = [...filteredStocks].sort((a, b) => {
                        const perA = a.per && a.per > 0 ? a.per : 999;
                        const perB = b.per && b.per > 0 ? b.per : 999;
                        return perA - perB;
                      });
                    }
                  } else if (tradeMode === 'swing') {
                    if (screenerSort === 'risk') {
                      filteredStocks = [...filteredStocks].sort((a, b) => (a.riskPercent ?? 999) - (b.riskPercent ?? 999));
                    } else if (screenerSort === 'upside') {
                      filteredStocks = [...filteredStocks].sort((a, b) => (b.swingPotential || 0) - (a.swingPotential || 0));
                    } else if (screenerSort === 'volume') {
                      filteredStocks = [...filteredStocks].sort((a, b) => (b.volSpike || 0) - (a.volSpike || 0));
                    } else if (screenerSort === 'oversold') {
                      filteredStocks = [...filteredStocks].sort((a, b) => {
                        const rsiA = a.rsi !== null && a.rsi !== undefined ? a.rsi : 100;
                        const rsiB = b.rsi !== null && b.rsi !== undefined ? b.rsi : 100;
                        return rsiA - rsiB;
                      });
                    } else if (screenerSort === 'gain') {
                      filteredStocks = [...filteredStocks].sort((a, b) => (b.changePercent || 0) - (a.changePercent || 0));
                    }
                  }

                  if (filteredStocks.length === 0) {
                    return (
                      <div className="py-8 text-center text-xs text-muted space-y-1">
                        <p className="font-semibold text-plain">Tidak ada saham dalam rentang harga ini</p>
                        <p className="text-xs">Coba ganti filter rentang harga atau kurangi batas minimal Market Cap.</p>
                      </div>
                    );
                  }

                  const totalPages = Math.ceil(filteredStocks.length / ITEMS_PER_PAGE) || 1;
                  const currentPage = Math.min(screenerPage, totalPages);
                  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
                  const paginatedStocks = filteredStocks.slice(startIndex, startIndex + ITEMS_PER_PAGE);

                  return (
                    <div className="space-y-3">
                      <div ref={screenerListRef} className="space-y-2 max-h-[500px] overflow-y-auto pr-1 scroll-smooth">
                        {paginatedStocks.map((item: ScreenerStock, idx: number) => {
                          const rankNumber = startIndex + idx + 1;
                          return (
                            <div
                            role="button" tabIndex={0}
                            onKeyDown={event => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.currentTarget.click();
                              }
                            }}
                              key={item.ticker}
                              onClick={() => {
                                setTickerInput(item.ticker);
                                fetchStock(item.ticker);
                                  document.getElementById('search')?.scrollIntoView();
                              }}
                            className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                                stock?.ticker === item.ticker
                                  ? tradeMode === 'swing'
                                    ? 'bg-warning-soft/60 border-warning-line ring-1 ring-warning-line'
                                    : 'bg-accent-soft/50 border-accent-line ring-1 ring-accent-line'
                                  : 'bg-surface border-line hover:border-line hover:bg-inset/70'
                              }`}
                            >
                              <div className="contents">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs text-muted font-mono">#{rankNumber}</span>
                                    <span className="font-semibold text-sm text-white font-mono">{item.ticker}</span>
                                  {tradeMode === 'invest' && item.payoutsPerYear !== undefined && item.payoutsPerYear !== null && item.payoutsPerYear > 0 && (
                                    <span
                                      title={`Emiten membagikan dividen ${item.payoutFrequencyText || `${item.payoutsPerYear}x / tahun`}`}
                                      className="px-1.5 py-0.2 rounded-full text-xs font-semibold bg-accent-soft text-accent border border-accent-line/80 flex items-center gap-0.5 shrink-0"
                                    >
                                      <span>{item.payoutsPerYear}x/thn</span>
                                    </span>
                                  )}
                                  {tradeMode === 'swing' && (
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {item.signalTags && item.signalTags.length > 0 ? (
                                        item.signalTags.map((tag, tagIdx) => (
                                          <span
                                            key={tagIdx}
                                            title={tag.tooltip}
                                            className={`px-1.5 py-0.2 rounded text-xs font-semibold border bg-accent-soft border-accent-line text-accent`}
                                          >
                                            {tag.label}
                                          </span>
                                        ))
                                      ) : item.swingSignal ? (
                                        <span className={`px-1.5 py-0.5 rounded text-xs font-semibold border bg-accent-soft border-accent-line text-accent`}>
                                          {item.swingSignal}
                                        </span>
                                      ) : null}
                                    </div>
                                  )}
                                  </div>
                                  <span className="block truncate text-xs text-muted">{item.name}</span>
                                </div>

                                <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                  {tradeMode === 'swing' ? (
                                    <>
                                      <span>RSI: <strong className={item.rsi && item.rsi <= 35 ? 'text-positive font-semibold' : item.rsi && item.rsi >= 70 ? 'text-negative font-semibold' : 'text-plain'}>{item.rsi || '-'}</strong></span>
                                      <span>•</span>
                                      <span>Vol: <strong className={item.volSpike && item.volSpike >= 1.5 ? 'text-accent font-semibold' : 'text-plain'}>{item.volSpike ? `${item.volSpike}x` : '1x'}</strong></span>
                                      <span>•</span>
                                      <span>MA: <strong className={item.isBullishAlignment ? 'text-positive font-semibold' : item.isGoldenCross ? 'text-accent font-semibold' : 'text-plain'}>
                                        {item.isBullishAlignment ? '5>10>20 ' : item.isGoldenCross ? 'GC MA5 ' : item.trend === 'uptrend' ? '> MA20' : '< MA20'}
                                      </strong></span>
                                    </>
                                  ) : (
                                    <>
                                      <span>M.Cap: <strong className="text-plain">{item.marketCapFormatted}</strong></span>
                                      <span>•</span>
                                      <span>PER: <strong className="text-plain">{item.per ? `${item.per}x` : '-'}</strong></span>
                                      {item.dividendYield && (
                                        <>
                                          <span>•</span>
                                          <span className="text-positive font-semibold">Yield {item.dividendYield}%</span>
                                        </>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="col-start-2 row-start-1 text-right">
                                <span className="font-semibold text-xs text-white font-mono block">
                                  {formatRupiah(item.price)}
                                </span>
                                {tradeMode === 'swing' ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded text-xs font-semibold font-mono bg-warning-soft text-warning border border-warning-line">
                                    Upside +{item.swingPotential}%
                                  </span>
                                ) : (
                                  <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-semibold font-mono ${
                                    (item.marginOfSafety ?? 0) >= 15
                                      ? 'bg-positive-soft text-positive border border-positive-line'
                                      : (item.marginOfSafety ?? 0) <= -15
                                      ? 'bg-negative-soft text-negative border border-negative-line'
                                      : 'bg-warning-soft text-warning border border-warning-line'
                                  }`}>
                                    Diskon {figure(item.marginOfSafety, '%')}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* NAVIGASI PAGINATION RANKING */}
                      {totalPages > 1 && (
                        <div className="pt-2 border-t border-line flex items-center justify-between text-xs text-plain">
                          <span className="text-xs font-medium text-muted">
                            Hal <strong className="text-white">{currentPage}</strong> dari <strong className="text-white">{totalPages}</strong> ({filteredStocks.length} Saham)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setScreenerPage((p) => Math.max(1, p - 1));
                                screenerListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              disabled={currentPage <= 1}
                              className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-inset disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs flex items-center gap-0.5 cursor-pointer transition shadow-2xs"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                              Sebelumnya
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setScreenerPage((p) => Math.min(totalPages, p + 1));
                                screenerListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              disabled={currentPage >= totalPages}
                              className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-inset disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs flex items-center gap-0.5 cursor-pointer transition shadow-2xs"
                            >
                              Berikutnya
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
            </div>
            ) : (
              <div className="bg-surface rounded-lg border border-line p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-line">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg border ${
                      tradeMode === 'swing'
                        ? 'bg-warning-soft border-warning-line text-warning'
                        : 'bg-negative-soft border-negative-line text-negative'
                    }`}>
                      {tradeMode === 'swing' ? <Zap className="w-4 h-4 text-warning" /> : <Flame className="w-4 h-4 text-negative" />}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {tradeMode === 'swing' ? 'Pantauan swing trade' : 'Pantauan hari ini'}
                      </h3>
                      <p className="text-xs text-muted">{dailyDateFormatted || 'Update Realtime Hari Ini'}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchDailyWatchlist()}
                    disabled={dailyLoading}
                    className="p-1.5 rounded-lg hover:bg-inset text-muted transition cursor-pointer"
                    title="Refresh rekomendasi hari ini"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${dailyLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className={`p-2.5 rounded-lg border text-xs flex items-start gap-1.5 ${
                  tradeMode === 'swing'
                    ? 'bg-warning-soft/70 border-warning-line text-warning'
                    : 'bg-negative-soft/50 border-negative-line text-negative'
                }`}>
                  {tradeMode === 'swing' ? (
                    <Zap className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                  ) : (
                    <Flame className="w-3.5 h-3.5 text-negative shrink-0 mt-0.5" />
                  )}
                  <span>
                    {tradeMode === 'swing' ? (
                      <>
                          Daftar ini memantau perubahan volume, RSI, dan harga terhadap rata-rata 20 sesi. Saham yang naik lebih dari 7,5% hari ini tidak disertakan.
                      </>
                    ) : (
                      <>
                          Saham dikelompokkan menurut diskon harga, imbal hasil dividen, dan jarak dari harga terendah dalam 52 minggu.
                      </>
                    )}
                  </span>
                </div>

                {/* BANNER SENTIMEN IHSG REALTIME */}
                {tradeMode === 'swing' && ihsg && ihsg.status === 'bearish' && (
                  <div className="p-2.5 rounded-lg bg-negative-soft border border-negative-line text-xs text-negative flex items-start gap-2">
                    <span className="text-base shrink-0"></span>
                    <div>
                      <strong className="block text-negative">Sentimen Pasar Melemah (IHSG {ihsg.changePercent >= 0 ? '+' : ''}{ihsg.changePercent.toFixed(2)}%)</strong>
                        <p className="text-negative leading-snug mt-0.5">Bandingkan perubahan harga saham dengan IHSG untuk melihat apakah keduanya bergerak searah.</p>
                    </div>
                  </div>
                )}

                {/* FILTER SORTING WATCHLIST / TRENDING */}
                <div className="flex items-center justify-between gap-2 p-2.5 bg-inset/80 rounded-lg border border-line/80">
                  <label htmlFor="daily-sort-select" className="flex items-center gap-1.5 text-xs font-semibold text-plain shrink-0 cursor-pointer">
                    <Filter className="w-3.5 h-3.5 text-muted" />
                    <span>Urutkan:</span>
                  </label>

                  <div className="relative flex-1 max-w-[210px]">
                    <select
                      id="daily-sort-select"
                      value={dailySort}
                      onChange={(e) => {
                        setDailySort(e.target.value);
                        setDailyPage(1);
                      }}
                      className="w-full appearance-none bg-surface border border-line hover:border-line text-white text-xs font-semibold rounded-lg pl-2.5 pr-7 py-1.5 shadow-xs outline-none focus:ring-1 focus:ring-accent-line cursor-pointer transition"
                    >
                      {tradeMode === 'swing' ? (
                        <>
                          <option value="default">Urutan awal</option>
                          <option value="risk">Toleransi Risiko Terkecil</option>
                          <option value="upside">Target Upside Resistance Tertinggi</option>
                          <option value="volume">Lonjakan Volume Spike Terbesar</option>
                          <option value="oversold">Paling Oversold (RSI Terendah)</option>
                          <option value="gain">Kenaikan Hari Ini Terkuat</option>
                        </>
                      ) : (
                        <>
                          <option value="default">Urutan awal</option>
                          <option value="yield">% Dividend Yield Tertinggi</option>
                          <option value="mos">Diskon MoS Tertinggi</option>
                          <option value="low52">Dekat Bottom 52-Week Low</option>
                          <option value="per">PER Terendah</option>
                        </>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-muted absolute right-2 top-2 pointer-events-none" />
                  </div>
                </div>

                {dailyLoading ? (
                  <div className="py-6 space-y-3">
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-negative bg-negative-soft/70 border border-negative-line/60 py-2 px-3 rounded-lg animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-negative" />
                      <span>{tradeMode === 'swing' ? 'Menganalisis sinyal & volume swing trade...' : 'Memindai saham menarik hari ini...'}</span>
                    </div>
                    <div className="space-y-2.5">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className="p-3.5 rounded-lg border border-line bg-inset/60 animate-pulse space-y-2.5">
                          <div className="flex justify-between items-center">
                            <div className="h-4 bg-line rounded w-1/3" />
                            <div className="h-4 bg-line rounded w-1/5" />
                          </div>
                          <div className="h-3 bg-inset rounded w-4/5" />
                          <div className="flex gap-2">
                            <div className="h-5 bg-inset rounded w-16" />
                            <div className="h-5 bg-inset rounded w-20" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : dailyPicks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted space-y-1">
                    <p className="font-semibold text-plain">Belum ada sinyal menarik saat ini</p>
                    <p className="text-xs">Silakan klik tombol refresh untuk memindai pasar.</p>
                  </div>
                ) : (() => {
                  const sortedDailyPicks = [...dailyPicks];

                  if (tradeMode === 'swing') {
                    if (dailySort === 'risk') {
                      sortedDailyPicks.sort((a, b) => (a.riskPercent ?? 999) - (b.riskPercent ?? 999));
                    } else if (dailySort === 'upside') {
                      sortedDailyPicks.sort((a, b) => (b.swingPotential || 0) - (a.swingPotential || 0));
                    } else if (dailySort === 'volume') {
                      sortedDailyPicks.sort((a, b) => (b.volSpike || 0) - (a.volSpike || 0));
                    } else if (dailySort === 'oversold') {
                      sortedDailyPicks.sort((a, b) => {
                        const rsiA = a.rsi !== null && a.rsi !== undefined ? a.rsi : 100;
                        const rsiB = b.rsi !== null && b.rsi !== undefined ? b.rsi : 100;
                        return rsiA - rsiB;
                      });
                    } else if (dailySort === 'gain') {
                      sortedDailyPicks.sort((a, b) => (b.changePercent || 0) - (a.changePercent || 0));
                    }
                  } else {
                    if (dailySort === 'yield') {
                      sortedDailyPicks.sort((a, b) => (b.dividendYield || 0) - (a.dividendYield || 0));
                    } else if (dailySort === 'mos') {
                      sortedDailyPicks.sort((a, b) => (b.marginOfSafety || 0) - (a.marginOfSafety || 0));
                    } else if (dailySort === 'low52') {
                      sortedDailyPicks.sort((a, b) => (a.distanceFrom52wLow || 0) - (b.distanceFrom52wLow || 0));
                    } else if (dailySort === 'per') {
                      sortedDailyPicks.sort((a, b) => {
                        const perA = a.per && a.per > 0 ? a.per : 999;
                        const perB = b.per && b.per > 0 ? b.per : 999;
                        return perA - perB;
                      });
                    }
                  }

                  const totalDailyPages = Math.ceil(sortedDailyPicks.length / ITEMS_PER_PAGE) || 1;
                  const currentDailyPage = Math.min(dailyPage, totalDailyPages);
                  const startDailyIndex = (currentDailyPage - 1) * ITEMS_PER_PAGE;
                  const paginatedDailyPicks = sortedDailyPicks.slice(startDailyIndex, startDailyIndex + ITEMS_PER_PAGE);

                  return (
                    <div className="space-y-3">
                      <div ref={dailyListRef} className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1 scroll-smooth">
                        {paginatedDailyPicks.map((pick: DailyPickItem) => (
                          <div
                            role="button" tabIndex={0}
                            onKeyDown={event => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.currentTarget.click();
                              }
                            }}
                            key={pick.ticker}
                            onClick={() => {
                              setTickerInput(pick.ticker);
                              fetchStock(pick.ticker);
                                  document.getElementById('search')?.scrollIntoView();
                            }}
                            className={`p-3.5 rounded-lg border transition-all cursor-pointer space-y-2 ${
                              stock?.ticker === pick.ticker
                                ? tradeMode === 'swing'
                                  ? 'bg-warning-soft/60 border-warning-line ring-1 ring-warning-line'
                                  : 'bg-negative-soft/40 border-negative-line ring-1 ring-negative-line'
                                : 'bg-surface border-line hover:border-line hover:bg-inset/70'
                            }`}
                          >
                            {/* Header Kartu: Ticker & Badge Kategori */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold text-sm text-white">{pick.ticker}</span>
                                  <span className={`px-2 py-0.5 rounded text-xs font-semibold border bg-accent-soft border-accent-line text-accent`}>
                                    {pick.categoryLabel}
                                  </span>
                                </div>
                                <span className="text-xs text-muted truncate block mt-0.5">{pick.name}</span>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="font-mono font-semibold text-xs text-white block">
                                  {formatRupiah(pick.price)}
                                </span>
                                <span className={`inline-block font-mono text-xs font-semibold ${
                                  pick.changePercent >= 0 ? 'text-positive' : 'text-negative'
                                }`}>
                                  {pick.changePercent >= 0 ? '+' : ''}{pick.changePercent.toFixed(1)}%
                                </span>
                              </div>
                            </div>

                            {/* Alasan Kenapa Menarik */}
                            <div className="p-2 rounded-lg bg-inset text-xs text-plain leading-relaxed border border-line flex items-start gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                              <span>{pick.highlightReason}</span>
                            </div>

                            {/* PERINGATAN IHSG (JIKA SAHAM NAIK TINGGI TAPI IHSG MERAH) */}
                            {pick.ihsgWarning && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-warning-soft border border-warning-line text-xs text-warning leading-snug flex items-center gap-1.5">
                                <span>{pick.ihsgWarning}</span>
                              </div>
                            )}

                            {/* PANDUAN HARGA: SUPPORT, RESIST, HARGA IDEAL BELI & STOP LOSS (RISK LOSS) */}
                            {(pick.support || pick.resistance || pick.idealBuyPrice || pick.stopLoss) && (
                              <div className="space-y-1.5 p-2.5 rounded-lg bg-inset/90 border border-line/80 text-xs">
                                <div className="grid grid-cols-3 gap-1.5 pb-1.5 border-b border-line/70">
                                  <div className="space-y-0.5">
                                    <span className="text-muted block font-medium">Support:</span>
                                    <span className="font-semibold font-mono text-positive block">
                                      {formatRupiah(pick.support)}
                                    </span>
                                  </div>
                                  <div className="space-y-0.5 text-center border-x border-line/80 px-1">
                                    <span className="text-accent block font-semibold">Ideal Beli:</span>
                                    <span className="font-semibold font-mono text-accent block bg-accent-soft/90 rounded py-0.2 border border-accent-line/60">
                                      {formatRupiah(pick.idealBuyPrice)}
                                    </span>
                                  </div>
                                  <div className="space-y-0.5 text-right">
                                    <span className="text-muted block font-medium">Resist (TP):</span>
                                    <span className="font-semibold font-mono text-positive block">
                                      {formatRupiah(pick.resistance)}
                                    </span>
                                  </div>
                                </div>

                                {/* BARIS RISIKO: STOP LOSS & RISK LOSS */}
                                <div className="flex items-center justify-between pt-0.5">
                                  <div className="flex items-center gap-1 text-negative font-semibold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-negative animate-pulse"></span>
                                    <span>Cut Loss (SL): <strong className="font-mono text-white">{formatRupiah(pick.stopLoss)}</strong></span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span className="text-muted">Toleransi Risiko:</span>
                                    <span className="font-semibold font-mono text-xs px-1.5 py-0.2 rounded bg-negative-soft text-negative border border-negative-line">
                                      -{pick.riskPercent || 4}%
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Quick Stats: PER, PBV, MoS, Yield / Swing Indicators */}
                            <div className="flex items-center justify-between text-xs text-muted pt-0.5 border-t border-line">
                              {tradeMode === 'swing' ? (
                                <>
                                  <span>RSI: <strong className={pick.rsi && pick.rsi <= 38 ? 'text-positive font-semibold' : 'text-plain'}>{pick.rsi || '-'}</strong></span>
                                  <span>•</span>
                                  <span>Vol Spike: <strong className={pick.volSpike && pick.volSpike >= 1.4 ? 'text-accent font-semibold' : 'text-plain'}>{pick.volSpike ? `${pick.volSpike}x` : '1x'}</strong></span>
                                  <span>•</span>
                                  <span className="text-warning font-semibold">Upside Target: +{pick.swingPotential}%</span>
                                </>
                              ) : (
                                <>
                                  <span>M.Cap: <strong className="text-plain">{pick.marketCapFormatted}</strong></span>
                                  <span>•</span>
                                  <span>PER: <strong className="text-plain">{pick.per ? `${pick.per}x` : '-'}</strong></span>
                                  <span>•</span>
                                  <span>PBV: <strong className="text-plain">{pick.pbv ? `${pick.pbv}x` : '-'}</strong></span>
                                  {pick.dividendYield && (
                                    <>
                                      <span>•</span>
                                      <span className="text-positive font-semibold">Yield {pick.dividendYield}%</span>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* NAVIGASI PAGINATION HARIAN */}
                      {totalDailyPages > 1 && (
                        <div className="pt-2 border-t border-line flex items-center justify-between text-xs text-plain">
                          <span className="text-xs font-medium text-muted">
                            Hal <strong className="text-white">{currentDailyPage}</strong> dari <strong className="text-white">{totalDailyPages}</strong> ({dailyPicks.length} Rekomendasi)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDailyPage((p) => Math.max(1, p - 1));
                                dailyListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              disabled={currentDailyPage <= 1}
                              className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-inset disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs flex items-center gap-0.5 cursor-pointer transition shadow-2xs"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                              Sebelumnya
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDailyPage((p) => Math.min(totalDailyPages, p + 1));
                                dailyListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              disabled={currentDailyPage >= totalDailyPages}
                              className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-inset disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs flex items-center gap-0.5 cursor-pointer transition shadow-2xs"
                            >
                              Berikutnya
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

          </div>

        </div>

      </main>

    </div>
  );
}