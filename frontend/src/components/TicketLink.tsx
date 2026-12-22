import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { trackTicketClick } from "../api/client";
import type { EventItem } from "../types";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel"> & { event: Pick<EventItem, "slug" | "ticket_url"> };

/** The "Get tickets" link: opens the seller in a new tab and counts the click for the admin. */
export function TicketLink({ event, onClick, onAuxClick, ...props }: Props) {
  return (
    <a
      {...props}
      href={event.ticket_url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e: MouseEvent<HTMLAnchorElement>) => { onClick?.(e); trackTicketClick(event.slug); }}
      // a middle-click opens the link in a new tab without firing "click"
      onAuxClick={(e: MouseEvent<HTMLAnchorElement>) => { onAuxClick?.(e); if (e.button === 1) trackTicketClick(event.slug); }}
    />
  );
}
