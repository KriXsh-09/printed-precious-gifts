import {PhoneAuth} from './PhoneAuth';
import { useDialog } from '../lib/useDialog';
import type { User } from '@supabase/supabase-js';
import React, { useState } from 'react';
import * as Icons from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'signin' | 'register';
  onAuthSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'signin',
  onAuthSuccess,
}) => {
  const [tab, setTab] = useState<'signin' | 'register'>(initialTab);
  const [phone,showPhone]=useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const dialog = useDialog(isOpen, onClose);
  if (!isOpen) return null;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setErrorMsg('Please fill in all fields');
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long');
      setLoading(false);
      return;
    }

    try {
      if (tab === 'register') {
        if (!fullName.trim()) {
          setErrorMsg('Please enter your full name');
          setLoading(false);
          return;
        }
        // Live Supabase SignUp with Email Confirmation
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName,
            }
          }
        });

        if (error) throw error;

        // If signUp returns a user but user.identities is empty, it means user already exists
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          setErrorMsg('An account with this email already exists.');
        } else {
          setSuccessMsg('Registration successful! Please check your email to confirm your account before logging in.');
        }
      } else {
        // Live Supabase SignIn
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        if (data.user) {
          onAuthSuccess(data.user);
          setSuccessMsg('Successfully signed in!');
          setTimeout(() => {
            onClose();
          }, 1000);
        }
      }
    } catch (err) {
      console.error('Auth error:', err);
      setErrorMsg(err instanceof Error ? err.message : 'An error occurred during authentication');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Account" className="auth-modal" onClick={(e) => e.stopPropagation()}>
        <button className="auth-close-btn" onClick={onClose} aria-label="Close modal">
          <Icons.X size={20} />
        </button>

        <div className="auth-tabs">
          <button
            className={`auth-tab-btn ${tab === 'signin' ? 'active' : ''}`}
            onClick={() => {
              setTab('signin');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
          >
            Sign In
          </button>
          <button
            className={`auth-tab-btn ${tab === 'register' ? 'active' : ''}`}
            onClick={() => {
              setTab('register');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
          >
            Register
          </button>
        </div>

        <h3 className="auth-title">
          {tab === 'signin' ? 'Welcome Back' : 'Create an Account'}
        </h3>
        <p className="auth-subtitle">
          {tab === 'signin'
            ? 'Sign in to access your customized orders and cart'
            : 'Join Giftworld to customize statues and track your gifts'}
        </p>



        <div className="auth-choice">
          <button aria-pressed={!phone} onClick={()=>showPhone(false)}>Email</button>
          <button aria-pressed={phone} onClick={()=>showPhone(true)}>Mobile OTP</button>
        </div>
        {phone?<PhoneAuth key={tab} mode={tab} done={u=>{onAuthSuccess(u);onClose()}}/>:<>
        {errorMsg && (
          <div className="auth-message error">
            <Icons.AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="auth-message success">
            <Icons.CheckCircle size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleAuth} className="auth-form">
          {tab === 'register' && (
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <div className="input-wrapper">
                <Icons.User className="input-icon" size={16} />
                <input
                  id="fullName"
                  type="text"
                  placeholder="John Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <div className="input-wrapper">
              <Icons.Mail className="input-icon" size={16} />
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-wrapper">
              <Icons.Lock className="input-icon" size={16} />
              <input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? (
              <span className="spinner">Processing...</span>
            ) : tab === 'signin' ? (
              'Sign In'
            ) : (
              'Register & Confirm Email'
            )}
          </button>
        </form>

        <p className="auth-toggle-hint">
          {tab === 'signin' ? (
            <>
              Don't have an account?{' '}
              <button className="text-link" onClick={() => setTab('register')}>
                Register here
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button className="text-link" onClick={() => setTab('signin')}>
                Sign in here
              </button>
            </>
          )}
        </p>
        </>}
      </div>
    </div>
  );
};
