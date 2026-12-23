import { Link, useLocation } from "react-router-dom";
import type { ReactNode } from "react";

export type ProgrammeReturn = { url: string; scrollY: number; itemId: string };

export function AllExperiencesLink({ children, className }: { children: ReactNode; className?: string }) {
  const { state } = useLocation();
  const back = (state as { programmeReturn?: ProgrammeReturn } | null)?.programmeReturn;
  return <Link className={className} to={back?.url ?? "/#events"} state={back ? { restoreProgramme: back } : undefined}>{children}</Link>;
}
