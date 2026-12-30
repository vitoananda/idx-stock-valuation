import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFundamentalValuation as value, quoteFundamentals } from '../src/lib/valuation.ts';

test('15% discount and premium boundaries use the same fair value', () => {
  const at = price => value({ price, eps: 120, bvps: 1000 });
  assert.equal(at(850).fairPrice, 1000);
  assert.equal(at(850).buyLimit, 850);
  assert.equal(at(850).status, 'undervalued');
  assert.equal(at(851).status, 'fair');
  assert.equal(at(1150).status, 'expensive');
  assert.equal(at(1150).marginOfSafety, -15);
});

test('growth requires reinvestment and fair value is independent of the quote', () => {
  const inputs = { eps: 200, bvps: 1000 };
  const result = value({ ...inputs, price: 1600 });
  assert.equal(result.fairPrice, 2000);
  assert.equal(result.buyLimit, 1700);
  assert.equal(result.marginOfSafety, 20);
  assert.ok(result.low < result.fairPrice && result.high > result.fairPrice);
  assert.equal(value({ ...inputs, price: 3000 }).fairPrice, result.fairPrice);
});

test('missing earnings and losses do not produce a buy signal', () => {
  for (const eps of [null, 0, -25, NaN, Infinity]) {
    const result = value({ price: 100, eps, bvps: 10000 });
    assert.equal(result.status, 'unavailable');
    assert.equal(result.marginOfSafety, null);
    assert.equal(result.buyLimit, null);
  }
});

test('low returns or unavailable equity receive no growth premium', () => {
  for (const bvps of [5000, null, 0, -100]) {
    assert.equal(value({ price: 100, eps: 12, bvps }).fairPrice, 100);
  }
});

test('USD book value is converted once and quote EPS stays in IDR', () => {
  const quote = { financialCurrency: 'USD', bookValue: 1.75, epsTrailingTwelveMonths: 5 };
  assert.deepEqual(quoteFundamentals(quote, 16000), { eps: 5, bvps: 28000 });
  assert.equal(quoteFundamentals(quote, null).bvps, null);
});

test('BBCA sample preserves precision until the buy limit is floored', () => {
  const result = value({ price: 5750, eps: 489.22, bvps: 2307.191 });
  assert.equal(result.buyLimit, 4217);
  assert.equal(result.marginOfSafety, -15.9);
});
