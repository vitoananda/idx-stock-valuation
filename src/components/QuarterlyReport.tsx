'use client';

import { useEffect, useState } from 'react';
import { fields, metrics, type Quarter } from '@/lib/quarterly';

function formatValue(value: number | undefined, eps: boolean) {
  if (value === undefined) return '–';
  const amount = eps ? value : value / 1_000_000;
  return amount.toLocaleString('id-ID', {
    maximumFractionDigits: eps ? 6 : 2,
    ...(amount !== 0 && Math.abs(amount) < 0.01 ? { maximumSignificantDigits: 3 } : {}),
  });
}

export function QuarterlyReport({ ticker }: { ticker: string }) {
  const [rows, setRows] = useState<Quarter[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/stock/${encodeURIComponent(ticker)}/quarterly`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(setRows)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [ticker, attempt]);

  return (
    <section id="quarterly" className="min-w-0 rounded-lg border border-line bg-surface p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-white">Laporan keuangan per kuartal</h2>
      <div aria-live="polite" className="mt-2 text-xs text-plain">
        {failed ? (
          <p>Laporan {ticker} gagal dimuat.{' '}
            <button className="cursor-pointer font-semibold text-accent underline"
              onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
              Coba lagi
            </button>
          </p>
        ) : !rows ? <p>Memuat laporan {ticker}…</p>
          : !rows.length ? <p>Yahoo Finance belum menyediakan laporan kuartalan {ticker}.</p>
          : (
            <>
              <p>Bandingkan hasil setiap tiga bulan, mulai dari kuartal terbaru. Nilai dalam jutaan sesuai mata uang di tiap kolom, kecuali laba per saham.</p>
              <div className="my-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Perbandingan kuartal">
                <table aria-label={`Laporan kuartalan ${ticker}`} className="w-full text-right tabular-nums">
                  <thead className="bg-inset text-white">
                    <tr>
                      <th scope="col" className="sticky left-0 bg-inset p-2 text-left">{ticker}</th>
                      {rows.map(({ date, currency }) => (
                        <th key={date + currency} scope="col" className="whitespace-nowrap px-3 py-2">
                          Q{Math.ceil(Number(date.slice(5, 7)) / 3)} {date.slice(0, 4)}
                          <span className="block font-normal text-muted">{currency}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {fields.filter(field => rows.some(row => row.values[field] !== undefined)).map(field => (
                      <tr key={field} className="border-t border-line">
                        <th scope="row" className="sticky left-0 min-w-32 bg-surface p-2 text-left font-medium">
                          {metrics[field]}
                        </th>
                        {rows.map(({ date, currency, values }) => (
                          <td key={date + currency} className="whitespace-nowrap px-3 py-2 text-white">
                            {formatValue(values[field], field === 'BasicEPS')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs">Data dari Yahoo Finance. Q1 mencakup Januari–Maret, Q2 April–Juni, Q3 Juli–September, dan Q4 Oktober–Desember. Tanda “–” berarti data tidak tersedia.</p>
            </>
          )}
      </div>
    </section>
  );
}
