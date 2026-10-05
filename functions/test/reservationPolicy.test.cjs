const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  CANCELLED,
  isExpiredWaitingBooking,
  reservationExpiresAtMs,
  RESERVATION_TTL_MS,
  WAITING_DEPOSIT,
} = require('../lib/reservationPolicy.js');

test('new waiting bookings expire at their explicit reservation deadline', () => {
  const booking = {status: WAITING_DEPOSIT, reservationExpiresAt: new Date('2026-10-05T00:03:00Z')};
  assert.equal(isExpiredWaitingBooking(booking, Date.parse('2026-10-05T00:02:59Z')), false);
  assert.equal(isExpiredWaitingBooking(booking, Date.parse('2026-10-05T00:03:00Z')), true);
});

test('legacy waiting bookings fall back to createdAt plus the shared TTL', () => {
  const booking = {status: WAITING_DEPOSIT, createdAt: '2026-10-05T00:00:00.000Z'};
  assert.equal(reservationExpiresAtMs(booking), Date.parse('2026-10-05T00:00:00Z') + RESERVATION_TTL_MS);
  assert.equal(isExpiredWaitingBooking(booking, Date.parse('2026-10-05T00:04:00Z')), true);
});

test('paid and cancelled bookings never expire through the waiting rule', () => {
  const expired = {createdAt: '2026-10-05T00:00:00.000Z'};
  assert.equal(isExpiredWaitingBooking({...expired, status: 'มัดจำแล้ว'}, Date.parse('2026-10-05T01:00:00Z')), false);
  assert.equal(isExpiredWaitingBooking({...expired, status: CANCELLED}, Date.parse('2026-10-05T01:00:00Z')), false);
});
