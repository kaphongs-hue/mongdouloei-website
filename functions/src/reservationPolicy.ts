export const WAITING_DEPOSIT = "รอมัดจำ";
export const CANCELLED = "ยกเลิกแล้ว";
export const RESERVATION_TTL_MS = 3 * 60 * 1000;

type TimestampLike = {
  toMillis?: () => number;
  toDate?: () => Date;
  seconds?: number;
};

function timestampMs(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" || typeof value === "number") {
    const millis = new Date(value).getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (!value || typeof value !== "object") return null;
  const timestamp = value as TimestampLike;
  if (typeof timestamp.toMillis === "function") {
    const millis = timestamp.toMillis();
    return Number.isFinite(millis) ? millis : null;
  }
  if (typeof timestamp.toDate === "function") {
    const millis = timestamp.toDate().getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (Number.isFinite(timestamp.seconds)) return Number(timestamp.seconds) * 1000;
  return null;
}

export function reservationExpiresAtMs(booking: Record<string, unknown>): number | null {
  const explicit = timestampMs(booking.reservationExpiresAt ?? booking.paymentExpiresAt);
  if (explicit !== null) return explicit;
  const createdAt = timestampMs(booking.createdAt);
  return createdAt === null ? null : createdAt + RESERVATION_TTL_MS;
}

export function isExpiredWaitingBooking(
  booking: Record<string, unknown>,
  nowMs = Date.now(),
): boolean {
  if (booking.status !== WAITING_DEPOSIT) return false;
  const expiresAt = reservationExpiresAtMs(booking);
  return expiresAt !== null && expiresAt <= nowMs;
}
