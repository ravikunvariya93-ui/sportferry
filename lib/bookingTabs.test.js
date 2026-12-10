import { BOOKING_TABS, bookingTabQuery } from './bookingTabs';
import { getISTDayRange } from './ist';

const day = getISTDayRange('2026-12-10');
const at2037 = new Date('2026-12-10T15:07:00Z');
const at2330 = new Date('2026-12-10T18:00:00Z');

function matches(clause, booking) {
  return Object.entries(clause).every(([field, condition]) => {
    if (field === '$or') return condition.some(part => matches(part, booking));
    if (field === '$and') return condition.every(part => matches(part, booking));
    const value = booking[field];
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([op, target]) => {
        if (op === '$in') return target.includes(value);
        if (op === '$lte') return value <= target;
        if (op === '$lt') return value < target;
        if (op === '$gte') return value >= target;
        if (op === '$gt') return value > target;
        if (op === '$ne') return value !== target;
        return false;
      });
    }
    return value === condition;
  });
}

function tabsFor(booking, now) {
  return BOOKING_TABS.filter((key) => {
    const query = bookingTabQuery(key, now);
    return query && matches(query, booking);
  });
}

describe('admin booking tabs', () => {
  const base = { status: 'CONFIRMED', date: day.startUTC };

  test('at 20:37 IST each booking falls into exactly one tab', () => {
    expect(tabsFor({ ...base, startTime: '20:00', endTime: '21:00' }, at2037)).toEqual(['ACTIVE']);
    expect(tabsFor({ ...base, startTime: '21:00', endTime: '22:00' }, at2037)).toEqual(['UPCOMING']);
    expect(tabsFor({ ...base, startTime: '19:00', endTime: '20:00' }, at2037)).toEqual(['COMPLETED']);
    expect(tabsFor({ ...base, status: 'CANCELLED', startTime: '20:00', endTime: '21:00' }, at2037)).toEqual(['CANCELLED']);
  });

  test('future and past dates keep their single tab', () => {
    const tomorrow = new Date(day.startUTC.getTime() + 86400000);
    const yesterday = new Date(day.startUTC.getTime() - 86400000);
    expect(tabsFor({ ...base, date: tomorrow, startTime: '06:00', endTime: '07:00' }, at2037)).toEqual(['UPCOMING']);
    expect(tabsFor({ ...base, date: yesterday, startTime: '20:00', endTime: '21:00' }, at2037)).toEqual(['COMPLETED']);
  });

  test('the 23:00–00:00 slot stays active through 23:59 IST', () => {
    expect(tabsFor({ ...base, startTime: '23:00', endTime: '00:00' }, at2330)).toEqual(['ACTIVE']);
    expect(tabsFor({ ...base, startTime: '22:00', endTime: '23:00' }, at2330)).toEqual(['COMPLETED']);
    expect(tabsFor({ ...base, startTime: '23:00', endTime: '00:00' }, at2037)).toEqual(['UPCOMING']);
  });
});
