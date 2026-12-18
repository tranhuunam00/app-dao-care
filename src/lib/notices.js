/**
 * Chuông thông báo của app người bệnh: lưu các sự kiện quan trọng nhận qua realtime
 * (bác sĩ gọi, cuộc gọi nhỡ, tin nhắn bác sĩ, buổi khám kết thúc) để xem lại trong chuông.
 * Lưu theo tài khoản trên máy (chỉ nội dung ngắn, không phải hồ sơ bệnh án).
 */
import { readLocal, writeLocal } from './localStore';

const KEY = 'notices';
const EVENT = 'dcare:notices';
const MAX = 40;

export function readNotices() {
  const list = readLocal(KEY, []);
  return Array.isArray(list) ? list : [];
}

function save(list) {
  writeLocal(KEY, list.slice(0, MAX));
  window.dispatchEvent(new Event(EVENT));
}

/** kind: CALL_INCOMING | CALL_MISSED | CALL_ENDED | CHAT */
export function pushNotice(notice) {
  const item = {
    id: notice.id || `${notice.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: notice.at || new Date().toISOString(),
    read: false,
    ...notice,
  };
  // Gộp tin nhắn liên tiếp cùng hội thoại cho gọn chuông
  const list = readNotices().filter(
    (n) =>
      n.id !== item.id &&
      !(item.kind === 'CHAT' && n.kind === 'CHAT' && !n.read && n.conversationId === item.conversationId),
  );
  save([item, ...list]);
  return item;
}

export function markNoticesRead() {
  save(readNotices().map((n) => ({ ...n, read: true })));
}

export function unreadNoticeCount() {
  return readNotices().filter((n) => !n.read).length;
}

export function subscribeNotices(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
