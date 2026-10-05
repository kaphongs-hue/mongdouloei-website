const endpoint = "https://asia-southeast1-booking-f90a4.cloudfunctions.net/checkRoomAvailability";

function bangkokDate(daysFromToday) {
  const date = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

const response = await fetch(endpoint, {
  method: "POST",
  headers: {"content-type": "application/json"},
  body: JSON.stringify({
    data: {
      checkInDate: bangkokDate(1),
      checkOutDate: bangkokDate(2),
    },
  }),
});

if (!response.ok) {
  throw new Error(`Booking smoke check failed with HTTP ${response.status}`);
}

const body = await response.json();
if (!Array.isArray(body?.result?.occupiedRoomNames) ||
    !Array.isArray(body?.result?.promotions)) {
  throw new Error("Booking smoke check returned an unexpected response");
}

console.log("Booking production smoke check passed");
