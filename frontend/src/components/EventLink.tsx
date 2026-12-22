import { type ComponentProps, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import type { EventItem } from "../types";

type Props = Omit<ComponentProps<typeof Link>, "to" | "state"> & { event: EventItem };

/** Keep native link behavior; add a page reveal where View Transitions are supported. */
export function EventLink({ event, onClick, ...props }: Props) {
  const navigate = useNavigate();
  const to = `/events/${event.slug}`;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (props.target && props.target !== "_self")) return;
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    const disc = e.currentTarget.querySelector<HTMLElement>(".event-disc")
      ?? document.querySelector<HTMLElement>("[data-disc-flight-image]")
      ?? document.querySelector<HTMLElement>(".showcase-poster.is-active .event-disc");
    if (disc) disc.style.viewTransitionName = "selected-disc";
    const transition = document.startViewTransition(() => {
      flushSync(() => navigate(to, { state: { event } }));
    });
    const clear = () => disc?.style.removeProperty("view-transition-name");
    void transition.finished.then(clear, clear);
  };
  return <Link {...props} to={to} state={{ event }} onClick={open} />;
}
