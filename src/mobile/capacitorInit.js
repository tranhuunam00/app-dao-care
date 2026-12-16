import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;

/**
 * Khởi tạo cấu hình native mobile khi chạy bên trong Capacitor (Android/iOS).
 * An toàn tuyệt đối khi chạy trên trình duyệt web thông thường.
 */
export async function initCapacitorMobile() {
  if (initialized || !Capacitor.isNativePlatform()) {
    return;
  }
  initialized = true;

  document.documentElement.classList.add('capacitor-native');

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: '#f2f6f9' });
    await StatusBar.setStyle({ style: Style.Light });
  } catch {
    // Bỏ qua nếu thiết bị/nền tảng không hỗ trợ tùy chỉnh StatusBar
  }

  try {
    await SplashScreen.hide();
  } catch {
    // Splash screen tự ẩn theo launchAutoHide
  }
}

/**
 * Đăng ký xử lý nút Back phần cứng trên Android theo state điều hướng hiện tại của app.
 */
export function registerAndroidBackHandler(getAction) {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let listenerHandle = null;
  CapApp.addListener('backButton', () => {
    const handled = getAction();
    if (!handled) {
      CapApp.exitApp();
    }
  }).then((handle) => {
    listenerHandle = handle;
  });

  return () => {
    if (listenerHandle) {
      listenerHandle.remove();
    }
  };
}

export function isNativeMobileApp() {
  return Capacitor.isNativePlatform();
}
