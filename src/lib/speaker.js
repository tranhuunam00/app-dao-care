/**
 * Định tuyến âm thanh cuộc gọi ra LOA NGOÀI trên app Android.
 * WebView phát WebRTC ở chế độ "cuộc gọi" nên mặc định ra loa trong (áp tai) — đặt máy xuống là
 * không nghe thấy bác sĩ. Bridge native `DCareAudio` khai báo trong MainActivity.java.
 * Trình duyệt web thường không có bridge: bỏ qua.
 */
export function setSpeakerphone(on) {
  try {
    window.DCareAudio?.setSpeakerphone?.(!!on);
  } catch {
    /* web: không cần */
  }
}

export function resetCallAudio() {
  try {
    window.DCareAudio?.reset?.();
  } catch {
    /* web: không cần */
  }
}
