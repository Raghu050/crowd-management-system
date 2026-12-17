import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert, Spinner } from 'react-bootstrap';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GeometricMeshOverlay, KloudspotLogo } from '../components/common/KloudspotLogo';

export function LoginPage() {
  const { isAuthenticated, isLoggingIn, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/overview" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your login ID and password.');
      return;
    }

    const result = await login(email, password);
    if (result.ok) {
      navigate('/overview', { replace: true });
    } else {
      setErrorMsg(result.error || 'Invalid credentials.');
    }
  };

  return (
    <div className="ks-login-page">
      <div className="ks-login-hero">
        <h1>
          Welcome to the
          <br />
          Crowd Management System
        </h1>
      </div>

      <div className="ks-login-card">
        <div className="ks-login-card-header">
          <GeometricMeshOverlay className="ks-mesh-bg" />
          <div className="position-relative" style={{ zIndex: 2 }}>
            <KloudspotLogo showText height={32} />
          </div>
        </div>

        <div className="ks-login-card-body">
          <form onSubmit={handleSubmit} noValidate>
            <div className="ks-outlined-field">
              <label htmlFor="login-email">
                Log In<span className="ks-req">*</span>
              </label>
              <div className="ks-outlined-input-wrap">
                <input
                  id="login-email"
                  type="email"
                  className="ks-outlined-input"
                  placeholder="Enter email address"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoggingIn}
                  required
                />
              </div>
            </div>

            <div className="ks-outlined-field">
              <label htmlFor="login-password">
                Password<span className="ks-req">*</span>
              </label>
              <div className="ks-outlined-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="ks-outlined-input"
                  placeholder="Enter password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoggingIn}
                  required
                />
                <button
                  type="button"
                  className="ks-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={0}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <Alert
                variant="danger"
                className="py-2 px-3 mb-3"
                style={{ fontSize: '0.82rem' }}
                role="alert"
              >
                {errorMsg}
              </Alert>
            )}

            <button type="submit" className="ks-login-btn" disabled={isLoggingIn}>
              {isLoggingIn ? (
                <>
                  <Spinner animation="border" size="sm" role="status" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                'Login'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
