import { io } from 'socket.io-client';
import { API_ORIGIN, getAuthToken } from '../services/api';

let socketInstance = null;
let socketToken = null;

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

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
