import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import '../pages-css/login.css';

const Login = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);

    const endpoint = isLogin
      ? 'http://localhost:3001/api/auth/login'
      : 'http://localhost:3001/api/auth/register';

    try {
      const response = await axios.post(endpoint, { name, password });

      if (isLogin) {
        localStorage.setItem('token', response.data.token);
        localStorage.setItem('user', JSON.stringify(response.data.user));
        navigate('/chat');
      } else {
        setSuccessMsg('Kayıt başarılı! Şimdi giriş yapabilirsiniz.');
        setIsLogin(true);
        setName('');
        setPassword('');
      }
    } catch (err: any) {
      const message = err.response?.data?.error || (isLogin ? 'Giriş başarısız.' : 'Kayıt başarısız.');
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setSuccessMsg('');
  };

  return (
    <div className="login-body">
      <div className="login-container">
        <div className="login-card">
          
          <h1 className="login-title">
            {isLogin ? 'Hoş Geldiniz' : 'Aramıza Katılın'}
          </h1>
          <p className="login-subtitle">
            {isLogin ? 'Haliç AI dünyasına giriş yapın' : 'Yeni bir hesap oluşturun'}
          </p>

          {error && <div className="msg-box error">{error}</div>}
          {successMsg && <div className="msg-box success">{successMsg}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-name">Kullanıcı Adı</label>
              <input
                type="text"
                id="login-name"
                className="form-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Kullanıcı adınız"
                disabled={isLoading}
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">Şifre</label>
              <input
                type="password"
                id="login-password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                disabled={isLoading}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
              />
            </div>

            <button type="submit" className="login-button" disabled={isLoading}>
              {isLoading ? (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-circle-notch fa-spin"></i>
                  {isLogin ? 'Giriş yapılıyor...' : 'Kayıt oluşturuluyor...'}
                </span>
              ) : (
                isLogin ? 'Giriş Yap' : 'Kayıt Ol'
              )}
            </button>
          </form>

          <div className="login-footer">
            <span>{isLogin ? 'Hesabın yok mu? ' : 'Zaten hesabın var mı? '}</span>
            <span onClick={toggleMode} className="toggle-link">
              {isLogin ? 'Kayıt Ol' : 'Giriş Yap'}
            </span>
          </div>
          
        </div>
      </div>
    </div>
  );
};

export default Login;