export type VideoStatus = 'published' | 'draft';

export type AdPlacement =
  | 'home_banner'
  | 'home_infeed'
  | 'watch_below_player'
  | 'watch_sidebar'
  | 'trending_banner';

export type AdFormat = 'auto' | 'horizontal' | 'rectangle' | 'fluid';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  video_count?: number;
  created_at?: string;
}

export interface VideoItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category_id: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
  video_path: string;
  video_url: string;
  thumbnail_path: string;
  thumbnail_url: string;
  duration_seconds: number;
  file_size_bytes: number;
  mime_type: string;
  view_count: number;
  is_featured: boolean;
  status: VideoStatus;
  created_at: string;
  updated_at: string;
}

export interface Advertisement {
  id: string;
  name: string;
  placement: AdPlacement;
  ad_slot_id: string;
  format: AdFormat;
  is_active: boolean;
  updated_at?: string;
}

export interface SiteSettings {
  site_name: string;
  site_tagline: string;
  adsense_publisher_id: string;
  adsense_approved: string;
  adsense_enabled: string;
  contact_email: string;
  max_upload_mb: string;
  footer_text: string;
  [key: string]: string;
}

export interface AdminUser {
  email: string;
  role: 'admin' | 'super_admin';
}

export interface AuthStatus {
  mode: 'supabase' | 'local';
  needsSetup: boolean;
  envConfigured: boolean;
  adminEmailRestricted?: boolean;
  supabaseConfigured?: boolean;
  supabaseSchemaReady?: boolean;
  supabaseError?: string | null;
  authenticated: boolean;
  admin: AdminUser | null;
}

export interface DashboardStats {
  totals: {
    total_videos: number;
    published_videos: number;
    draft_videos: number;
    total_views: number;
    total_storage_bytes: number;
    unread_messages: number;
  };
  last7Days: Array<{ day: string; count: number }>;
  topVideos: VideoItem[];
  categoryBreakdown: Array<{ name: string; video_count: number; total_views: number }>;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface BootstrapPayload {
  settings: SiteSettings;
  categories: Category[];
  advertisements: Advertisement[];
  maxUploadMb: number;
  mode: 'supabase' | 'local';
}
