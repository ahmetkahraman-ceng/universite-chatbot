import { useState, useEffect, useRef } from 'react';

// --- ASSET IMPORTLARI ---
import elSallamaImg from '../assets/el-sallama-fotograf.jpg';
import elSallamaVideo from '../assets/el-sallama-video.mp4';

const MASKOT_MESAJI = "Merhaba! Ben Haliç Üniversitesi yapay zekâ maskotu Kedu 😊 Merak ettiğin ne varsa buradayım, hemen yardımcı olayım!";

const Avatar = () => {
    // --- STATE'LER ---
    const [isHoveringAvatar, setIsHoveringAvatar] = useState(false);
    const [streamedText, setStreamedText] = useState("");

    const avatarVideoRef = useRef<HTMLVideoElement>(null);

    // --- VIDEO MANTIĞI ---
    const handleAvatarEnter = () => {
        setIsHoveringAvatar(true);
        if (avatarVideoRef.current) {
            avatarVideoRef.current.play().catch(e => console.log("Video hatası:", e));
        }
    };

    const handleAvatarLeave = () => {
        setIsHoveringAvatar(false);
        setStreamedText("");
        if (avatarVideoRef.current) {
            avatarVideoRef.current.pause();
            avatarVideoRef.current.currentTime = 0;
        }
    };

    const toggleAvatarInteraction = () => {
        if (isHoveringAvatar) handleAvatarLeave();
        else handleAvatarEnter();
    };

    // --- HARF HARF YAZMA EFEKTİ ---
    useEffect(() => {
        let interval: any;
        if (isHoveringAvatar) {
            let currentIndex = 0;
            interval = setInterval(() => {
                if (currentIndex <= MASKOT_MESAJI.length) {
                    setStreamedText(MASKOT_MESAJI.slice(0, currentIndex));
                    currentIndex++;
                } else {
                    clearInterval(interval);
                }
            }, 30);
        } else {
            setStreamedText("");
        }
        return () => clearInterval(interval);
    }, [isHoveringAvatar]);

    return (
        <>
            <div
                className="avatar-container"
                onMouseEnter={handleAvatarEnter}
                onMouseLeave={handleAvatarLeave}
                onClick={toggleAvatarInteraction}
                style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center'
                }}
            >
                {/* SOLA AÇILAN KONUŞMA BALONCUĞU */}
                {isHoveringAvatar && (
                    <div style={{
                        position: 'absolute',
                        bottom: '70px',
                        right: '75px',
                        width: 'max-content',
                        maxWidth: '220px',
                        minWidth: '150px',
                        padding: '12px 16px',
                        backgroundColor: '#fff',
                        color: '#333',
                        borderRadius: '15px 15px 0 15px',
                        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                        fontSize: '0.88rem',
                        lineHeight: '1.5',
                        fontWeight: 500,
                        fontFamily: 'var(--font-primary)',
                        border: '1px solid #e2e8f0',
                        animation: 'fadeIn 0.3s ease-in-out',
                        zIndex: 101,
                        textAlign: 'left'
                    }}>
                        {streamedText}
                        <span style={{ 
                            animation: 'blink 1s infinite',
                            color: '#0ea5e9',
                            fontWeight: 600
                        }}>|</span>
                    </div>
                )}

                {/* AVATAR GÖRSELİ */}
                <div className="avatar-circle" style={{
                    width: '58px',
                    height: '58px',
                    borderRadius: '50%',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    boxShadow: isHoveringAvatar 
                        ? '0 0 16px rgba(14, 165, 233, 0.3), 0 4px 12px rgba(0,0,0,0.15)' 
                        : '0 4px 12px rgba(0,0,0,0.12)',
                    backgroundColor: '#fff',
                    border: isHoveringAvatar 
                        ? '2px solid #0ea5e9' 
                        : '2px solid #fff',
                    transition: 'all 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    transform: isHoveringAvatar ? 'scale(1.15)' : 'scale(1)',
                    zIndex: 100
                }}>
                    <video
                        ref={avatarVideoRef}
                        src={elSallamaVideo}
                        poster={elSallamaImg}
                        muted
                        loop
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                </div>
            </div>

            {/* SADECE AVATAR İÇİN GEREKLİ CSS */}
            <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
        
        /* Mobil Uyumluluk için Avatar Stilleri */
        @media (max-width: 768px) {
          .avatar-circle {
             width: 50px !important;
             height: 50px !important;
          }
          /* Baloncuk mobilde biraz daha küçük ve yakın olsun */
          .avatar-container div[style*="position: absolute"] {
             right: 60px !important;
             bottom: 60px !important;
             max-width: 200px !important;
             font-size: 0.8rem !important;
          }
        }
      `}</style>
        </>
    );
};

export default Avatar;