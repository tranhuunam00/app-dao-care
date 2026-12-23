import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, MessageSquare, Mic, MicOff, Monitor, PhoneOff, Star, Video, VideoOff, Volume2 } from 'lucide-react';
import { useApp } from '../AppContext';
import { Avatar, Sheet } from '../components/ui';
import { CallChatPanel } from '../components/CallChat';
import { usePatientData } from '../lib/usePatientData';
import { bpStatus, pulseStatus, spo2Status } from '../lib/health';
import { dayMonth, formatCallTimer, hhmm, parseDateKey, shortDay } from '../lib/format';
import { apiService } from '../services/api';
import { connectRealtimeSocket, createPeerConnection, getIceServers } from '../lib/realtime';
import { resetCallAudio, setSpeakerphone } from '../lib/speaker';
import { pushNotice } from '../lib/notices';
import { startRingbackTone, stopRingbackTone, unlockRingbackAudio } from '../lib/callTone';
import TelehealthConsentGate from '../components/TelehealthConsentGate';

const RATING_TAGS = ['Bác sĩ tận tâm', 'Âm thanh/hình nét', 'Giải thích dễ hiểu', 'Đúng giờ hẹn'];

/**
 * Phòng khám từ xa khớp UI Design + WebRTC P2P thật 2 chiều qua Socket.IO signaling:
 * - PiP camera người bệnh (preview & gửi track sang bác sĩ)
 * - Khung chính hiển thị video trực tiếp của bác sĩ khi peer kết nối (fallback ảnh tĩnh phòng chờ)
 * - Panel "ĐANG CHIA SẺ MÀN HÌNH": kết quả XN mới nhất / chỉ số khám gần nhất + HA + Ảnh triệu chứng
 */
/** Phải đồng ý khám từ xa (mục 3.2) rồi mới mở phòng gọi */
export default function VideoVisit() {
  return (
    <TelehealthConsentGate>
      <VideoCall />
    </TelehealthConsentGate>
  );
}

function VideoCall() {
  const { patient, back, toast } = useApp();
  const { visits, appointments, upcoming, careTeam } = usePatientData(patient);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(true);
  const [labItems, setLabItems] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [previewImgs, setPreviewImgs] = useState(false);
  const [session, setSession] = useState(null);
  const [peerConnected, setPeerConnected] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [hasCamera, setHasCamera] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingTags, setRatingTags] = useState(['Bác sĩ tận tâm']);
  const [ratingComment, setRatingComment] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const everConnectedRef = useRef(false);
  const endingRef = useRef(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [peerLeft, setPeerLeft] = useState(false);
  const [endedBy, setEndedBy] = useState('');
  // Bác sĩ có gửi tiếng / hình không (máy bác sĩ thiếu micro → báo rõ thay vì im lặng)
  const [remoteMedia, setRemoteMedia] = useState({ audio: true, video: true });
  const [liveDoctorName, setLiveDoctorName] = useState('');
  const [liveDoctorStaffId, setLiveDoctorStaffId] = useState(null);
  const [chatUnread, setChatUnread] = useState(0);
  const remoteAudioRef = useRef(null);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const pcRef = useRef(null);

  const remote = upcoming && (upcoming.visitMode === 'REMOTE' || /\[Từ xa\]/.test(upcoming.notes || '')) ? upcoming : null;
  const latestVisit = visits.find((v) => v.bloodPressure || v.pulse || v.spo2) || visits[0];
  const latestBpVisit = visits.find((v) => v.bloodPressure);
  const doctorName = liveDoctorName || remote?.doctor?.fullName || careTeam.doctor?.fullName || 'Bác sĩ gia đình';
  const doctorAvatar = remote?.doctor?.avatarUrl || careTeam.doctor?.avatarUrl || '/illustrations/video-doctor.png';
  const status = endedBy
    ? `${endedBy} đã kết thúc buổi khám`
    : peerConnected
    ? `${formatCallTimer(elapsedSec)} · Kết nối ổn định`
    : peerLeft
      ? 'Bác sĩ tạm rời phòng · đang chờ vào lại'
    : remote
      ? `Lịch ${shortDay(parseDateKey(remote.appointmentDate))} · ${hhmm(remote.startTime)}`
      : session?.roomCode
        ? `Phòng ${session.roomCode} · Chờ bác sĩ`
        : 'Đang mở phòng...';
  const symptomImages =
    (upcoming?.symptomImages?.length
      ? upcoming.symptomImages
      : appointments?.find((a) => a.symptomImages?.length)?.symptomImages) || [];

  useEffect(() => {
    if (!latestVisit?.id) return;
    let cancelled = false;
    apiService
      .getVisitOrder(latestVisit.id)
      .then((o) => {
        if (cancelled) return;
        const doneLabs = (o?.items || []).filter((i) => i.status !== 'CANCELLED' && i.resultNotes);
        setLabItems(doneLabs.slice(0, 3));
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [latestVisit?.id]);

  // Mở phiên khám từ xa & khởi tạo WebRTC + Camera/Mic cục bộ
  useEffect(() => {
    if (!patient?.id) return undefined;
    let active = true;
    let socket;
    let activeRoom = null;
    let onConnect;
    let onPeerJoined;
    let onOffer;
    let onAnswer;
    let onIce;
    let onPeerLeft;
    let onEnded;
    let iceServers = null;
    // ICE candidate đến trước khi có remote description → giữ lại, áp dụng sau (tránh rơi mất)
    let pendingIce = [];
    const flushIce = async (pc) => {
      const list = pendingIce;
      pendingIce = [];
      for (const c of list) {
        await pc.addIceCandidate(new RTCIceCandidate(c)).catch((err) => console.warn('[webrtc] addIceCandidate', err));
      }
    };

    const cleanupMedia = () => {
      pcRef.current?.close();
      pcRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    };

    // Phát tiếng bác sĩ qua thẻ <audio> riêng (video để muted): không phụ thuộc khung video
    // có đang hiển thị hay không, và báo rõ khi trình duyệt chặn tự phát âm thanh.
    const playRemoteAudio = (stream) => {
      const el = remoteAudioRef.current;
      if (!el || !stream) return;
      if (el.srcObject !== stream) el.srcObject = stream;
      el.muted = false;
      el.volume = 1;
      const p = el.play?.();
      if (p?.then) {
        p.then(() => active && setAudioBlocked(false)).catch(() => active && setAudioBlocked(true));
      }
    };

    const ensurePeer = (roomCode, sock) => {
      if (pcRef.current) return pcRef.current;
      const pc = createPeerConnection(iceServers);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }
      // Không có mic/camera vẫn nhận được tiếng & hình bác sĩ (tránh offer rỗng không kết nối)
      ['audio', 'video'].forEach((kind) => {
        if (!pc.getTransceivers().some((t) => (t.sender.track?.kind || t.receiver.track?.kind) === kind)) {
          pc.addTransceiver(kind, { direction: 'recvonly' });
        }
      });
      pc.onicecandidate = (e) => {
        if (e.candidate) sock.emit('rtc:ice', { roomCode, candidate: e.candidate });
      };
      pc.ontrack = (e) => {
        const stream = e.streams[0] || new MediaStream([e.track]);
        if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== stream) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play?.().catch(() => {});
        }
        playRemoteAudio(stream);
        // "Đã kết nối" chỉ bật khi ICE nối thật (onconnectionstatechange)
        if (active) setPeerLeft(false);
      };
      const readRemoteMedia = () => {
        const sends = (kind) =>
          pc.getTransceivers().some(
            (t) => (t.receiver.track?.kind === kind) && ['sendrecv', 'recvonly'].includes(t.currentDirection),
          );
        if (active) setRemoteMedia({ audio: sends('audio'), video: sends('video') });
      };
      pc.onconnectionstatechange = () => {
        console.info('[webrtc] connectionState', pc.connectionState);
        if (pc.connectionState === 'connected') {
          readRemoteMedia();
          if (active) {
            setPeerConnected(true);
            setPeerLeft(false);
          }
        } else if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
          if (active) setPeerConnected(false);
        }
      };
      pc.onsignalingstatechange = () => {
        if (pc.signalingState === 'stable' && pc.connectionState === 'connected') readRemoteMedia();
      };
      pcRef.current = pc;
      return pc;
    };

    const acquireMedia = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) {
          setMediaError('Thiết bị/trình duyệt chưa hỗ trợ Camera & Micro tại địa chỉ này (cần HTTPS hoặc bản App mới).');
        }
        return null;
      }
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: true,
        });
        if (active) {
          setHasCamera(stream.getVideoTracks().length > 0);
          setMediaError('');
        }
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (active) {
            setHasCamera(false);
            setMediaError('Chưa bật được Camera — đang gọi bằng Micro (kiểm tra quyền Camera trên điện thoại).');
          }
        } catch {
          if (active) {
            setHasCamera(false);
            setMediaError('Không có quyền Camera & Micro. Vui lòng cấp quyền cho ứng dụng rồi bấm "Thử bật lại Camera".');
          }
        }
      }
      if (stream) {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return null;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play?.().catch(() => {});
        }
        if (pcRef.current) {
          const senders = pcRef.current.getSenders();
          stream.getTracks().forEach((track) => {
            if (!senders.some((s) => s.track?.kind === track.kind)) {
              pcRef.current.addTrack(track, stream);
            }
          });
        }
      }
      return stream;
    };

    const startCall = async () => {
      try {
        // Mở phòng & báo bác sĩ NGAY (không để lỗi quyền camera làm kẹt không gọi được bác sĩ)
        const sessPromise = apiService.getOrOpenTelehealthSession(patient.id);
        const icePromise = getIceServers();
        setSpeakerphone(true);
        await acquireMedia();
        iceServers = await icePromise;
        const sess = await sessPromise;
        if (!active) return;
        setSession(sess);
        activeRoom = sess.roomCode;

        socket = connectRealtimeSocket();
        if (!socket) return;

        onConnect = () => {
          if (!active) return;
          socket.emit('rtc:join', { roomCode: sess.roomCode }, async (ack) => {
            const staffPeer = ack?.peers?.find((p) => p.roleName && p.roleName !== 'PATIENT');
            if (staffPeer?.displayName && active) setLiveDoctorName(staffPeer.displayName);
            if (staffPeer?.staffId && active) setLiveDoctorStaffId(staffPeer.staffId);
            if (ack?.peersInRoom > 0) {
              try {
                // Vào lại phòng (mất mạng / đổi hồ sơ): bỏ kết nối cũ, dựng mới cho sạch
                if (pcRef.current && pcRef.current.signalingState !== 'stable') {
                  pcRef.current.close();
                  pcRef.current = null;
                }
                const pc = ensurePeer(sess.roomCode, socket);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.emit('rtc:offer', { roomCode: sess.roomCode, sdp: offer });
              } catch (err) {
                console.error('[webrtc] Tạo offer thất bại', err);
              }
            }
          });
        };

        onPeerJoined = (peer) => {
          if (peer?.roleName && peer.roleName !== 'PATIENT' && peer.displayName && active) setLiveDoctorName(peer.displayName);
          if (peer?.roleName && peer.roleName !== 'PATIENT' && peer.staffId && active) setLiveDoctorStaffId(peer.staffId);
          // Chỉ bên mới tham gia phòng (peersInRoom > 0) phát offer trước để tránh WebRTC glare
          ensurePeer(sess.roomCode, socket);
        };

        onOffer = async ({ sdp }) => {
          try {
            const pc = ensurePeer(sess.roomCode, socket);
            // Va chạm offer (cả 2 cùng gửi): app giữ offer của mình, máy bác sĩ sẽ nhường
            if (pc.signalingState !== 'stable') return;
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushIce(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('rtc:answer', { roomCode: sess.roomCode, sdp: answer });
          } catch (err) {
            console.error('[webrtc] Xử lý offer thất bại', err);
          }
        };

        onAnswer = async ({ sdp }) => {
          try {
            const pc = pcRef.current;
            if (pc && pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushIce(pc);
            }
          } catch (err) {
            console.error('[webrtc] Xử lý answer thất bại', err);
          }
        };

        onIce = async ({ candidate }) => {
          if (!candidate) return;
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) {
            pendingIce.push(candidate);
            return;
          }
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch((err) => console.warn('[webrtc] addIceCandidate', err));
        };

        onPeerLeft = () => {
          pendingIce = [];
          if (active) {
            setPeerConnected(false);
            setPeerLeft(true);
          }
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
          if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
          pcRef.current?.close();
          pcRef.current = null;
        };

        // Bác sĩ (hoặc máy khác trong hộ) bấm Kết thúc: thoát cuộc gọi trên app luôn
        onEnded = (payload) => {
          if (!active || endingRef.current) return;
          if (payload?.roomCode && payload.roomCode !== sess.roomCode) return;
          endingRef.current = true;
          stopRingbackTone();
          cleanupMedia();
          resetCallAudio();
          setPeerConnected(false);
          const who = payload?.endedByRole === 'STAFF' ? payload?.endedByName || 'Bác sĩ' : 'Người nhà';
          setEndedBy(who);
          pushNotice({
            kind: 'CALL_ENDED',
            title: `${who} đã kết thúc buổi khám từ xa`,
            body: payload?.durationSeconds ? `Thời lượng ${formatCallTimer(payload.durationSeconds)}` : `Phòng ${sess.roomCode}`,
            read: true,
          });
          toast(`${who} đã kết thúc buổi khám từ xa.`);
          if (everConnectedRef.current) setRatingOpen(true);
          else back();
        };

        if (socket.connected) onConnect();
        socket.on('connect', onConnect);
        socket.on('rtc:peer-joined', onPeerJoined);
        socket.on('rtc:offer', onOffer);
        socket.on('rtc:answer', onAnswer);
        socket.on('rtc:ice', onIce);
        socket.on('rtc:peer-left', onPeerLeft);
        socket.on('rtc:ended', onEnded);
      } catch {
        /* giữ chế độ phòng chờ khi offline */
      }
    };

    startCall();

    return () => {
      active = false;
      stopRingbackTone();
      if (socket) {
        if (activeRoom) socket.emit('rtc:leave', { roomCode: activeRoom });
        if (onConnect) socket.off('connect', onConnect);
        if (onPeerJoined) socket.off('rtc:peer-joined', onPeerJoined);
        if (onOffer) socket.off('rtc:offer', onOffer);
        if (onAnswer) socket.off('rtc:answer', onAnswer);
        if (onIce) socket.off('rtc:ice', onIce);
        if (onPeerLeft) socket.off('rtc:peer-left', onPeerLeft);
        if (onEnded) socket.off('rtc:ended', onEnded);
      }
      cleanupMedia();
      resetCallAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id]);

  const unmuteRemote = () => {
    unlockRingbackAudio();
    setSpeakerphone(true);
    const el = remoteAudioRef.current;
    if (!el) return;
    el.muted = false;
    el.play?.().then(() => setAudioBlocked(false)).catch(() => toast('Chưa phát được âm thanh — kiểm tra âm lượng điện thoại.'));
  };

  // Tiếng "tút... tút..." nhạc chờ trong lúc đợi bác sĩ bắt máy
  useEffect(() => {
    if (session?.roomCode && !peerConnected && !endedBy) {
      startRingbackTone();
      return () => stopRingbackTone();
    }
    stopRingbackTone();
    return undefined;
  }, [session?.roomCode, peerConnected, endedBy]);

  const retryMedia = async () => {
    unlockRingbackAudio();
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Thiết bị không hỗ trợ Camera/Mic tại địa chỉ này.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: true,
      });
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = stream;
      setHasCamera(stream.getVideoTracks().length > 0);
      setMediaError('');
      setCam(true);
      setMic(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play?.().catch(() => {});
      }
      if (pcRef.current && session?.roomCode) {
        stream.getTracks().forEach((track) => {
          const existing = pcRef.current.getSenders().find((s) => s.track?.kind === track.kind);
          if (existing) existing.replaceTrack(track);
          else pcRef.current.addTrack(track, stream);
        });
        const offer = await pcRef.current.createOffer();
        await pcRef.current.setLocalDescription(offer);
        connectRealtimeSocket()?.emit('rtc:offer', { roomCode: session.roomCode, sdp: offer });
      }
    } catch {
      toast('Chưa cấp quyền Camera/Micro trên thiết bị.');
    }
  };

  // Bật / tắt mic & cam trên track thật
  useEffect(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = mic;
    });
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = cam;
    });
    if (session?.roomCode) {
      connectRealtimeSocket()?.emit('rtc:media-state', {
        roomCode: session.roomCode,
        mic,
        cam,
      });
    }
  }, [mic, cam, session?.roomCode]);

  // Bộ đếm thời gian cuộc gọi trực tiếp (mm:ss) khi kết nối với bác sĩ
  useEffect(() => {
    if (!peerConnected) return;
    everConnectedRef.current = true;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [peerConnected]);

  // Bác sĩ nhắn / gửi tệp khi khung chat đang đóng → báo số tin mới trên nút Nhắn tin
  useEffect(() => {
    if (chatOpen) {
      setChatUnread(0);
      return undefined;
    }
    const sock = connectRealtimeSocket();
    if (!sock) return undefined;
    const onMsg = (payload) => {
      const msg = payload?.message || payload;
      const conv = payload?.conversation;
      if (!msg || msg.senderRole === 'PATIENT' || (conv && conv.patientId !== patient?.id)) return;
      setChatUnread((n) => n + 1);
      toast(`${msg.senderName || 'Bác sĩ'}: ${msg.attachments?.length ? 'đã gửi một tệp' : String(msg.content || '').slice(0, 60)}`);
    };
    sock.on('chat:message', onMsg);
    return () => sock.off('chat:message', onMsg);
  }, [chatOpen, patient?.id, toast]);

  const endAndLeave = async () => {
    if (ratingOpen) return back();
    endingRef.current = true;
    stopRingbackTone();
    if (session?.id && !endedBy) {
      await apiService.endTelehealthSession(session.id).catch(() => { });
    }
    if (everConnectedRef.current && session?.id && !ratingOpen) {
      setRatingOpen(true);
      return;
    }
    back();
  };

  const submitRating = async () => {
    setSavingRating(true);
    try {
      await apiService.rateConsultation({
        patientId: patient.id,
        doctorId: remote?.doctorId || careTeam.doctor?.id || undefined,
        appointmentId: remote?.id || undefined,
        telehealthSessionId: session?.id || undefined,
        rating: ratingStars,
        tags: ratingTags,
        comment: ratingComment.trim() || undefined,
      });
      toast('Cảm ơn bạn đã đánh giá buổi tư vấn!');
    } catch {
      /* bỏ qua lỗi mạng khi rời phòng */
    } finally {
      setSavingRating(false);
      back();
    }
  };

  const cells = labItems.length
    ? labItems.map((i) => ({
      label: i.service?.name || i.serviceName || 'Xét nghiệm',
      value: String(i.resultNotes).slice(0, 18),
      high: /cao|tăng|dương tính|vượt/i.test(String(i.resultNotes)),
    }))
    : latestVisit
      ? [
        { label: 'Huyết áp', value: latestVisit.bloodPressure || '--', high: bpStatus(latestVisit.bloodPressure, patient.dob) === 'high' },
        { label: 'Nhịp tim', value: latestVisit.pulse || '--', high: pulseStatus(latestVisit.pulse, patient.dob) === 'high' },
        { label: 'SpO2', value: latestVisit.spo2 ? `${latestVisit.spo2}%` : '--', high: spo2Status(latestVisit.spo2) === 'high' },
      ]
      : [];

  return (
    <div className="video">
      <div className="video__stage">
        <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
        <video
          ref={remoteVideoRef}
          className="video__remote"
          autoPlay
          playsInline
          muted
          style={{ display: peerConnected && remoteMedia.video ? 'block' : 'none' }}
        />
        {!(peerConnected && remoteMedia.video) && (
          <img src={doctorAvatar} alt="" draggable={false} referrerPolicy="no-referrer" />
        )}

        <div className="video__top">
          <button type="button" className="icon-btn" onClick={endAndLeave} aria-label="Rời phòng">
            <ChevronLeft size={21} />
          </button>
          <div style={{ minWidth: 0 }}>
            <b>{doctorName}</b>
            <small>{status}</small>
          </div>
          <span className={`video__status${peerConnected || remote ? '' : ' is-waiting'}`}>
            {peerConnected ? 'Đang kết nối' : remote ? 'Đang khám' : 'Phòng chờ'}
          </span>
        </div>

        {peerConnected && !remoteMedia.audio && (
          <div className="video__unmute video__unmute--info" role="status">
            Bác sĩ chưa bật micro — bạn chưa nghe được tiếng. Có thể nhắn tin trong lúc chờ.
          </div>
        )}
        {peerConnected && remoteMedia.audio && audioBlocked && (
          <button type="button" className="video__unmute" onClick={unmuteRemote}>
            <Volume2 size={18} /> Chạm để nghe tiếng bác sĩ
          </button>
        )}

        <div className="video__pip" aria-label="Camera của bạn">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            poster={patient.avatarUrl || undefined}
            style={{ display: cam && hasCamera ? 'block' : 'none' }}
          />
          {(!cam || !hasCamera) && <Avatar patient={patient} size={56} />}
        </div>
      </div>

      <div className="video__sheet">
        <div className="sheet__grip" />
        {chatOpen && (
          <CallChatPanel
            patient={patient}
            doctorStaffId={liveDoctorStaffId || careTeam.doctor?.id || null}
            doctorName={doctorName}
            onClose={() => setChatOpen(false)}
          />
        )}
        {!chatOpen && sharing && (
          <section className="card" style={{ padding: 14 }}>
            <div className="card__head" style={{ marginBottom: 4 }}>
              <span className="eyebrow" style={{ color: 'var(--teal)' }}>
                Đang chia sẻ màn hình
              </span>
              {latestVisit && <span className="hint">{dayMonth(new Date(latestVisit.createdAt))}</span>}
            </div>
            <b style={{ display: 'block', marginBottom: 8 }}>{labItems.length ? 'Kết quả cận lâm sàng gần nhất' : 'Chỉ số lần khám gần nhất'}</b>
            {cells.length ? (
              <div className="lab-grid">
                {cells.map((c) => (
                  <div key={c.label} className={`lab-cell${c.high ? ' is-high' : ''}`}>
                    <small>{c.label}</small>
                    <b>{c.value}</b>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>Chưa có chỉ số. Bác sĩ sẽ hỏi trực tiếp trong buổi tư vấn.</p>
            )}
          </section>
        )}

        {!chatOpen && (
        <div className="video__meta-duo">
          <div className="card" style={{ padding: 12 }}>
            <small className="hint" style={{ display: 'block' }}>HA gửi trước buổi khám</small>
            <b style={{ fontSize: 18, color: bpStatus(latestBpVisit?.bloodPressure, patient.dob) === 'high' ? 'var(--red)' : 'var(--text)' }}>
              {latestBpVisit?.bloodPressure || '--/--'}
            </b>
          </div>
          <button
            type="button"
            className="card"
            style={{ padding: 12, textAlign: 'left' }}
            onClick={() => (symptomImages.length ? setPreviewImgs(true) : toast('Chưa có ảnh triệu chứng gửi trước buổi khám.'))}
          >
            <small className="hint" style={{ display: 'block' }}>Ảnh triệu chứng</small>
            <b style={{ fontSize: 18 }}>{symptomImages.length ? `${symptomImages.length} ảnh` : '0 ảnh'}</b>
          </button>
        </div>
        )}

        <p className="hint" style={{ textAlign: 'center', margin: 0 }}>
          {mediaError ? (
            <>
              <span style={{ color: 'var(--red)', fontWeight: 600 }}>{mediaError}</span>{' '}
              <button type="button" className="link-btn" onClick={retryMedia}>Thử bật lại Camera</button>
            </>
          ) : peerConnected ? (
            'Âm thanh & hình ảnh WebRTC đang truyền trực tiếp giữa bạn và bác sĩ.'
          ) : session?.roomCode ? (
            `Đang đổ chuông tới phòng khám (Phòng ${session.roomCode}) — bác sĩ sẽ tham gia ngay.`
          ) : (
            'Đang kết nối máy chủ khám từ xa...'
          )}
        </p>

        <div className="video__controls">
          <button
            type="button"
            className={`round-btn${mic ? '' : ' is-on'}`}
            onClick={() => {
              unlockRingbackAudio();
              if (!localStreamRef.current?.getAudioTracks().length) retryMedia();
              else setMic((m) => !m);
            }}
            aria-label={mic ? 'Tắt mic' : 'Bật mic'}
          >
            {mic ? <Mic size={21} /> : <MicOff size={21} />}
          </button>
          <button
            type="button"
            className={`round-btn${cam ? '' : ' is-on'}`}
            onClick={() => {
              unlockRingbackAudio();
              if (!hasCamera || !localStreamRef.current?.getVideoTracks().length) retryMedia();
              else setCam((c) => !c);
            }}
            aria-label={cam ? 'Tắt camera' : 'Bật camera'}
          >
            {cam ? <Video size={21} /> : <VideoOff size={21} />}
          </button>
          <button type="button" className={`round-btn${sharing ? ' is-on' : ''}`} onClick={() => setSharing((s) => !s)} aria-label="Chia sẻ màn hình">
            <Monitor size={21} />
          </button>
          <button
            type="button"
            className={`round-btn round-btn--badge${chatOpen ? ' is-on' : ''}`}
            onClick={() => setChatOpen((o) => !o)}
            aria-label={chatOpen ? 'Đóng khung nhắn tin' : 'Nhắn tin, gửi tệp'}
          >
            <MessageSquare size={21} />
            {chatUnread > 0 && !chatOpen && <span className="round-btn__badge">{chatUnread}</span>}
          </button>
          <button type="button" className="round-btn round-btn--end" onClick={endAndLeave} aria-label="Rời phòng">
            <PhoneOff size={21} />
          </button>
        </div>
      </div>


      {previewImgs && (
        <Sheet title={`Ảnh triệu chứng (${symptomImages.length})`} onClose={() => setPreviewImgs(false)}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {symptomImages.map((u, idx) => (
              <img key={u} src={u} alt={`Ảnh triệu chứng ${idx + 1}`} style={{ width: '100%', borderRadius: 12, objectFit: 'cover' }} />
            ))}
          </div>
        </Sheet>
      )}

      {ratingOpen && (
        <Sheet title="Đánh giá buổi khám từ xa" onClose={back}>
          <p className="hint" style={{ margin: 0, textAlign: 'center' }}>
            Cảm nhận của bạn giúp <b>{doctorName}</b> và D-CARE phục vụ tốt hơn.
          </p>
          <div className="star-picker" role="radiogroup" aria-label="Số sao hài lòng">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={n <= ratingStars ? 'is-on' : ''}
                onClick={() => setRatingStars(n)}
                aria-label={`${n} sao`}
              >
                <Star size={22} fill={n <= ratingStars ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          <div className="pill-chips">
            {RATING_TAGS.map((tag) => {
              const active = ratingTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`pill-chip${active ? ' is-selected' : ''}`}
                  onClick={() => setRatingTags((prev) => (active ? prev.filter((x) => x !== tag) : [...prev, tag]))}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <textarea
            className="textarea"
            rows={2}
            value={ratingComment}
            onChange={(e) => setRatingComment(e.target.value)}
            placeholder="Góp ý thêm cho bác sĩ (không bắt buộc)..."
            maxLength={500}
          />
          <div className="action-duo">
            <button type="button" className="btn btn--outline" onClick={back} disabled={savingRating}>
              Bỏ qua
            </button>
            <button type="button" className="btn btn--primary" onClick={submitRating} disabled={savingRating}>
              {savingRating ? 'Đang gửi...' : `Gửi ${ratingStars} sao`}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
