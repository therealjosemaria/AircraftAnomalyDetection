import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);

// This host permits curl's HTTPS transport but native Node HTTPS times out.
// Both transports preserve status and response headers; no shell interpolation.
export async function publicRequest(url: string): Promise<Response> {
  if (process.env.AIRCRAFT_HTTP_TRANSPORT === 'fetch')
    return fetch(url, { signal: AbortSignal.timeout(12000) });
  const { stdout } = await execute(
    'curl',
    [
      '--silent',
      '--show-error',
      '--location',
      '--include',
      '--max-time',
      '15',
      '--user-agent',
      'FlightObservatory/0.1 research MVP',
      url,
    ],
    { maxBuffer: 5_000_000, timeout: 17000 },
  );
  const boundary = stdout.lastIndexOf('\r\n\r\n');
  if (boundary < 0) throw new Error('Invalid HTTPS response');
  const headersText = stdout.slice(0, boundary),
    body = stdout.slice(boundary + 4);
  const finalHeaders = headersText.slice(headersText.lastIndexOf('HTTP/'));
  const lines = finalHeaders.split('\r\n');
  const status = Number(lines[0].split(' ')[1]);
  if (!Number.isInteger(status) || status < 100 || status > 599)
    throw new Error('Invalid HTTP status');
  const headers = new Headers();
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(':');
    if (colon > 0) headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
  }
  // curl may decode transport bytes; these headers must not be reused as byte counts.
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('transfer-encoding');
  return new Response(body, { status, headers });
}
