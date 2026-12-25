import type { EventItem } from "../types";

function displayPhone(phone: string) {
  const indian = phone.replace(/[\s()-]/g, "").match(/^(?:\+?91)?([6-9]\d{9})$/);
  return indian ? `+91 ${indian[1]}` : phone;
}

/** WhatsApp and Call buttons for bookings; each appears only when its number is filled in. */
export function ContactButtons({ event }: { event: EventItem }) {
  const { whatsapp_number: whatsapp, call_number: call } = event;
  if (!whatsapp && !call) return null;
  const message = encodeURIComponent(`Hi, I'd like to book for ${event.title}.`);
  return (
    <div className="film-contact">
      <p className="eyebrow">VIP / VVIP reservations — text us</p>
      {whatsapp && <a className="btn btn-gold" href={`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${message}`} target="_blank" rel="noopener noreferrer">WhatsApp us <span aria-hidden="true">↗</span></a>}
      {call && <a className="btn btn-ghost" href={`tel:${call}`}>Call {displayPhone(call)}</a>}
    </div>
  );
}
