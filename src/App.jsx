import React, { useState, useEffect, useRef } from 'react';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import Booking from './components/Booking';
import Records from './components/Records';
import Health from './components/Health';
import Login from './components/Login';
import PatientSelect from './components/PatientSelect';
import Profile from './components/Profile';
import { apiService } from './services/api';
import { initCapacitorMobile, registerAndroidBackHandler } from './mobile/capacitorInit';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [token, setToken] = useState(() => localStorage.getItem('patient_jwt_token'));
  const [patient, setPatient] = useState(() => {
    const saved = localStorage.getItem('selected_patient');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [isGuest, setIsGuest] = useState(false);
  const [choosingProfile, setChoosingProfile] = useState(false);
  const navStateRef = useRef({ isGuest, token, patient, activeTab });
  navStateRef.current = { isGuest, token, patient, activeTab };

  // Khởi tạo Capacitor native shell & đăng ký nút Back phần cứng Android
  useEffect(() => {
    initCapacitorMobile();
    const unregisterBack = registerAndroidBackHandler(() => {
      const state = navStateRef.current;
      if (state.isGuest) {
        setIsGuest(false);
        return true;
      }
      if (state.token && state.patient && state.activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });

    apiService.registerOnUnauthorized(() => {
      handleLogout();
    });

    return () => {
      unregisterBack();
    };
  }, []);

  const handleLoginSuccess = (loginResult) => {
    const nextToken = typeof loginResult === 'string' ? loginResult : loginResult?.accessToken;
    if (!nextToken) {
      return;
    }

    localStorage.setItem('patient_jwt_token', nextToken);
    setToken(nextToken);

    const patients = Array.isArray(loginResult?.patients) ? loginResult.patients : [];
    if (patients.length === 1) {
      handlePatientSelect(patients[0]);
    } else if (patients.length > 1) {
      localStorage.setItem('patient_profiles', JSON.stringify(patients));
      setPatient(null);
    }
  };

  const handlePatientSelect = (selectedPatient) => {
    localStorage.setItem('selected_patient', JSON.stringify(selectedPatient));
    setPatient(selectedPatient);
    setChoosingProfile(false);
    setActiveTab('dashboard');
  };

  const handlePatientUpdate = (updatedPatient) => {
    localStorage.setItem('selected_patient', JSON.stringify(updatedPatient));
    setPatient(updatedPatient);

    const profilesRaw = localStorage.getItem('patient_profiles');
    if (profilesRaw) {
      try {
        const profiles = JSON.parse(profilesRaw);
        if (Array.isArray(profiles)) {
          const updatedProfiles = profiles.map(p => p.id === updatedPatient.id ? updatedPatient : p);
          localStorage.setItem('patient_profiles', JSON.stringify(updatedProfiles));
        }
      } catch (e) {
        console.warn('Failed to update patient profiles list in storage:', e);
      }
    }
  };

  const handleLogout = () => {
    apiService.clearPatientSession();
    setToken(null);
    setPatient(null);
    setChoosingProfile(false);
    setActiveTab('dashboard');
  };

  if (isGuest) {
    return (
      <div className="guest-layout-wrapper" style={{ padding: '12px', minHeight: '100vh', backgroundColor: 'var(--color-bg)' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 2px' }}>
            <span style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.95rem' }}>DAO CARE</span>
            <button
              type="button"
              onClick={() => setIsGuest(false)}
              style={{
                backgroundColor: '#fff',
                color: '#334155',
                border: '1px solid var(--color-border)',
                padding: '8px 14px',
                borderRadius: '10px',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.82rem',
              }}
            >
              Quay lại Đăng nhập
            </button>
          </div>
          <Booking setActiveTab={() => setIsGuest(false)} patient={null} />
        </div>
      </div>
    );
  }

  if (!token) {
    return <Login onLoginSuccess={handleLoginSuccess} onGuestBooking={() => setIsGuest(true)} />;
  }

  if (!patient || choosingProfile) {
    return (
      <PatientSelect
        onPatientSelect={handlePatientSelect}
        onLogout={handleLogout}
        autoSelectSingle={!patient}
        currentPatientId={patient?.id}
        onBack={patient ? () => setChoosingProfile(false) : undefined}
      />
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      patient={patient}
      onLogout={handleLogout}
      onSwitchProfile={() => setChoosingProfile(true)}
    >
      {activeTab === 'dashboard' && <Dashboard setActiveTab={setActiveTab} patient={patient} />}
      {activeTab === 'booking' && <Booking setActiveTab={setActiveTab} patient={patient} />}
      {activeTab === 'records' && <Records patient={patient} />}
      {activeTab === 'health' && <Health patient={patient} />}
      {activeTab === 'profile' && <Profile patient={patient} onPatientUpdate={handlePatientUpdate} />}
    </Layout>
  );
}

export default App;
