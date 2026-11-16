import type {
  ActivationStatus,
  ListResult,
  Teacher,
} from "@/lib/admin-api";
import { DEFAULT_PAGE_LIMIT } from "@/lib/admin-ui";

export const ACTIVATION_STATUS_FILTERS: readonly {
  value: "" | ActivationStatus;
  label: string;
}[] = [
  { value: "", label: "Todos" },
  { value: "active", label: "Activados" },
  { value: "revoked", label: "Revocados" },
  { value: "released", label: "Liberados" },
  { value: "expired", label: "Vencidos" },
];

export interface DeviceListFilters {
  status: "" | ActivationStatus;
  licenseId?: string;
  teacherId?: string;
  offset: number;
  limit?: number;
}

export interface DeviceListQuery {
  limit: number;
  offset: number;
  status?: ActivationStatus;
  licenseId?: string;
  teacherId?: string;
}

export function parseActivationStatusFilter(
  value: string | null | undefined,
): "" | ActivationStatus {
  if (!value) return "";
  const found = ACTIVATION_STATUS_FILTERS.find((filter) => filter.value === value);
  return found ? found.value : "";
}

export function parseIdFilter(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= 100 ? trimmed : undefined;
}

export function buildDeviceListQuery(filters: DeviceListFilters): DeviceListQuery {
  const query: DeviceListQuery = {
    limit: filters.limit ?? DEFAULT_PAGE_LIMIT,
    offset: Math.max(0, filters.offset),
  };
  if (filters.status) query.status = filters.status;
  if (filters.licenseId) query.licenseId = filters.licenseId;
  if (filters.teacherId) query.teacherId = filters.teacherId;
  return query;
}

export interface DeviceDirectory {
  teachers: Teacher[];
  hasMore: boolean;
}

export type ListTeachersFn = (params: {
  limit: number;
  offset: number;
}) => Promise<ListResult<Teacher>>;

export async function loadDeviceTeacherDirectory(
  listTeachers: ListTeachersFn,
  maxPages = 3,
): Promise<DeviceDirectory> {
  const teachers: Teacher[] = [];
  let hasMore = false;
  for (let page = 0; page < Math.max(1, maxPages); page += 1) {
    const result = await listTeachers({
      limit: 100,
      offset: page * 100,
    });
    teachers.push(...result.items);
    hasMore = result.page.hasMore;
    if (!hasMore) break;
  }
  return { teachers, hasMore };
}
