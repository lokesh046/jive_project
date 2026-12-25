export interface Artist {
  name: string;
  role: string;
  photo_url: string;
  bio: string;
  link: string;
}

export type EventStatus = "draft" | "published";
export type DisplayObject = "cd" | "vinyl" | "cassette" | "ticket" | "card";

export interface EventItem {
  display_object?: DisplayObject;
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
  whatsapp_number?: string;
  call_number?: string;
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
  display_object: DisplayObject;
  title: string;
  description: string;
  start_at: string;
  timezone: string;
  image_url: string;
  venue_name: string;
  address: string;
  map_link: string;
  ticket_url: string;
  whatsapp_number?: string;
  call_number?: string;
  artists: Artist[];
  rules: string[];
  venue_about: string;
  venue_images: string[];
  venue_captions: string[];
  category: string;
  tags: string[];
  status: EventStatus;
}

export interface ContactInput { name: string; email: string; phone: string; category: string; message: string; website: string }
export interface ContactMessage { id: number; name: string; email: string; phone: string; category: string; message: string; emailed: boolean; created_at: string }
