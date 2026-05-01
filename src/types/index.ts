export interface NavItem {
  label: string;
  href: string;
  icon?: React.ComponentType<{ className?: string | undefined }>;
  badge?: string | number;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export interface ActionState {
  error?: string | Record<string, string[]>;
  success?: boolean;
  message?: string;
}

export interface PaginatedResponse<T> {
  records: T[];
  total: number;
  page: number;
  limit: number;
}
