import {getApps, initializeApp} from "firebase-admin/app";
import {FieldValue, getFirestore, QueryDocumentSnapshot} from "firebase-admin/firestore";
import {logger} from "firebase-functions";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {
  CANCELLED,
  isExpiredWaitingBooking,
  WAITING_DEPOSIT,
} from "./reservationPolicy";

if (getApps().length === 0) initializeApp();

const db = getFirestore();
const BATCH_SIZE = 150;

function chunks<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

async function expireBatch(bookings: QueryDocumentSnapshot[]): Promise<void> {
  const batch = db.batch();
  bookings.forEach((booking) => {
    const data = booking.data();
    batch.update(booking.ref, {
      status: CANCELLED,
      cancelReason: "หมดเวลาชำระมัดจำ",
      reservationExpiredAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (Number.isSafeInteger(data.paymentAmountSatang)) {
      batch.delete(db.collection("paymentAmountClaims").doc(String(data.paymentAmountSatang)));
    }
    batch.set(db.collection("auditLogs").doc(`reservation-expired-${booking.id}`), {
      bookingId: booking.id,
      bookingCode: data.bookingCode ?? null,
      action: "status_changed",
      statusText: CANCELLED,
      note: "ยกเลิกอัตโนมัติเมื่อหมดเวลาชำระมัดจำ",
      actorUid: "system",
      actorName: "ระบบล้างรายการหมดเวลา",
      at: FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
}

export async function expireWaitingReservations(nowMs = Date.now()): Promise<number> {
  const snapshot = await db.collection("bookings")
    .where("status", "==", WAITING_DEPOSIT)
    .get();
  const expired = snapshot.docs.filter((booking) =>
    isExpiredWaitingBooking(booking.data(), nowMs)
  );

  for (const group of chunks(expired, BATCH_SIZE)) {
    await expireBatch(group);
  }
  return expired.length;
}

export const expireReservations = onSchedule(
  {
    schedule: "every 1 minutes",
    timeZone: "Asia/Bangkok",
    region: "asia-southeast1",
    maxInstances: 1,
    timeoutSeconds: 60,
    retryCount: 3,
  },
  async () => {
    try {
      const expiredCount = await expireWaitingReservations();
      logger.info("Reservation expiry sweep completed", {expiredCount});
    } catch (error) {
      logger.error("Reservation expiry sweep failed", {error});
      throw error;
    }
  }
);
