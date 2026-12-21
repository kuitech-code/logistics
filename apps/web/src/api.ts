type ApiResult<T> = {
  data?: T;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
  };
  error?: {
    message?: string;
    fields?: Record<string, string[] | undefined>;
  };
};

type ApiRequestOptions = {
  method?: string;
  body?: unknown;
  accessToken?: string;
  includePagination?: boolean;
};

type ApiPage<T> = {
  data: T;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
};

const apiBaseUrl = import.meta.env.DEV
  ? ""
  : (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(
      /\/$/,
      "",
    );

export const apiDisplayTarget =
  import.meta.env.VITE_API_URL || "proxied through Vite";

export function apiRequest(
  path: string,
  options: ApiRequestOptions & { method: "DELETE" },
): Promise<void>;
export function apiRequest<T>(
  path: string,
  options: ApiRequestOptions & { includePagination: true },
): Promise<{
  data: T;
  pagination: { page: number; pageSize: number; total: number };
}>;
export function apiRequest<T>(
  path: string,
  options?: ApiRequestOptions,
): Promise<T>;
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T | ApiPage<T> | void> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  if (response.status === 204) {
    return;
  }
  const result = (await response.json()) as ApiResult<T>;
  if (!response.ok) {
    const validationMessages = Object.entries(result.error?.fields ?? {})
      .filter((entry) => (entry[1]?.length ?? 0) > 0)
      .map(([field]) => {
        switch (field) {
          case "email":
            return "Enter a valid email address.";
          case "fullName":
            return "Enter your name using 2 to 120 characters.";
          case "password":
            return "Password must be at least 12 characters and include an uppercase letter, a lowercase letter, and a number.";
          case "phone":
            return "Enter a Kenyan phone number like 0712345678 or +254712345678.";
          default:
            return `${field} is invalid.`;
        }
      });
    const message =
      result.error?.message ?? `Request failed (${response.status})`;
    throw new Error(
      validationMessages.length > 0
        ? `${message} ${validationMessages.join(" ")}`
        : message,
    );
  }
  if (result.data === undefined) {
    throw new Error("The request returned an unexpected response.");
  }
  if (options.includePagination) {
    if (!result.pagination) {
      throw new Error("The request returned unexpected trip information.");
    }
    return { data: result.data, pagination: result.pagination };
  }
  return result.data;
}

export function getApiErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}
