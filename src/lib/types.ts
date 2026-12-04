export const CATEGORIES = ['Business', 'Campus', 'Trekking', 'Junior', 'Trolley'] as const;
export type Category = (typeof CATEGORIES)[number];

export type ProductStatus = 'draft' | 'published' | 'hidden';
export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  hidden: 'Hidden',
};

export type AdminRole = 'owner' | 'staff';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  created_at: string;
}

export interface ProductPhoto {
  id: string;
  product_id: string;
  storage_path: string;
  position: number;
  width: number | null;
  height: number | null;
}

export interface Product {
  id: string;
  name: string;
  code: string;
  category: Category;
  description: string;
  status: ProductStatus;
  cover_photo_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  notified_at: string | null;
}
