"""Insert sample events (idempotent). Run: python -m app.seed"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models import Event, EventStatus

SAMPLES = [
    ("summer-music-festival", "Summer Music Festival", 20, 18, "City Park Arena", "Hyderabad", "https://picsum.photos/seed/music/2048/2048",
     "Live bands and DJs across two stages, food stalls and a family lawn."),
    ("tech-innovators-meetup", "Tech Innovators Meetup", 34, 10, "Convention Centre", "Bengaluru", "https://picsum.photos/seed/tech/2048/2048",
     "Talks, demos and networking with founders and engineers. Lunch included."),
    ("street-food-carnival", "Street Food Carnival", 47, 16, "Riverside Grounds", "Chennai", "https://picsum.photos/seed/food/2048/2048",
     "60+ stalls of regional street food, cooking contests and kids' activities."),
]


def run() -> None:
    IST = ZoneInfo("Asia/Kolkata")
    now = datetime.now(IST)
    with SessionLocal() as db:
        for slug, title, days, hour, venue, city, img, desc in SAMPLES:
            if db.scalar(select(Event).where(Event.slug == slug)):
                continue
            start = (now + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
            db.add(Event(
                slug=slug, title=title, description=desc, start_at=start, image_url=img,
                venue_name=venue, address=city,
                map_link=f"https://www.google.com/maps/search/?api=1&query={venue.replace(' ', '+')}+{city}",
                ticket_url=f"https://example.com/book/{slug}", status=EventStatus.published,
            ))
        db.commit()
    print("Seeded.")


if __name__ == "__main__":
    run()
