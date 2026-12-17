import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppContext } from './AppContext';
import { BottomNav, MemberPickerSheet, Toast } from './components/ui';
import Login from './screens/Login';
import Household from './screens/Household';
import Home from './screens/Home';
import Booking from './screens/Booking';
import Health from './screens/Health';
import Connect from './screens/Connect';
import Prevention from './screens/Prevention';
import Records from './screens/Records';
import Profile from './screens/Profile';
import VideoVisit from './screens/VideoVisit';
import Library from './screens/Library';
import Screening from './screens/Screening';
import { apiService } from './services/api';
import { findOwner, householdWasConfirmed, readRelations, syncHousehold } from './lib/household';
import { readLocal, writeLocal } from './lib/localStore';
import { initCapacitorMobile, registerAndroidBackHandler } from './mobile/capacitorInit';

const TOKEN_KEY = 'patient_jwt_token';
const SELECTED_KEY = 'selected_patient';
const THEME_KEY = 'theme';
const HOUSEHOLD_DONE_KEY = 'household-confirmed';

const TABS = { home: Home, booking: Booking, health: Health, connect: Connect, prevention: Prevention };
const SUB_SCREENS = { household: Household, records: Records, profile: Profile, video: VideoVisit, library: Library, screening: Screening };

function readSelected() {
  try {
    return JSON.parse(localStorage.getItem(SELECTED_KEY) || 'null');
  } catch {
    return null;
  }
}

function initialTheme() {
  const saved = readLocal(THEME_KEY, null, { scoped: false });
  if (saved) return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [householdDone, setHouseholdDone] = useState(() => readLocal(HOUSEHOLD_DONE_KEY, false));
  const [guest, setGuest] = useState(false);
  const [patients, setPatients] = useState(() => apiService.getStoredPatientProfiles());
  const [patientsLoaded, setPatientsLoaded] = useState(false);
  // Lỗi tải danh sách hồ sơ (vd 403): hiện thông báo + Thử lại thay vì coi là chưa có hồ sơ
  const [patientsError, setPatientsError] = useState('');
  const [patient, setPatient] = useState(readSelected);
  const [relations, setRelations] = useState(readRelations);
  const [tab, setTabState] = useState('home');
  const [tabParams, setTabParams] = useState({});
  const [stack, setStack] = useState([]);
  const [theme, setTheme] = useState(initialTheme);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#07111d' : '#f2f6f9');
    writeLocal(THEME_KEY, theme, { scoped: false });
  }, [theme]);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 3200);
  }, []);

  const logout = useCallback(() => {
    apiService.clearPatientSession();
    setToken(null);
    setPatients([]);
    setPatientsLoaded(false);
    setPatient(null);
    setStack([]);
    setTabState('home');
  }, []);

  const selectPatient = useCallback((p) => {
    localStorage.setItem(SELECTED_KEY, JSON.stringify(p));
    setPatient(p);
  }, []);

  const refreshPatients = useCallback(async () => {
    const list = (await apiService.getPatientsList()) || [];
    setPatientsError('');
    setPatients(list);
    localStorage.setItem('patient_profiles', JSON.stringify(list));
    setPatientsLoaded(true);
    // Quan hệ trong hộ lấy từ máy chủ (không chặn việc mở app)
    syncHousehold(list)
      .then((map) => {
        if (!map) return;
        // Đăng nhập lại / máy mới: hộ đã có trên máy chủ thì không bắt làm lại onboarding
        if (householdWasConfirmed()) {
          writeLocal(HOUSEHOLD_DONE_KEY, true);
          setHouseholdDone(true);
        }
        setRelations(map);
      })
      .catch(() => {});
    setPatient((current) => {
      const next = list.find((p) => p.id === current?.id) || findOwner(list) || null;
      if (next) localStorage.setItem(SELECTED_KEY, JSON.stringify(next));
      return next;
    });
    return list;
  }, []);

  useEffect(() => {
    apiService.registerOnUnauthorized(logout);
    if (!token) return;
    refreshPatients().catch((err) => {
      setPatientsError(err?.message || 'Không tải được hồ sơ gia đình.');
      setPatientsLoaded(true);
    });
  }, [token, logout, refreshPatients]);

  const go = useCallback((name, params = {}) => {
    if (TABS[name]) {
      setStack([]);
      setTabState(name);
      setTabParams(params);
    } else {
      setStack((s) => [...s, { name, params }]);
    }
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const setTab = useCallback((name) => go(name), [go]);

  const navRef = useRef({});
  navRef.current = { stack, tab, guest, pickerOpen };
  useEffect(() => {
    initCapacitorMobile();
    return registerAndroidBackHandler(() => {
      const s = navRef.current;
      if (s.pickerOpen) return setPickerOpen(false), true;
      if (s.guest) return setGuest(false), true;
      if (s.stack.length) return back(), true;
      if (s.tab !== 'home') return setTabState('home'), true;
      return false;
    });
  }, [back]);

  const owner = useMemo(() => findOwner(patients, relations), [patients, relations]);

  const ctx = {
    patients,
    patient,
    owner,
    relations,
    setRelations,
    selectPatient,
    refreshPatients,
    patientsError,
    go,
    back,
    setTab,
    tabParams,
    theme,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    openMemberPicker: () => setPickerOpen(true),
    toast,
    logout,
    isGuest: guest,
    finishHousehold: () => {
      writeLocal(HOUSEHOLD_DONE_KEY, true);
      setHouseholdDone(true);
      setStack([]);
      setTabState('home');
    },
  };

  let content;
  if (guest) {
    content = <Booking guest onExit={() => setGuest(false)} />;
  } else if (!token) {
    content = (
      <Login
        onLoggedIn={(data) => {
          // Dùng ngay danh sách hồ sơ máy chủ trả về khi đăng nhập (đã lưu ở persistAuthSession)
          setPatients(apiService.getStoredPatientProfiles());
          setToken(data.accessToken);
        }}
        onGuest={() => setGuest(true)}
      />
    );
  } else if (!patientsLoaded && !patients.length) {
    content = <div className="empty" style={{ paddingTop: 120 }}>Đang tải hồ sơ gia đình...</div>;
  } else if (!patients.length || !patient || (!householdDone && !stack.length)) {
    content = <Household onboarding />;
  } else {
    const top = stack[stack.length - 1];
    const Sub = top && SUB_SCREENS[top.name];
    const TabScreen = TABS[tab];
    content = (
      <>
        {Sub ? <Sub key={`${top.name}-${stack.length}`} params={top.params} /> : <TabScreen key={`${tab}-${patient.id}`} params={tabParams} />}
        {!(top && ['video', 'household'].includes(top.name)) && <BottomNav active={Sub ? null : tab} onChange={setTab} />}
      </>
    );
  }

  return (
    <AppContext.Provider value={ctx}>
      <div className="app">
        {content}
        {pickerOpen && <MemberPickerSheet onClose={() => setPickerOpen(false)} />}
        <Toast message={toastMsg} />
      </div>
    </AppContext.Provider>
  );
}
