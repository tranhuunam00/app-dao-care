import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import Booking from './components/Booking';
import Records from './components/Records';
import Health from './components/Health';
import Login from './components/Login';
import PatientSelect from './components/PatientSelect';
import Profile from './components/Profile';
import { apiService } from './services/api';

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

  // Set up unauthorized callback to handle session expiration cleanly
  useEffect(() => {
    apiService.registerOnUnauthorized(() => {
      handleLogout();
    });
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
    setActiveTab('dashboard');
  };

  if (isGuest) {
    return (
      <div className="guest-layout-wrapper" style={{ padding: '20px', minHeight: '100vh', backgroundColor: '#f7fafc' }}>
        <div style={{ maxWidth: '800px', margin: '0 auto', backgroundColor: '#fff', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '15px' }}>
            <h2 style={{ margin: 0, color: '#2d3748', fontSize: '20px', fontWeight: 600 }}>Đặt Lịch Hẹn Khám Nhanh</h2>
            <button 
              type="button" 
              onClick={() => setIsGuest(false)}
              style={{
                backgroundColor: '#edf2f7',
                color: '#4a5568',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '500',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={(e) => e.target.style.backgroundColor = '#e2e8f0'}
              onMouseOut={(e) => e.target.style.backgroundColor = '#edf2f7'}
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

  if (!patient) {
    return <PatientSelect onPatientSelect={handlePatientSelect} onLogout={handleLogout} />;
  }

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab} patient={patient} onLogout={handleLogout}>
      {activeTab === 'dashboard' && <Dashboard setActiveTab={setActiveTab} patient={patient} />}
      {activeTab === 'booking' && <Booking setActiveTab={setActiveTab} patient={patient} />}
      {activeTab === 'records' && <Records patient={patient} />}
      {activeTab === 'health' && <Health patient={patient} />}
      {activeTab === 'profile' && <Profile patient={patient} onPatientUpdate={handlePatientUpdate} />}
    </Layout>
  );
}

export default App;
