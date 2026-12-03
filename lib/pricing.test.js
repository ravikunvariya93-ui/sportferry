import {
  discountPercentOf, discountedPrice, venuePrice,
  hourlyRateFor, baseHourlyRateFor, priceBandIdFor, normalizePriceBands, isWeekend, displayPriceFor,
  priceForPlayers,
} from './pricing';

describe('discountPercentOf', () => {
  test('normalises, clamps to 0–90 and defaults to 0', () => {
    expect(discountPercentOf({ discountPercent: 20 })).toBe(20);
    expect(discountPercentOf({ discountPercent: '15' })).toBe(15);
    expect(discountPercentOf({ discountPercent: 250 })).toBe(90);
    expect(discountPercentOf({ discountPercent: -5 })).toBe(0);
    expect(discountPercentOf({})).toBe(0);
    expect(discountPercentOf(null)).toBe(0);
  });
});

describe('discountedPrice', () => {
  test('applies the percent and rounds to the rupee', () => {
    expect(discountedPrice(1000, 20)).toBe(800);
    expect(discountedPrice(1600, 25)).toBe(1200);
    expect(discountedPrice(999, 10)).toBe(899);
    expect(discountedPrice(0, 50)).toBe(0);
  });
  test('clamps the discount to 0–90', () => {
    expect(discountedPrice(1000, 200)).toBe(100);
    expect(discountedPrice(1000, -10)).toBe(1000);
  });
});

describe('venuePrice', () => {
  test('returns the discounted per-hour rate', () => {
    expect(venuePrice({ pricePerHour: 1600, discountPercent: 25 })).toBe(1200);
    expect(venuePrice({ pricePerHour: 1600 })).toBe(1600);
  });
});

describe('hourlyRateFor — day type and four-hour bands', () => {
  const venue = {
    pricePerHour: 1000, discountPercent: 0,
    pricing: {
      weekdayBands: { '06-10': 1200, '10-14': 1000, '18-22': 1800, '22-02': 2200 },
      weekendBands: { '06-10': 1700, '10-14': 1500, '18-22': 2000, '22-02': 2400 },
    },
  };

  test('weekday uses the weekday rate', () => {
    // 2026-11-18 is a Wednesday.
    expect(baseHourlyRateFor(venue, '2026-11-18', '10:00')).toBe(1000);
  });

  test('weekend uses the weekend rate', () => {
    // 2026-11-21 is a Saturday.
    expect(baseHourlyRateFor(venue, '2026-11-21', '10:00')).toBe(1500);
  });

  test('a band rate applies to every 1-hour slot starting in it and wins over the day type', () => {
    for (const start of ['06:00', '07:00', '08:00', '09:00']) {
      expect(baseHourlyRateFor(venue, '2026-11-18', start)).toBe(1200);
      expect(baseHourlyRateFor(venue, '2026-11-21', start)).toBe(1700);
    }
    expect(baseHourlyRateFor(venue, '2026-11-18', '10:00')).toBe(1000);
    expect(baseHourlyRateFor(venue, '2026-11-18', '18:00')).toBe(1800);
    expect(baseHourlyRateFor(venue, '2026-11-18', '21:00')).toBe(1800);
  });

  test('the 10 PM–2 AM band wraps past midnight', () => {
    for (const start of ['22:00', '23:00', '00:00', '01:00']) {
      expect(baseHourlyRateFor(venue, '2026-11-18', start)).toBe(2200);
      expect(baseHourlyRateFor(venue, '2026-11-21', start)).toBe(2400);
    }
    expect(baseHourlyRateFor(venue, '2026-11-18', '02:00')).toBe(1200);
  });

  test('an unset band falls back to the day rate', () => {
    const v = { pricePerHour: 800, pricing: { weekdayBands: { '06-10': 900 }, weekendBands: { '06-10': 1100 } } };
    expect(baseHourlyRateFor(v, '2026-11-18', '14:00')).toBe(900);
    expect(baseHourlyRateFor(v, '2026-11-21', '14:00')).toBe(1100);
  });

  test('falls back to pricePerHour when tiers are unset', () => {
    expect(baseHourlyRateFor({ pricePerHour: 800, pricing: {} }, '2026-11-21', '10:00')).toBe(800);
  });

  test('falls back to the weekday 06–10 AM rate when weekend bands are unset', () => {
    expect(baseHourlyRateFor({ pricePerHour: 800, pricing: { weekdayBands: { '06-10': 900 } } }, '2026-11-21', '10:00')).toBe(900);
  });

  test('applies the discount to the effective rate', () => {
    const v = {
      pricePerHour: 1000, discountPercent: 10,
      pricing: { weekdayBands: { '06-10': 1000 }, weekendBands: { '06-10': 1500 } },
    };
    expect(hourlyRateFor(v, '2026-11-18', '10:00')).toBe(900);
    expect(hourlyRateFor(v, '2026-11-21', '10:00')).toBe(1350);
  });

  test('maps every start hour to its band and detects weekends', () => {
    expect(priceBandIdFor('06:00')).toBe('06-10');
    expect(priceBandIdFor('09:00')).toBe('06-10');
    expect(priceBandIdFor('10:00')).toBe('10-14');
    expect(priceBandIdFor('13:00')).toBe('10-14');
    expect(priceBandIdFor('14:00')).toBe('14-18');
    expect(priceBandIdFor('18:00')).toBe('18-22');
    expect(priceBandIdFor('22:00')).toBe('22-02');
    expect(priceBandIdFor('01:00')).toBe('22-02');
    expect(priceBandIdFor('02:00')).toBe('02-06');
    expect(priceBandIdFor('05:00')).toBe('02-06');
    expect(priceBandIdFor('')).toBeNull();
    expect(isWeekend('2026-11-21')).toBe(true);
    expect(isWeekend('2026-11-18')).toBe(false);
  });

  test('normalises band rates and rejects negative values', () => {
    expect(normalizePriceBands({ '06-10': '1200', '10-14': -5, '14-18': '' })).toEqual({
      '06-10': 1200, '10-14': null, '14-18': null, '18-22': null, '22-02': null, '02-06': null,
    });
  });
});

describe('priceForPlayers — vendor rate is per 6-player side', () => {
  const venue = {
    pricePerHour: 1200, discountPercent: 0,
    pricing: {
      weekdayBands: { '06-10': 600, '10-14': 1200 },
      weekendBands: { '06-10': 900, '10-14': 1500 },
    },
  };

  test('charges ₹1200 for a 6-player side and ₹2400 for a full 12-player turf', () => {
    expect(priceForPlayers(venue, '2026-11-18', '10:00', 6)).toBe(1200);
    expect(priceForPlayers(venue, '2026-11-18', '10:00', 12)).toBe(2400);
  });

  test('pro-rates partial and group bookings at ₹200 per player', () => {
    expect(priceForPlayers(venue, '2026-11-18', '10:00', 1)).toBe(200);
    expect(priceForPlayers(venue, '2026-11-18', '10:00', 3)).toBe(600);
    expect(priceForPlayers(venue, '2026-11-18', '10:00', 8)).toBe(1600);
  });

  test('uses the date/slot rate and applies discounts and offers', () => {
    expect(priceForPlayers(venue, '2026-11-21', '10:00', 6)).toBe(1500);
    expect(priceForPlayers(venue, '2026-11-18', '06:00', 6)).toBe(600);
    expect(priceForPlayers(venue, '2026-11-21', '09:00', 6)).toBe(900);
    const discounted = { ...venue, discountPercent: 25 };
    expect(priceForPlayers(discounted, '2026-11-18', '10:00', 6)).toBe(900);
  });
});

describe('displayPriceFor', () => {
  test('returns the effective rate, base rate and discount for a slot', () => {
    const v = { pricePerHour: 1000, pricing: { weekdayBands: { '06-10': 1000 } }, discountPercent: 20 };
    expect(displayPriceFor(v, '2026-11-18', '10:00')).toEqual({ finalPrice: 800, basePrice: 1000, discountPct: 20 });
  });

  test('takes the cheapest rate across the day when no slot is given', () => {
    const v = {
      pricePerHour: 1000,
      pricing: { weekdayBands: { '06-10': 1000, '10-14': 2000 } },
      offers: [{ type: 'SPECIAL', active: true, discountPercent: 30 }],
    };
    expect(displayPriceFor(v, '2026-11-18').finalPrice).toBe(700);
  });
});
