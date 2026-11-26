const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api/v1').replace(
  /\/+$/,
  ''
);

export const TOKEN_STORAGE_KEY = 'obra_access_token';

interface FastAPIValidationErrorItem {
  msg?: string;
}

interface FastAPIErrorResponse {
  detail?: string | FastAPIValidationErrorItem[];
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;

  const headers = new Headers(options.headers);

  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormPayload =
    options.body instanceof FormData || options.body instanceof URLSearchParams;

  if (!isFormPayload && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    let detail = 'Sesión expirada o no autorizada. Inicia sesión nuevamente.';
    try {
      const data = (await res.json()) as FastAPIErrorResponse;
      if (typeof data?.detail === 'string' && data.detail.trim()) {
        detail = data.detail;
      }
    } catch {
      // Ignorar si el cuerpo no es JSON válido
    }
    throw new Error(detail);
  }

  if (!res.ok) {
    let detail = `Error en la solicitud (${res.status} ${res.statusText})`;
    try {
      const data = (await res.json()) as FastAPIErrorResponse;
      if (typeof data?.detail === 'string' && data.detail.trim()) {
        detail = data.detail;
      } else if (Array.isArray(data?.detail)) {
        const messages = data.detail
          .map((item) => (typeof item?.msg === 'string' ? item.msg : JSON.stringify(item)))
          .filter(Boolean);
        if (messages.length > 0) {
          detail = messages.join('; ');
        }
      }
    } catch {
      // Ignorar si el cuerpo no es JSON válido
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }

  return (await res.text()) as unknown as T;
}
