package com.dcare.homecare;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            // JS gọi window.DCareAudio.setSpeakerphone(true) khi vào phòng khám từ xa
            webView.addJavascriptInterface(new CallAudioBridge(this), "DCareAudio");
        }
    }

    /**
     * WebRTC trong WebView chạy ở chế độ "cuộc gọi" nên Android mặc định phát ra loa trong (áp tai):
     * người bệnh cầm máy nhìn màn hình sẽ không nghe thấy bác sĩ. Bridge này bật loa ngoài.
     */
    static class CallAudioBridge {
        private final Context context;

        CallAudioBridge(Context context) {
            this.context = context.getApplicationContext();
        }

        private AudioManager audio() {
            return (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        }

        @JavascriptInterface
        public void setSpeakerphone(boolean on) {
            AudioManager am = audio();
            if (am == null) return;
            if (on) {
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    for (AudioDeviceInfo device : am.getAvailableCommunicationDevices()) {
                        if (device.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            am.setCommunicationDevice(device);
                            break;
                        }
                    }
                } else {
                    am.setSpeakerphoneOn(true);
                }
                int max = am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
                int cur = am.getStreamVolume(AudioManager.STREAM_VOICE_CALL);
                if (cur < max * 0.6) {
                    am.setStreamVolume(AudioManager.STREAM_VOICE_CALL, (int) Math.ceil(max * 0.8), 0);
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    am.setSpeakerphoneOn(false);
                }
            }
        }

        @JavascriptInterface
        public void reset() {
            AudioManager am = audio();
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice();
            } else {
                am.setSpeakerphoneOn(false);
            }
            am.setMode(AudioManager.MODE_NORMAL);
        }
    }
}
