export type ServiceStatus = 'pending' | 'approved' | 'rejected' | 'hidden';
export type Pricing = 'free' | 'freemium' | 'paid';
export type Platform = 'web' | 'android' | 'ios' | 'pc' | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type BrowseSort = 'latest' | 'popular';

export interface Category {
  id: number;
  slug: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface Service {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  tagline: string;
  url: string;
  url_normalized: string;
  category_id: number;
  description: string | null;
  logo_url: string | null;
  screenshots: string[];
  maker_name: string | null;
  maker_sns: string | null;
  pricing: Pricing | null;
  platforms: string[];
  status: ServiceStatus;
  reject_reason: string | null;
  is_featured: boolean;
  views_count: number;
  clicks_count: number;
  likes_count: number;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
}

export interface ServiceWithCategory extends Service {
  category?: Pick<Category, 'id' | 'slug' | 'name'> | null;
}

export interface ServiceReport {
  id: number;
  service_id: string;
  reporter_id: string | null;
  reason: string;
  detail: string | null;
  status: ReportStatus;
  created_at: string;
  service?: { id: string; slug: string; name: string; status?: ServiceStatus } | null;
}

/** Shape returned by the `admin_stats()` RPC (schema.sql §8). */
export interface AdminStats {
  services_total: number;
  services_pending: number;
  services_approved: number;
  services_rejected: number;
  services_hidden: number;
  likes_total: number;
  views_total: number;
  clicks_total: number;
  visitors_today: number;
  visitors_total: number;
  views_today: number;
  clicks_today: number;
  reports_open: number;
  users_total: number;
}

/** Developer profile (schema.sql §12). One row per auth user. */
export interface Profile {
  id: string;
  display_name: string;
  bio: string;
  website_url: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Minimal comment author profile. */
export interface CommentAuthor {
  display_name: string;
  avatar_url: string | null;
}

/** Service detail page comment (schema.sql §14). `parent_id` is null for top-level comments; replies are one level deep. */
export interface ServiceComment {
  id: string;
  service_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  updated_at: string;
}

/** Payload sent to `services` insert or `update_my_service` RPC. */
export interface ServicePayload {
  name: string;
  tagline: string;
  url: string;
  category_id: number;
  description: string | null;
  logo_url: string | null;
  screenshots: string[];
  maker_name: string | null;
  maker_sns: string | null;
  pricing: Pricing | null;
  platforms: string[];
}
