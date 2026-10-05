import { onCall, HttpsError } from "firebase-functions/v2/https";
import {logger} from "firebase-functions";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import generatePayload from "promptpay-qr";
import * as QRCode from "qrcode";
import {
  CANCELLED,
  isExpiredWaitingBooking,
  reservationExpiresAtMs,
  RESERVATION_TTL_MS,
  WAITING_DEPOSIT,
} from "./reservationPolicy";

const PROMPTPAY_ID = process.env.PROMPTPAY_ID || "0813689478";

function hash(value: string): number {
  let result = 0;
  for (const char of value) result = (result * 31 + char.charCodeAt(0)) >>> 0;
  return result;
}

function bookingIdOf(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{6,128}$/.test(value)) {
    throw new HttpsError("invalid-argument", "bookingId ไม่ถูกต้อง");
  }
  return value;
}

export const generatePromptPayQR = onCall(
  { region: "asia-southeast1" },
  async (request) => {
    const bookingId = bookingIdOf(request.data?.bookingId);
    const db = getFirestore();
    const ref = db.collection("bookings").doc(bookingId);

    const payment = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        logger.error("PromptPay QR booking was not found", {bookingId});
        throw new HttpsError("not-found", "ไม่พบข้อมูลการจองนี้");
      }
      const booking = snap.data()!;
      if (booking.status !== WAITING_DEPOSIT) {
        throw new HttpsError("failed-precondition", "การจองนี้ไม่ได้อยู่ในสถานะรอมัดจำ");
      }
      const nowMs = Date.now();
      if (isExpiredWaitingBooking(booking, nowMs)) {
        if (Number.isSafeInteger(booking.paymentAmountSatang)) {
          tx.delete(db.collection("paymentAmountClaims").doc(String(booking.paymentAmountSatang)));
        }
        tx.update(ref, {
          status: CANCELLED,
          cancelReason: "หมดเวลาชำระมัดจำ",
          reservationExpiredAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(db.collection("auditLogs").doc(`reservation-expired-${bookingId}`), {
          bookingId,
          bookingCode: booking.bookingCode ?? null,
          action: "status_changed",
          statusText: CANCELLED,
          note: "ยกเลิกอัตโนมัติเมื่อหมดเวลาชำระมัดจำ",
          actorUid: "system",
          actorName: "ระบบสร้าง QR",
          at: FieldValue.serverTimestamp(),
        });
        return { expired: true as const };
      }
      const expiresAtMs = reservationExpiresAtMs(booking) ?? nowMs + RESERVATION_TTL_MS;
      const deposit = Number(booking.expectedDeposit);
      if (!Number.isFinite(deposit) || deposit <= 0) {
        throw new HttpsError("failed-precondition", "ยอดมัดจำไม่ถูกต้อง");
      }
      const base = Math.floor(Math.round(deposit * 100) / 100) * 100;
      if (Number.isSafeInteger(booking.paymentAmountSatang) &&
          Math.floor(booking.paymentAmountSatang / 100) * 100 === base) {
        return { expired: false as const, satang: booking.paymentAmountSatang as number, expiresAtMs };
      }

      const start = hash(bookingId) % 99;
      for (let offset = 0; offset < 99; offset += 1) {
        const candidate = base + ((start + offset) % 99) + 1;
        const claimRef = db.collection("paymentAmountClaims").doc(String(candidate));
        const claim = await tx.get(claimRef);
        if (!claim.exists) {
          tx.create(claimRef, { bookingId, amountSatang: candidate,
            expiresAt: new Date(expiresAtMs), createdAt: FieldValue.serverTimestamp() });
          tx.update(ref, {
            paymentAmountSatang: candidate,
            paymentUniqueAmount: candidate / 100,
            paymentMethod: "promptpay_qr",
            paymentQrGeneratedAt: FieldValue.serverTimestamp(),
            reservationExpiresAt: new Date(expiresAtMs),
            paymentExpiresAt: new Date(expiresAtMs),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { expired: false as const, satang: candidate, expiresAtMs };
        }
      }
      throw new HttpsError("resource-exhausted", "ยอดชำระซ้ำกันมากเกินไป กรุณาติดต่อที่พัก");
    });

    if (payment.expired) {
      throw new HttpsError("failed-precondition", "หมดเวลาชำระเงิน กรุณาทำรายการจองใหม่อีกครั้ง");
    }

    const amount = payment.satang / 100;
    const payload = generatePayload(PROMPTPAY_ID, { amount });
    let qrDataUrl: string;
    try {
      qrDataUrl = await QRCode.toDataURL(payload, { width: 480, margin: 1 });
    } catch (error) {
      logger.error("PromptPay QR image generation failed", {bookingId, error});
      throw new HttpsError("internal", "ไม่สามารถสร้าง QR ได้ กรุณาลองใหม่อีกครั้ง");
    }
    return {
      qrDataUrl,
      amount,
      expiresInSeconds: Math.max(1, Math.ceil((payment.expiresAtMs - Date.now()) / 1000)),
    };
  }
);

// ใช้แทนการเปิด read bookings ให้เว็บไซต์ จึงไม่เผยข้อมูลส่วนตัวของผู้จอง
export const getPublicPaymentStatus = onCall(
  { region: "asia-southeast1" },
  async (request) => {
    const bookingId = bookingIdOf(request.data?.bookingId);
    const db = getFirestore();
    const ref = db.collection("bookings").doc(bookingId);
    const state = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpsError("not-found", "ไม่พบข้อมูลการจองนี้");
      const booking = snap.data()!;
      if (booking.status === "มัดจำแล้ว") return { confirmed: true as const, booking };
      if (booking.status === CANCELLED && booking.cancelReason === "หมดเวลาชำระมัดจำ") {
        return { confirmed: false as const, expired: true as const };
      }
      if (isExpiredWaitingBooking(booking)) {
        if (Number.isSafeInteger(booking.paymentAmountSatang)) {
          tx.delete(db.collection("paymentAmountClaims").doc(String(booking.paymentAmountSatang)));
        }
        tx.update(ref, {
          status: CANCELLED,
          cancelReason: "หมดเวลาชำระมัดจำ",
          reservationExpiredAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(db.collection("auditLogs").doc(`reservation-expired-${bookingId}`), {
          bookingId,
          bookingCode: booking.bookingCode ?? null,
          action: "status_changed",
          statusText: CANCELLED,
          note: "ยกเลิกอัตโนมัติเมื่อหมดเวลาชำระมัดจำ",
          actorUid: "system",
          actorName: "ระบบตรวจสถานะการชำระเงิน",
          at: FieldValue.serverTimestamp(),
        });
        return { confirmed: false as const, expired: true as const };
      }
      return { confirmed: false as const, expired: false as const };
    });
    if (!state.confirmed) return state;

    const booking = state.booking;
    const dateText = (value: unknown): string | null => {
      if (typeof value === "string") return value.slice(0, 10);
      if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
        return (value as { toDate(): Date }).toDate().toISOString().slice(0, 10);
      }
      return null;
    };
    const numberOrNull = (value: unknown): number | null => {
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    };

    // ส่งเฉพาะสรุปที่ลูกค้าต้องใช้ ไม่ส่งชื่อ เบอร์โทร หรือหมายเหตุส่วนตัว
    return {
      confirmed: true,
      booking: {
        bookingCode: typeof booking.bookingCode === "string" ? booking.bookingCode : null,
        roomName: typeof booking.roomName === "string" ? booking.roomName :
          (typeof booking.room === "string" ? booking.room :
            (typeof booking.room?.name === "string" ? booking.room.name : null)),
        checkInDate: dateText(booking.checkInDate ?? booking.checkIn),
        checkOutDate: dateText(booking.checkOutDate ?? booking.checkOut),
        nights: numberOrNull(booking.nights),
        guests: numberOrNull(booking.guests ?? booking.guestCount),
        total: numberOrNull(booking.total ?? booking.totalPrice),
        paidDeposit: numberOrNull(booking.paidDeposit ?? booking.expectedDeposit),
      },
    };
  }
);
