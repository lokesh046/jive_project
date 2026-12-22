export interface Artist {
  name: string;
  role: string;
  photo_url: string;
  bio: string;
  link: string;
}

export type EventStatus = "draft" | "published";

export interface EventItem {
  slug: string;
  title: string;
  description: string;
  start_at: string;
  timezone: string;
  image_url: string;
  venue_name: string;
  address: string;
  map_link: string;
  ticket_url: string;
  artists: Artist[];
  rules: string[];
  venue_about: string;
  venue_images: string[];
  venue_captions: string[];
  category: string;
  tags: string[];
}

export interface AdminEvent extends EventItem {
  id: number;
  ticket_clicks: number;
  status: EventStatus;
  created_at: string;
  updated_at: string;
}

export interface EventInput {
  title: string;
  description: string;
  start_at: string;
  timezone: string;
  image_url: string;
  venue_name: string;
  address: string;
  map_link: string;
  ticket_url: string;
  artists: Artist[];
  rules: string[];
  venue_about: string;
  venue_images: string[];
  venue_captions: string[];
  category: string;
  tags: string[];
  status: EventStatus;
}
