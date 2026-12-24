export interface PaginatedOutput<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export function paginate<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedOutput<T> {
  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
