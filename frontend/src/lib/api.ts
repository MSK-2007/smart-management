import { supabase } from './supabase.js';
import { ApiResponse } from '@smart-queue/shared';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

async function getAuthHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return {};
  return {
    Authorization: `Bearer ${token}`,
  };
}

export function parseApiResponse<T>(
  rawText: string,
  status: number,
  ok: boolean,
  contentType: string
): ApiResponse<T> {
  let data: ApiResponse<T> & { error?: string; message?: string };
  try {
    data = rawText ? JSON.parse(rawText) : { success: ok };
  } catch {
    const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
    throw new Error(
      `Server returned non-JSON response (HTTP ${status}${contentType ? `, ${contentType}` : ''}): ${snippet || 'Empty response'}`
    );
  }

  if (!ok) {
    throw new Error(data.error || data.message || `Request failed with HTTP ${status}`);
  }

  return data;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const authHeaders = await getAuthHeader();
  const headers = {
    'Content-Type': 'application/json',
    ...authHeaders,
    ...(options.headers || {}),
  };

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (networkErr: any) {
    throw new Error(
      `Unable to reach API server (${API_BASE_URL}): ${networkErr?.message || 'Network error'}`
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const rawText = await response.text();
  return parseApiResponse<T>(rawText, response.status, response.ok, contentType);
}

export const api = {
  get: <T>(endpoint: string) => apiRequest<T>(endpoint, { method: 'GET' }),
  post: <T>(endpoint: string, body: unknown) =>
    apiRequest<T>(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(endpoint: string, body: unknown) =>
    apiRequest<T>(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(endpoint: string) => apiRequest<T>(endpoint, { method: 'DELETE' }),
};
