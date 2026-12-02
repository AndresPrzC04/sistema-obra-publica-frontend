const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';

export const API_BASE_URL: string = (
  (import.meta.env.VITE_API_URL as string | undefined) ?? DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

export const ACCESS_TOKEN_STORAGE_KEY = 'obra_access_token';
export const SESSION_EXPIRED_EVENT = 'obra:session-expired';
export const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró, inicia sesión nuevamente';

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'method' | 'body'> {
  /** Evita disparar el cierre/redirección de sesión en 401 (p. ej. en /login). */
  skipAuthRedirect?: boolean;
  /** No adjunta el encabezado Authorization aunque exista token almacenado. */
  skipAuthHeader?: boolean;
}

export interface DownloadBlobResult {
  blob: Blob;
  fileName?: string;
  contentType: string;
}

type SessionExpiredListener = (message: string) => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function getAccessToken(): string | null {
  try {
    return (
      sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) ??
      localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  try {
    sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    if (localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) !== null) {
      localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // storage no disponible
  }
}

export function clearAccessToken(): void {
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // storage no disponible
  }
}

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);

  const handleWindowEvent = (event: Event) => {
    const customEvent = event as CustomEvent<{ message?: string }>;
    listener(customEvent.detail?.message ?? SESSION_EXPIRED_MESSAGE);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(SESSION_EXPIRED_EVENT, handleWindowEvent);
  }

  return () => {
    sessionExpiredListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleWindowEvent);
    }
  };
}

function notifySessionExpired(message: string = SESSION_EXPIRED_MESSAGE): void {
  clearAccessToken();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message } })
    );
    return;
  }

  for (const listener of sessionExpiredListeners) {
    listener(message);
  }
}

function buildUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) {
    return endpoint;
  }
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

interface FastApiValidationIssue {
  loc?: unknown[];
  msg?: string;
}

async function extractFastApiError(response: Response): Promise<string> {
  const fallback = `Error de servidor (${response.status} ${response.statusText || 'Error'}).`;

  try {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const payload = (await response.json()) as {
        detail?: string | FastApiValidationIssue[] | Record<string, unknown>;
        message?: string;
      };

      if (typeof payload.detail === 'string' && payload.detail.trim()) {
        return payload.detail.trim();
      }

      if (Array.isArray(payload.detail) && payload.detail.length > 0) {
        const messages = payload.detail
          .map((item) => {
            if (typeof item === 'string') return item;
            if (item && typeof item.msg === 'string') {
              const field =
                Array.isArray(item.loc) && item.loc.length > 0
                  ? `${String(item.loc[item.loc.length - 1])}: `
                  : '';
              return `${field}${item.msg}`;
            }
            return '';
          })
          .filter(Boolean);

        if (messages.length > 0) {
          return messages.join(' · ');
        }
      }

      if (typeof payload.message === 'string' && payload.message.trim()) {
        return payload.message.trim();
      }
    } else {
      const text = (await response.text()).trim();
      if (text) return text;
    }
  } catch {
    // Cuerpo no legible como JSON/texto
  }

  return fallback;
}

function extractFileNameFromDisposition(header: string | null): string | undefined {
  if (!header) return undefined;

  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }

  const asciiMatch = /filename="?([^";\n]+)"?/i.exec(header);
  return asciiMatch?.[1]?.trim() || undefined;
}

async function executeFetch(
  endpoint: string,
  method: string,
  body?: unknown,
  options: ApiRequestOptions = {}
): Promise<Response> {
  const { skipAuthRedirect = false, skipAuthHeader = false, headers: customHeaders, ...rest } =
    options;

  const headers = new Headers(customHeaders);
  const token = skipAuthHeader ? null : getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let preparedBody: BodyInit | undefined;
  if (body instanceof FormData || body instanceof URLSearchParams || typeof body === 'string') {
    preparedBody = body;
  } else if (body instanceof Blob || body instanceof ArrayBuffer) {
    preparedBody = body;
  } else if (body !== undefined && body !== null) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    preparedBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(endpoint), {
      ...rest,
      method,
      headers,
      body: preparedBody,
    });
  } catch {
    throw new ApiError(
      0,
      'No se pudo establecer conexión con el servidor API. Verifica que el backend esté activo.'
    );
  }

  if (response.status === 401) {
    const detail = await extractFastApiError(response);
    if (!skipAuthRedirect) {
      notifySessionExpired(SESSION_EXPIRED_MESSAGE);
      throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
    }
    throw new ApiError(401, detail);
  }

  if (!response.ok) {
    const detail = await extractFastApiError(response);
    throw new ApiError(response.status, detail);
  }

  // Renovación silenciosa de JWT emitido por el backend en respuestas 2xx
  const refreshedToken = response.headers.get('X-Refreshed-Token');
  if (refreshedToken && refreshedToken.trim()) {
    setAccessToken(refreshedToken.trim());
  }

  return response;
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const text = await response.text();
    return (text ? (text as unknown as T) : (undefined as T));
  }

  return (await response.json()) as T;
}

export async function apiGet<T>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
  const response = await executeFetch(endpoint, 'GET', undefined, options);
  return parseJsonResponse<T>(response);
}

export async function apiPost<T>(
  endpoint: string,
  body?: unknown,
  options?: ApiRequestOptions
): Promise<T> {
  const response = await executeFetch(endpoint, 'POST', body, options);
  return parseJsonResponse<T>(response);
}

export async function apiPatch<T>(
  endpoint: string,
  body?: unknown,
  options?: ApiRequestOptions
): Promise<T> {
  const response = await executeFetch(endpoint, 'PATCH', body, options);
  return parseJsonResponse<T>(response);
}

export async function apiDelete<T = void>(
  endpoint: string,
  options?: ApiRequestOptions
): Promise<T> {
  const response = await executeFetch(endpoint, 'DELETE', undefined, options);
  return parseJsonResponse<T>(response);
}

export async function apiUpload<T>(
  endpoint: string,
  formData: FormData,
  options?: ApiRequestOptions
): Promise<T> {
  const response = await executeFetch(endpoint, 'POST', formData, options);
  return parseJsonResponse<T>(response);
}

export async function apiDownloadBlob(
  endpoint: string,
  options?: ApiRequestOptions
): Promise<DownloadBlobResult> {
  const response = await executeFetch(endpoint, 'GET', undefined, options);
  const blob = await response.blob();
  const contentType = response.headers.get('content-type') ?? blob.type;
  const fileName = extractFileNameFromDisposition(response.headers.get('content-disposition'));
  return { blob, fileName, contentType };
}
