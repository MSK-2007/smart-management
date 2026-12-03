import test from 'node:test';
import assert from 'node:assert/strict';

function parseApiResponse(
  rawText: string,
  status: number,
  ok: boolean,
  contentType: string
) {
  let data: { success?: boolean; data?: unknown; error?: string; message?: string };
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

test('Frontend API safety: parses valid JSON success response', () => {
  const res = parseApiResponse('{"success":true,"data":[{"id":"1"}]}', 200, true, 'application/json');
  assert.equal(res.success, true);
  assert.ok(Array.isArray(res.data));
});

test('Frontend API safety: surfaces diagnostic error on Vercel plaintext 500 response', () => {
  assert.throws(
    () => parseApiResponse('A server error has occurred\n\nFUNCTION_INVOCATION_FAILED', 500, false, 'text/plain'),
    /Server returned non-JSON response \(HTTP 500, text\/plain\): A server error has occurred/
  );
});

test('Frontend API safety: surfaces diagnostic error on HTML 404/502 response', () => {
  assert.throws(
    () => parseApiResponse('<!doctype html><html><body>502 Bad Gateway</body></html>', 502, false, 'text/html'),
    /Server returned non-JSON response \(HTTP 502, text\/html\)/
  );
});

test('Frontend API safety: throws backend JSON error message on 403/400', () => {
  assert.throws(
    () => parseApiResponse('{"success":false,"error":"Forbidden: Insufficient privileges"}', 403, false, 'application/json'),
    /Forbidden: Insufficient privileges/
  );
});
