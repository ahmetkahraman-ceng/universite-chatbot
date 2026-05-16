import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom'; // Yönlendirme için şart
import { FiUser, FiLogOut } from 'react-icons/fi';

const colors = {
  bgSurface: '#313244',
  bgHover: '#45475a',
  text: '#cdd6f4',
  border: '#45475a',
  danger: '#f38ba8'
};

const UserMenu = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [userName, setUserName] = useState<string>('');
  
  // Yönlendirme kancası (Hook)
  const navigate = useNavigate();

  useEffect(() => {
    // Kullanıcı adını localStorage'dan çekiyoruz
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        setUserName(userObj.name || 'Kullanıcı');
      } catch (error) {
        console.error("User parse hatası", error);
      }
    }
  }, []);

  // --- ÇIKIŞ YAPMA FONKSİYONU ---
  const handleLogout = () => {
    // 1. Tarayıcı hafızasını temizle
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    // 2. Giriş sayfasına yönlendir
    navigate('/'); // Veya navigate('/login')
    
    // 3. Menüyü kapat (opsiyonel, sayfa değişeceği için çok şart değil)
    setIsOpen(false);
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block', zIndex: 10 }}>
      {/* İsim Butonu */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        style={{ 
          display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', 
          cursor: 'pointer', backgroundColor: colors.bgSurface, color: colors.text, 
          border: `1px solid ${colors.border}`, borderRadius: '20px', fontSize: '14px',
          transition: 'all 0.2s'
        }}
        onMouseOver={(e) => e.currentTarget.style.backgroundColor = colors.bgHover}
        onMouseOut={(e) => e.currentTarget.style.backgroundColor = colors.bgSurface}
      >
        <FiUser size={18} />
        <span>{userName}</span>
      </button>

      {/* Açılır Menü */}
      {isOpen && (
        <div style={{
          position: 'absolute', right: 0, top: '115%',
          backgroundColor: colors.bgSurface, border: `1px solid ${colors.border}`,
          boxShadow: '0px 4px 12px rgba(0,0,0,0.3)', minWidth: '140px',
          borderRadius: '12px', overflow: 'hidden', padding: '5px',
          animation: 'fadeIn 0.2s ease-in-out'
        }}>
          {/* Çıkış Butonu */}
          <button 
            onClick={handleLogout} // <--- Burası fonksiyonu çağırıyor
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', width: '100%',
              padding: '10px', border: 'none', background: 'transparent',
              textAlign: 'left', cursor: 'pointer', color: colors.danger, fontSize: '14px',
              borderRadius: '8px'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = colors.bgHover}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <FiLogOut size={16} />
            Çıkış Yap
          </button>
        </div>
      )}
    </div>
  );
};

export default UserMenu;