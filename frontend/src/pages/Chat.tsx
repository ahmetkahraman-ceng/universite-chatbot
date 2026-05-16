import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { io, Socket } from 'socket.io-client';
import UserMenu from '../components/UserMenu';
import Avatar from '../components/AvatarComponent';
import "../pages-css/chat.css";

interface Message {
  id: number;
  text: string;
  sender: 'user' | 'bot';
}

interface ChatItem {
  id: number;
  title: string;
}

// Öneri chip'leri
const SUGGESTIONS = [
  { icon: 'fa-lightbulb', text: 'Bir fikir öner' },
  { icon: 'fa-code', text: 'Kod yazma konusunda yardım et' },
  { icon: 'fa-cloud-sun', text: 'Hava durumu nasıl?' },
  { icon: 'fa-graduation-cap', text: 'Haliç Üniversitesi hakkında bilgi ver' },
];

const ChatPage = () => {
  // --- STATE TANIMLARI ---
  const [history, setHistory] = useState<ChatItem[]>([]);
  const [activeChat, setActiveChat] = useState<number | null>(null);
  const [inputMessage, setInputMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [chatToDelete, setChatToDelete] = useState<number | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<number | null>(null);

  // --- YENİ UX STATE'LER ---
  const [searchQuery, setSearchQuery] = useState('');
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // --- GENEL CHAT MANTIĞI ---
  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css';
    document.head.appendChild(link);

    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        const id = parsed?.id ?? parsed?.user?.id ?? parsed?.data?.id ?? null;
        if (id) { setUserId(id); fetchHistory(id); }
      } catch (err) { console.error('User parse hatası:', err); }
    }

    const socket = io('http://localhost:3001');
    socketRef.current = socket;

    socket.on('chatCreated', (data) => {
      setActiveChat(data.chatId);
      setHistory(prev => [{ id: data.chatId, title: data.title }, ...prev]);
    });

    socket.on('stream-start', () => {
      setIsLoading(false);
      setMessages(prev => [...prev, { id: Date.now(), text: '', sender: 'bot' }]);
    });

    socket.on('stream-chunk', (chunk: string) => {
      setMessages(prev => {
        const lastMsg = prev[prev.length - 1];
        if (lastMsg && lastMsg.sender === 'bot') {
          const updated = [...prev];
          updated[updated.length - 1] = { ...lastMsg, text: lastMsg.text + chunk };
          return updated;
        }
        return prev;
      });
    });

    return () => {
      socket.off('chatCreated');
      socket.off('stream-start');
      socket.off('stream-chunk');
      socket.off('stream-end');
      socket.disconnect();
      document.head.removeChild(link);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // --- SCROLL DETECTION ---
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowScrollBtn(distanceFromBottom > 200);
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const fetchHistory = async (uid: number) => {
    try {
      const res = await axios.get(`http://localhost:3001/api/chat/history/${uid}`);
      setHistory(res.data);
    } catch (err) { console.error('Geçmiş hatası:', err); }
  };

  const loadChat = async (chatId: any) => {
    const numericId = Number(chatId);
    setActiveChat(numericId);
    setMessages([]);
    setIsLoading(true);
    setIsSidebarOpen(false);

    try {
      const res = await axios.get(`http://localhost:3001/api/chat/${numericId}`);
      if (res.data && Array.isArray(res.data)) {
        const formatted = res.data.map((m: any) => ({
          id: m.id || Math.random(),
          text: m.content || m.text || "",
          sender: (m.role === 'user' ? 'user' : 'bot') as 'user' | 'bot'
        }));
        setMessages(formatted);
      }
    } catch (err) {
      console.error('Mesajlar yüklenemedi:', err);
      setMessages([{ id: Date.now(), text: "Hata oluştu.", sender: 'bot' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = (text?: string) => {
    const msgText = text || inputMessage;
    if (!msgText.trim() || !socketRef.current) return;
    setMessages(prev => [...prev, { id: Date.now(), text: msgText, sender: 'user' }]);
    setInputMessage('');
    setIsLoading(true);
    socketRef.current.emit('sendMessage', {
      message: msgText,
      userId: userId,
      chatId: activeChat
    });
  };

  const startNewChat = () => {
    setActiveChat(null);
    setMessages([]);
    setIsSidebarOpen(false);
  };

  const openDeleteModal = (chatId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setChatToDelete(chatId);
    setShowDeleteModal(true);
  };

  const confirmDeleteChat = async () => {
    if (!chatToDelete) return;
    try {
      await axios.delete(`http://localhost:3001/api/chat/${chatToDelete}`);
      setHistory(prev => prev.filter(c => c.id !== chatToDelete));
      if (activeChat === chatToDelete) startNewChat();
      setShowDeleteModal(false);
      setChatToDelete(null);
    } catch (err) { console.error("Silme hatası:", err); }
  };

  const copyToClipboard = (text: string, id: number) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  // --- FİLTRELENMİŞ GEÇMİŞ ---
  const filteredHistory = searchQuery.trim()
    ? history.filter(c => c.title.toLowerCase().includes(searchQuery.toLowerCase()))
    : history;

  return (
    <div className={`chat-layout ${isDarkMode ? 'dark-theme' : 'light-theme'}`}>

      {/* MOBİL MENÜ BUTONU */}
      <button
        className="mobile-menu-trigger"
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        aria-label="Menüyü aç"
      >
        <i className="fa-solid fa-bars"></i>
      </button>

      {/* SİLME MODALI */}
      {showDeleteModal && (
        <div className="modal-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="custom-modal" onClick={e => e.stopPropagation()}>
            <h3>
              <i className="fa-solid fa-triangle-exclamation" style={{ color: '#ef4444', marginRight: '8px' }}></i>
              Sohbeti Sil
            </h3>
            <p>Bu sohbeti silmek istediğinize emin misiniz? Bu işlem geri alınamaz.</p>
            <div className="modal-actions">
              <button className="cancel-btn" onClick={() => setShowDeleteModal(false)}>İptal</button>
              <button className="confirm-btn" onClick={confirmDeleteChat}>Sil</button>
            </div>
          </div>
        </div>
      )}

      {isSidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setIsSidebarOpen(false)}></div>
      )}

      {/* ===== SIDEBAR ===== */}
      <aside className={`sidebar ${isSidebarOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-container">
            <span className="brand-text">Haliç AI Asistan</span>
            <i className="fa-solid fa-brain brand-icon"></i>
          </div>
          <button className="close-sidebar-btn" onClick={() => setIsSidebarOpen(false)} aria-label="Menüyü kapat">
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <button onClick={startNewChat} className="new-chat-btn" id="new-chat-button">
          <i className="fa-solid fa-plus"></i> Yeni Sohbet
        </button>

        {/* 🔍 ARAMA KUTUSU */}
        <div className="search-box">
          <i className="fa-solid fa-magnifying-glass search-icon"></i>
          <input
            type="text"
            className="search-input"
            placeholder="Sohbet ara..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            id="search-history-input"
          />
          {searchQuery && (
            <button
              className="search-clear-btn"
              onClick={() => setSearchQuery('')}
              aria-label="Aramayı temizle"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
        </div>

        <div className="history-label">
          Geçmiş
          {searchQuery && <span className="history-count"> ({filteredHistory.length})</span>}
        </div>
        <div className="history-list">
          {filteredHistory.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '24px 16px',
              color: 'var(--text-muted)',
              fontSize: '0.85rem'
            }}>
              <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.5rem', marginBottom: '8px', display: 'block' }}></i>
              {searchQuery ? 'Sonuç bulunamadı' : 'Henüz sohbet yok'}
            </div>
          ) : (
            filteredHistory.map(chat => (
              <div
                key={chat.id}
                onClick={() => loadChat(chat.id)}
                className={`history-item ${activeChat === chat.id ? 'active' : ''}`}
              >
                <div className="history-item-content">
                  <i className="fa-regular fa-message"></i>
                  <span>{chat.title}</span>
                </div>
                <button
                  onClick={(e) => openDeleteModal(chat.id, e)}
                  className="delete-chat-btn"
                  aria-label="Sohbeti sil"
                >
                  <i className="fa-solid fa-trash"></i>
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* ===== MAIN CONTENT ===== */}
      <main className="main-content">
        <header className="header-bar">
          {/* Sol: Aktif sohbet bilgisi */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
            {activeChat && messages.length > 0 && (
              <span className="header-chat-title">
                <i className="fa-regular fa-message" style={{ marginRight: '6px', opacity: 0.5 }}></i>
                {history.find(h => h.id === activeChat)?.title || 'Sohbet'}
              </span>
            )}
          </div>
          {/* Sağ: Butonlar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              className="theme-toggle-btn"
              onClick={() => setIsDarkMode(!isDarkMode)}
              aria-label="Tema değiştir"
            >
              <i className={`fa-solid ${isDarkMode ? 'fa-sun' : 'fa-moon'}`}></i>
            </button>
            <div className="user-menu-wrapper">
              <UserMenu />
            </div>
          </div>
        </header>

        <div
          className="messages-container"
          ref={messagesContainerRef}
          onScroll={handleScroll}
        >
          {messages.length === 0 ? (
            <div className="empty-state">
              <i className="fa-solid fa-brain"></i>
              <h2 className="empty-title">Haliç AI</h2>
              <p className="empty-desc">Size nasıl yardımcı olabilirim?</p>

              {/* ✨ ÖNERİ CHİP'LERİ */}
              <div className="suggestion-chips">
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={i}
                    className="suggestion-chip"
                    onClick={() => handleSendMessage(s.text)}
                  >
                    <i className={`fa-solid ${s.icon}`}></i>
                    <span>{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div key={`${msg.id}-${index}`} className={`message-row ${msg.sender}`}>
                <div className="message-bubble">
                  {copiedMessageId === msg.id ? (
                    <span className="copied-text">
                      <i className="fa-solid fa-check" style={{ marginRight: '4px' }}></i>
                      Kopyalandı
                    </span>
                  ) : (
                    <button className="copy-btn" onClick={() => copyToClipboard(msg.text, msg.id)} aria-label="Kopyala">
                      <i className="fa-regular fa-copy"></i>
                    </button>
                  )}
                  <div className="sender-name">{msg.sender === 'user' ? 'Sen' : 'Asistan'}</div>
                  <div className="message-text">{msg.text}</div>
                </div>
              </div>
            ))
          )}
          {isLoading && (
            <div className="message-row bot">
              <div className="message-bubble loading-bubble">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--primary)', animation: 'typingDot 1.4s infinite', animationDelay: '0s' }}></span>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--primary)', animation: 'typingDot 1.4s infinite', animationDelay: '0.2s' }}></span>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--primary)', animation: 'typingDot 1.4s infinite', animationDelay: '0.4s' }}></span>
                  </div>
                  <span style={{ fontSize: '0.85rem' }}>Düşünüyor...</span>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* ⬇️ SCROLL TO BOTTOM BUTONU */}
        {showScrollBtn && (
          <button className="scroll-bottom-btn" onClick={scrollToBottom} aria-label="Aşağı kaydır">
            <i className="fa-solid fa-chevron-down"></i>
          </button>
        )}

        {/* INPUT VE AVATAR ALANI */}
        <div className="bottom-area" style={{ padding: '0 20px 20px 20px' }}>
          <div className="input-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="input-box" style={{ flex: 1 }}>
              <input
                type="text"
                className="chat-input"
                id="chat-message-input"
                value={inputMessage}
                onChange={e => setInputMessage(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                placeholder="Bir şeyler sorun..."
                style={{ width: '100%' }}
              />
              <button onClick={() => handleSendMessage()} className="send-btn" id="send-message-button" aria-label="Mesaj gönder">
                <i className="fa-solid fa-arrow-up"></i>
              </button>
            </div>

            {/* AVATAR BİLEŞENİ */}
            <Avatar />
          </div>

          <div style={{
            textAlign: 'center',
            fontSize: '0.7rem',
            color: 'var(--text-muted)',
            marginTop: '10px',
            letterSpacing: '0.3px'
          }}>
            Haliç AI hata yapabilir. Verilen yanıtları doğrulayın.
          </div>
        </div>
      </main>
    </div>
  );
};

export default ChatPage;