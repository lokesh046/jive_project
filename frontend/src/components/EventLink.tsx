import { type ComponentProps, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { ProgrammeReturn } from "./AllExperiencesLink";
import type { EventItem } from "../types";

type Props = Omit<ComponentProps<typeof Link>, "to" | "state"> & { event: EventItem };

/** Keep native link behavior; add a page reveal where View Transitions are supported. */
export function EventLink({ event, onClick, ...props }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const to = `/events/${event.slug}`;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (props.target && props.target !== "_self")) return;
    e.preventDefault();
    const programmeReturn: ProgrammeReturn | undefined = location.pathname === "/" && e.currentTarget.closest("#events")
      ? { url: location.pathname + location.search, scrollY: window.scrollY, itemId: event.slug }
      : (location.state as { programmeReturn?: ProgrammeReturn } | null)?.programmeReturn;
    const state = { event, programmeReturn };
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      navigate(to, { state });
      return;
    }
    const galleryArt = Array.from(document.querySelectorAll<HTMLElement>("[data-event-artwork]")).find((el) => el.dataset.eventArtwork === event.slug && el.getClientRects().length > 0);
    const disc = e.currentTarget.querySelector<HTMLElement>("[data-event-artwork], .event-disc")
      ?? galleryArt
      ?? document.querySelector<HTMLElement>("[data-disc-flight-image]")
      ?? document.querySelector<HTMLElement>(".showcase-poster.is-active .event-disc");
    if (disc) disc.style.viewTransitionName = "selected-disc";
    const transition = document.startViewTransition(() => {
      flushSync(() => navigate(to, { state }));
    });
    const clear = () => disc?.style.removeProperty("view-transition-name");
    void transition.finished.then(clear, clear);
  };
  return <Link {...props} to={to} state={{ event }} onClick={open} />;
}
