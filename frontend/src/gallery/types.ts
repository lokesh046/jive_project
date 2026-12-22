export interface GalleryItem {
  id: string;
  label: string;        // big title, e.g. artist name
  kicker?: string;      // small line above the title, e.g. role
  description?: string; // shown in the detail overlay
  image: string;
  href?: string;        // optional external link (e.g. artist Instagram)
}
