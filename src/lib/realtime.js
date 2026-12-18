import { io } from 'socket.io-client';
import { API_ORIGIN, apiService, getAuthToken } from '../services/api';

let socketInstance = null;
let socketToken = null;

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

let iceCache = null;

/**
 * Lấy STUN/TURN từ máy chủ (TURN cấu hình qua env backend). Thiếu TURN thì gọi qua 4G/NAT
 * thường không có tiếng/hình nên luôn ưu tiên cấu hình máy chủ, lỗi mạng mới dùng STUN mặc định.
 */
export async function getIceServers() {
  if (iceCache) return iceCache;
  try {
    const res = await apiService.getIceServers();
    if (Array.isArray(res?.iceServers) && res.iceServers.length) {
      iceCache = res.iceServers;
      return iceCache;
    }
  } catch {
    /* dùng STUN mặc định */
  }
  return ICE_SERVERS;
}

export function connectRealtimeSocket() {
  const token = getAuthToken();
  if (!token) return null;
  if (socketInstance && socketToken === token) {
    if (!socketInstance.connected) socketInstance.connect();
    return socketInstance;
  }
  if (socketInstance) {
    socketInstance.disconnect();
  }
  socketToken = token;
  socketInstance = io(API_ORIGIN || window.location.origin, {
    path: '/api/v1/socket.io',
    transports: ['websocket', 'polling'],
    auth: { token },
    autoConnect: true,
  });
  return socketInstance;
}

export function disconnectRealtimeSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketToken = null;
  }
}
