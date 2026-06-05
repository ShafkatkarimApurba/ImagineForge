/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Drop-in fetch replacement that routes requests through the secure backend proxy
 * to prevent CORS/preflight roadblocks on third-party APIs.
 */
export async function safeFetch(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: any;
  } = {}
): Promise<Response> {
  const proxyUrl = '/api/proxy';
  
  // If the target is already a local api path, write the request directly
  if (url.startsWith('/') || url.startsWith('http://localhost') || url.startsWith('https://localhost')) {
    return fetch(url, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.body
    });
  }

  // Otherwise, proxy it server-side
  const payload = {
    url,
    method: options.method || 'GET',
    headers: options.headers || {},
    body: options.body,
  };

  const response = await fetch(proxyUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  return response;
}
