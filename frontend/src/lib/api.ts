/** All traffic to Django goes through here: cookies, the CSRF token and one error shape. */
const ROOT = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

let csrf = "";
export const setCsrf = (token: string) => { csrf = token; };

export class ApiError extends Error {
  status: number;
  code: string;
  errors: Record<string, string>;
  constructor(status: number, body: { message?: string; code?: string; errors?: Record<string, string> }) {
    super(body.message || "Something went wrong. Please try again.");
    this.status = status;
    this.code = body.code ?? "error";
    this.errors = body.errors ?? {};
  }
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal };

export async function api<T>(path: string, { method = "GET", body, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["X-CSRFToken"] = csrf;
  let response: Response;
  try {
    response = await fetch(`${ROOT}/api/${path}`, {
      method, headers, signal, credentials: "include",
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, { message: "We could not reach the kitchen. Check your connection and try again.", code: "offline" });
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  // Some hosts refuse a large upload themselves, with a page instead of our error shape.
  if (response.status === 413 && !data) throw new ApiError(413, { message: "That file is too big for the server. Try a smaller one.", code: "too_big" });
  if (!response.ok) throw new ApiError(response.status, data ?? {});
  return data as T;
}

export const post = <T,>(path: string, body: unknown = {}) => api<T>(path, { method: "POST", body });
export const patch = <T,>(path: string, body: unknown) => api<T>(path, { method: "PATCH", body });
export const remove = <T,>(path: string) => api<T>(path, { method: "DELETE" });

/** Uploads live next to the API, so a relative address needs its host when the two are separate. */
export const fileUrl = (url: string) => (url.startsWith("/") ? ROOT + url : url);
export const apiUrl = (path: string) => `${ROOT}/api/${path}`;
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
