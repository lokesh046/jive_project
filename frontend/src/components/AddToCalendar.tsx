import type { EventItem } from "../types";
import { downloadIcs, googleCalendarUrl, outlookCalendarUrl } from "../lib/calendar";
import { eventPageUrl } from "../lib/links";
import { Menu } from "./Menu";

export function AddToCalendar({ event }: { event: EventItem }) {
  return (
    <Menu label="Add to calendar">
      {(close) => {
        const page = eventPageUrl(event.slug);
        return (
          <>
            <a href={googleCalendarUrl(event, page)} target="_blank" rel="noopener noreferrer" onClick={close}>Google Calendar</a>
            <a href={outlookCalendarUrl(event, page)} target="_blank" rel="noopener noreferrer" onClick={close}>Outlook</a>
            <button type="button" onClick={() => { downloadIcs(event, page); close(); }}>Apple Calendar / other (.ics)</button>
          </>
        );
      }}
    </Menu>
  );
}
