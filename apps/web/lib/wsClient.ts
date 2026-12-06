/**
 * WebSocket client helpers for /ws/voice and /ws/dashboard
 */

export function getWsBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_GATEWAY_WS_URL) {
    return process.env.NEXT_PUBLIC_GATEWAY_WS_URL;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // If running in development with standard port 3000, gateway is on 8080
    if (window.location.port === '3000') {
      return `${proto}//${window.location.hostname}:8080`;
    }
    return `${proto}//${window.location.host}`;
  }
  return 'ws://localhost:8080';
}

export function getHttpBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_GATEWAY_HTTP_URL) {
    return process.env.NEXT_PUBLIC_GATEWAY_HTTP_URL;
  }
  if (typeof window !== 'undefined') {
    if (window.location.port === '3000') {
      return `${window.location.protocol}//${window.location.hostname}:8080`;
    }
    return `${window.location.protocol}//${window.location.host}`;
  }
  return 'http://localhost:8080';
}
