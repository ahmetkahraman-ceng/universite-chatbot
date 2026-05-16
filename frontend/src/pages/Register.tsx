import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import '../pages-css/login.css'; // Dosya ağacındaki CSS dosyanı dahil ettik

// Backend'den beklenen cevap tipi
interface LoginResponse {
  token: string;
  user: {
    id: number;
    email: string;
    name?: string;
  };
}

const Login: React.FC = () => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Backend Portu: Genelde 3001 veya 5000 olur. 
      // Eğer backend farklı porttaysa (örn: 5000) burayı değiştir.
      const response = await axios.post<LoginResponse>('http://localhost:3001/api/auth/login', {
        email,
        password,
      });

      // Backend'den gelen verileri al
      const { token, user } = response.data;

      // 1. Token'ı kaydet
      localStorage.setItem('token', token);

      // 2. Chat sayfasının okuyacağı user bilgisini kaydet
      // Chat.tsx burada "id" araması yapıyor, o yüzden bu kayıt önemli.
      localStorage.setItem('user', JSON.stringify(user));

      console.log('Giriş başarılı, /chat sayfasına yönlendiriliyor...');

      // 3. Sohbet sayfasına yönlendir
      navigate('/chat');

    } catch (err: any) {
      console.error('Login Hatası:', err);
      // Backend'den gelen özel hata mesajı varsa onu göster, yoksa genel hata
      const errorMsg = err.response?.data?.message || 'Giriş başarısız. Bilgilerinizi kontrol edin.';
      setError(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <h2>Giriş Yap</h2>
        
        {error && <div className="error-message">{error}</div>}
        
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ornek@email.com"
              required
              disabled={isLoading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Şifre</label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="********"
              required
              disabled={isLoading}
            />
          </div>

          <button type="submit" className="login-btn" disabled={isLoading}>
            {isLoading ? 'Giriş Yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>
        
        {/* Kayıt ol sayfasına yönlendirme linki (Opsiyonel) */}
        <div className="register-link">
             Hesabın yok mu? <a href="/register">Kayıt Ol</a>
        </div>
      </div>
    </div>
  );
};

export default Login;