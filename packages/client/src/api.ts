export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: { path: string }[] = [],
  ) {
    super(message);
  }
}

const GENERIC = 'Something went wrong. Please try again.';

/** Calls the API on this origin. Returns the whole envelope, or undefined for an empty reply. */
async function request(path: string, init: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, 'OFFLINE', 'We could not reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return undefined;
  // A proxy or crashed server can answer with something that is not JSON.
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    throw new ApiError(res.status, json?.error?.code ?? 'UNKNOWN', json?.error?.message ?? GENERIC, json?.error?.fields);
  }
  return json;
}

export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const json = await request(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return json?.data as T;
}

/** One page of a cursor-paged list. With `search`, the page is asked for by POST with that body. */
export async function apiPage<T>(path: string, cursor?: string, search?: object) {
  const query = cursor && !search ? `${path.includes('?') ? '&' : '?'}cursor=${cursor}` : '';
  const json = await request(
    path + query,
    search ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...search, cursor }) } : { method: 'GET' },
  );
  return { items: json.data as T[], nextCursor: (json.meta.nextCursor ?? undefined) as string | undefined };
}

/** Sends a file as the request body, which is what the upload routes expect. */
export async function upload(path: string, file: File) {
  await request(path, { method: 'POST', headers: { 'content-type': file.type }, body: file });
}
