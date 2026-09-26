import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import HomeView from './components/HomeView';
import SessionsView from './components/SessionsView';
import SettingsView from './components/SettingsView';
import UnifiedWorkspace from './components/UnifiedWorkspace';
import FlashcardsTab from './components/FlashcardsTab';
import QuizTab from './components/QuizTab';
import NewSessionModal from './components/NewSessionModal';
import AuthView from './components/AuthView';
import NotFoundView from './components/NotFoundView';
import { CheckCircle2, AlertCircle, X, PanelLeftOpen } from 'lucide-react';

const API_BASE = 'http://localhost:8000';

export default function App() {
  // Default user is strictly Guest User with no email
  const [user, setUser] = useState({ 
    id: 'guest', 
    full_name: 'Guest User', 
    email: '' 
  });
  
  const [isDbConnected, setIsDbConnected] = useState(false);
  const [documents, setDocuments] = useState([]);

  const [activeSession, setActiveSession] = useState(null);
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'settings' | 'summary' | 'ask' | 'flashcards' | 'quiz' | '404' | 'auth'

  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isChatSending, setIsChatSending] = useState(false);
  const [toast, setToast] = useState(null); // { message: string, type: 'success' | 'error' | 'info' }
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Custom Renamed Session Titles (persisted)
  const [customTitles, setCustomTitles] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sensei_doc_titles') || '{}');
    } catch (e) {
      return {};
    }
  });

  // Cached Summaries to Prevent Redundant LLM Token Generation
  const [cachedSummaries, setCachedSummaries] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sensei_cached_summaries') || '{}');
    } catch (e) {
      return {};
    }
  });

  const saveCachedSummary = (sourceName, summary) => {
    if (!sourceName || !summary) return;
    setCachedSummaries(prev => {
      const updated = { ...prev, [sourceName]: summary };
      try {
        localStorage.setItem('sensei_cached_summaries', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  // Auto-dismiss toast notification after 4 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Helper to check backend health
  const checkHealth = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) setIsDbConnected(true);
    } catch (e) {
      setIsDbConnected(false);
    }
  };

  const fetchDocuments = async (targetUserId) => {
    const currentUserId = targetUserId !== undefined 
      ? targetUserId 
      : (user && user.id !== 'guest' ? user.id : 'guest');
      
    try {
      const res = await fetch(`${API_BASE}/api/documents?user_id=${currentUserId}`);
      const data = await res.json();
      if (data.documents) {
        setDocuments(data.documents);
      } else {
        setDocuments([]);
      }
    } catch (e) {
      console.error("Error fetching documents:", e);
      setDocuments([]);
    }
  };

  // Check backend health and handle session/OAuth restore on mount
  useEffect(() => {
    checkHealth();

    const initAuthAndDocs = async () => {
      // 1. Check if returning from Supabase OAuth redirect (URL hash or code)
      const hash = window.location.hash;
      const search = window.location.search;

      if (hash && hash.includes('access_token=')) {
        try {
          const params = new URLSearchParams(hash.replace('#', '?'));
          const accessToken = params.get('access_token');
          if (accessToken) {
            const base64Url = accessToken.split('.')[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
            const payload = JSON.parse(jsonPayload);

            const email = payload.email || '';
            const metadata = payload.user_metadata || {};
            const fullName = metadata.full_name || metadata.name || formatUserName(email);

            const googleUser = {
              id: payload.sub || 'user-google-' + Date.now(),
              email: email,
              full_name: fullName
            };

            setDocuments([]);
            saveUserSession(googleUser);
            window.history.replaceState(null, '', window.location.pathname);
            fetchDocuments(googleUser.id);
            setActiveTab('home');
            return;
          }
        } catch (e) {
          console.error("OAuth token parsing error:", e);
        }
      } else if (search && search.includes('code=')) {
        try {
          const urlParams = new URLSearchParams(search);
          const code = urlParams.get('code');
          if (code) {
            const res = await fetch(`${API_BASE}/api/auth/exchange-code?code=${encodeURIComponent(code)}`, { method: 'POST' });
            const data = await res.json();
            if (res.ok && data.user) {
              const googleUser = {
                id: data.user.id,
                email: data.user.email,
                full_name: data.user.full_name || formatUserName(data.user.email)
              };
              setDocuments([]);
              saveUserSession(googleUser);
              window.history.replaceState(null, '', window.location.pathname);
              fetchDocuments(googleUser.id);
              setActiveTab('home');
              return;
            }
          }
        } catch (e) {
          console.error("Exchange code error:", e);
        }
      }

      // 2. Default session restore from localStorage
      try {
        const savedUser = localStorage.getItem('sensei_user');
        if (savedUser) {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          fetchDocuments(parsed.id);
        } else {
          fetchDocuments('guest');
        }
      } catch (e) {
        console.error("Error reading saved user:", e);
        fetchDocuments('guest');
      }
    };

    initAuthAndDocs();
  }, []);

  const saveUserSession = (userObj) => {
    setUser(userObj);
    try {
      localStorage.setItem('sensei_user', JSON.stringify(userObj));
    } catch (e) {
      console.error("Error saving user:", e);
    }
  };

  // Helper to format user names cleanly
  const formatUserName = (email, fullName) => {
    if (fullName && fullName.trim()) {
      return fullName.trim();
    }
    if (!email) return 'Guest User';
    const prefix = email.split('@')[0];
    return prefix.charAt(0).toUpperCase() + prefix.slice(1);
  };

  // Auth Handlers
  const handleLogin = async (email, password) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.detail || data.error || 'Invalid email or password. Please check your credentials.' };
      }

      const loggedUser = {
        id: data.user.id,
        email: data.user.email,
        full_name: data.user.full_name || formatUserName(email)
      };

      setDocuments([]);
      saveUserSession(loggedUser);
      setActiveTab('home');
      fetchDocuments(loggedUser.id);
      return { success: true };
    } catch (err) {
      return { success: false, error: 'Could not connect to authentication service. Please check your connection.' };
    }
  };

  const handleSignUp = async (email, password, fullName) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, full_name: fullName })
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.detail || data.error || 'Sign up failed. Please check your details.' };
      }

      if (data.requires_confirmation || !data.session) {
        return { success: true, requires_confirmation: true };
      }

      const newUser = {
        id: data.user.id,
        email: data.user.email,
        full_name: data.user.full_name || fullName || formatUserName(email)
      };

      setDocuments([]);
      saveUserSession(newUser);
      setActiveTab('home');
      fetchDocuments(newUser.id);
      return { success: true, requires_confirmation: false };
    } catch (err) {
      return { success: false, error: 'Could not connect to authentication service.' };
    }
  };

  const handleGoogleAuth = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/google-url?redirect_to=${encodeURIComponent(window.location.origin)}`);
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
    } catch (e) {
      console.error("Google auth error:", e);
    }
    const demoGoogleUser = { id: 'demo-google-user', email: 'alex.smith@university.edu', full_name: 'Alex Smith' };
    setDocuments([]);
    saveUserSession(demoGoogleUser);
    setActiveTab('home');
    fetchDocuments(demoGoogleUser.id);
  };

  const handleGuestMode = () => {
    const guestUser = { id: 'guest', full_name: 'Guest User', email: '' };
    saveUserSession(guestUser);
    setActiveTab('home');
    fetchDocuments('guest');
  };

  const handleLogout = () => {
    const guestObj = { id: 'guest', full_name: 'Guest User', email: '' };
    setDocuments([]);
    setActiveSession(null);
    saveUserSession(guestObj);
    setActiveTab('home');
    fetchDocuments('guest');
  };

  // Session Handlers
  const handleUploadFiles = async (files) => {
    setIsProcessing(true);
    const fileName = files[0]?.name || 'Study Material';
    const cleanTitle = fileName.replace(/\.[^/.]+$/, '');
    
    // Optimistically add document with "• Summarizing..." status tag
    const tempDocItem = {
      title: cleanTitle,
      source_name: fileName,
      status: '• Summarizing...',
      isSummarizing: true
    };

    setDocuments(prev => [tempDocItem, ...prev.filter(d => (typeof d === 'string' ? d : d.source_name || d.title) !== fileName)]);

    // Instantly transition to workspace with summarizing indicator
    setActiveSession({
      thread_id: 'summarizing-' + Date.now(),
      source_names: [fileName],
      summaries: { Overview: '• Summarizing your document... Sensei is parsing pages and extracting key concepts.' },
      chatHistory: [{ role: 'assistant', content: `Summarizing ${cleanTitle}... Ask any question once processing finishes.` }]
    });
    setIsNewSessionOpen(false);
    setActiveTab('summary');

    const formData = new FormData();
    formData.append('user_id', user ? user.id : 'guest');
    files.forEach((file) => formData.append('files', file));

    try {
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const newSession = {
          thread_id: data.thread_id,
          source_names: data.source_names,
          summaries: data.summaries,
          chatHistory: [
            { role: 'assistant', content: data.initial_message }
          ]
        };
        setActiveSession(newSession);
        if (data.summaries) {
          Object.entries(data.summaries).forEach(([sName, sText]) => {
            saveCachedSummary(sName, sText);
          });
        }
        fetchDocuments();
        setToast({
          type: 'success',
          message: `"${fileName}" has been summarized and vector indexed.`
        });
      } else {
        setToast({
          type: 'error',
          message: "Upload error: " + (data.detail || "Failed to process files")
        });
      }
    } catch (e) {
      setToast({
        type: 'error',
        message: "Error processing upload: " + e.message
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSelectExistingSession = async (sourceNames) => {
    const docName = Array.isArray(sourceNames) ? sourceNames[0] : sourceNames;
    const cleanTitle = customTitles[docName] || (typeof docName === 'string' ? docName.replace(/\.[^/.]+$/, '') : (docName.title || 'Document'));

    // Token optimization: check if summary is already cached in memory or storage
    const existingSummary = cachedSummaries[docName];
    if (existingSummary) {
      setActiveSession({
        thread_id: 'session-' + Date.now(),
        source_names: [typeof docName === 'string' ? docName : docName.source_name || docName.title],
        summaries: typeof existingSummary === 'string' ? { [docName]: existingSummary } : existingSummary,
        chatHistory: [
          { role: 'assistant', content: `Welcome back to ${cleanTitle}. Your summary is loaded.` }
        ]
      });
      setActiveTab('summary');

      // Async background thread registration without re-running token generation
      fetch(`${API_BASE}/api/start-existing-session?user_id=${user ? user.id : 'guest'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Array.isArray(sourceNames) ? sourceNames : [sourceNames])
      }).catch(() => {});
      return;
    }

    // Instant optimistic transition (<10ms UI latency)
    setActiveSession({
      thread_id: 'loading-' + Date.now(),
      source_names: [typeof docName === 'string' ? docName : docName.source_name || docName.title],
      summaries: { Overview: `Loading notes for ${cleanTitle}...` },
      chatHistory: [{ role: 'assistant', content: `Opening ${cleanTitle}...` }]
    });
    setActiveTab('summary');
    setIsProcessing(true);

    try {
      const res = await fetch(`${API_BASE}/api/start-existing-session?user_id=${user ? user.id : 'guest'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Array.isArray(sourceNames) ? sourceNames : [sourceNames])
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const newSession = {
          thread_id: data.thread_id,
          source_names: data.source_names,
          summaries: data.summaries,
          chatHistory: [
            { role: 'assistant', content: data.initial_message }
          ]
        };
        setActiveSession(newSession);
        if (data.summaries) {
          Object.entries(data.summaries).forEach(([sName, sText]) => {
            saveCachedSummary(sName, sText);
          });
        }
      }
    } catch (e) {
      console.error("Error loading existing session:", e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRenameSession = async (sourceName, newTitle) => {
    if (!sourceName || !newTitle) return;
    setCustomTitles(prev => {
      const updated = { ...prev, [sourceName]: newTitle };
      try {
        localStorage.setItem('sensei_doc_titles', JSON.stringify(updated));
      } catch (e) {
        console.error("Error saving custom titles:", e);
      }
      return updated;
    });

    try {
      const userId = user && user.id !== 'guest' ? user.id : 'guest';
      await fetch(`${API_BASE}/api/documents/rename`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          source_name: sourceName,
          new_title: newTitle
        })
      });
    } catch (e) {
      console.error("Backend rename failed:", e);
    }

    setToast({
      type: 'success',
      message: `Session renamed to "${newTitle}".`
    });
  };

  const handleDeleteDocument = async (sourceName) => {
    try {
      const userId = user && user.id !== 'guest' ? user.id : 'guest';
      const res = await fetch(`${API_BASE}/api/documents/delete?source_name=${encodeURIComponent(sourceName)}&user_id=${userId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDocuments(prev => prev.filter(d => (typeof d === 'string' ? d : d.source_name || d.title) !== sourceName));
        setCustomTitles(prev => {
          const updated = { ...prev };
          delete updated[sourceName];
          try { localStorage.setItem('sensei_doc_titles', JSON.stringify(updated)); } catch (e) {}
          return updated;
        });
        setCachedSummaries(prev => {
          const updated = { ...prev };
          delete updated[sourceName];
          try { localStorage.setItem('sensei_cached_summaries', JSON.stringify(updated)); } catch (e) {}
          return updated;
        });

        if (activeSession && activeSession.source_names && activeSession.source_names.includes(sourceName)) {
          setActiveSession(null);
          setActiveTab('home');
        }
        setToast({
          type: 'success',
          message: `Session "${sourceName.replace(/\.[^/.]+$/, '')}" was permanently deleted.`
        });
      } else {
        setToast({
          type: 'error',
          message: "Failed to delete: " + (data.detail || "Error deleting file")
        });
      }
    } catch (e) {
      console.error("Error deleting document:", e);
      setToast({
        type: 'error',
        message: "Network error occurred while deleting document."
      });
    }
  };

  // Chat Q&A Handler
  const handleSendMessage = async (messageText) => {
    if (!activeSession) return;
    setIsChatSending(true);

    const updatedHistory = [...activeSession.chatHistory, { role: 'user', content: messageText }];
    setActiveSession({ ...activeSession, chatHistory: updatedHistory });

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user ? user.id : 'guest',
          thread_id: activeSession.thread_id,
          source_names: activeSession.source_names,
          message: messageText
        })
      });
      const data = await res.json();

      if (res.ok && data.content) {
        setActiveSession((prev) => ({
          ...prev,
          chatHistory: [...prev.chatHistory, { role: 'assistant', content: data.content, citations: data.citations || [] }]
        }));
      }
    } catch (e) {
      console.error("Error sending message:", e);
    } finally {
      setIsChatSending(false);
    }
  };

  // 1. If activeTab is 'auth' (or user is signing in), render AuthView
  if (activeTab === 'auth') {
    return (
      <AuthView
        onLogin={handleLogin}
        onSignUp={handleSignUp}
        onGoogleAuth={handleGoogleAuth}
        onGuestMode={handleGuestMode}
      />
    );
  }

  // 2. 404 View
  if (activeTab === '404') {
    return (
      <NotFoundView
        onGoHome={() => setActiveTab('home')}
      />
    );
  }

  // 3. Main Sensei Application Layout
  return (
    <div className="min-h-screen bg-[#fafafa] text-[#1a1a1a] flex font-sans">
      {/* Sidebar Navigation */}
      {!isSidebarCollapsed && (
        <Sidebar
          user={user}
          activeSession={activeSession}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onOpenAuth={() => setActiveTab('auth')}
          onToggleCollapse={() => setIsSidebarCollapsed(true)}
          customTitles={customTitles}
        />
      )}

      {/* Floating Unhide Sidebar Button when Collapsed */}
      {isSidebarCollapsed && (
        <button
          type="button"
          onClick={() => setIsSidebarCollapsed(false)}
          className="fixed top-4 left-4 z-40 h-9 px-3 rounded-lg bg-white border border-[#e4e3df] text-[#5f5f5b] hover:text-[#1a1a1a] hover:bg-[#f5f5f3] shadow-xs cursor-pointer transition-colors flex items-center gap-2 text-xs font-semibold font-sans-ui"
          title="Show sidebar"
        >
          <PanelLeftOpen className="size-4" strokeWidth={1.8} />
          <span>Show Sidebar</span>
        </button>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 bg-[#fafafa] ${isSidebarCollapsed ? 'pt-8 md:pt-4' : ''}`}>
        {activeTab === 'home' && (
          <HomeView
            documents={documents}
            user={user}
            onNewSession={() => setIsNewSessionOpen(true)}
            onSelectSession={handleSelectExistingSession}
            onDeleteSession={handleDeleteDocument}
            onRenameSession={handleRenameSession}
            onTabChange={setActiveTab}
            customTitles={customTitles}
          />
        )}

        {activeTab === 'sessions' && (
          <SessionsView
            documents={documents}
            user={user}
            onNewSession={() => setIsNewSessionOpen(true)}
            onSelectSession={handleSelectExistingSession}
            onDeleteSession={handleDeleteDocument}
            onRenameSession={handleRenameSession}
            onTabChange={setActiveTab}
            customTitles={customTitles}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            user={user}
            onLogout={handleLogout}
            onOpenAuth={() => setActiveTab('auth')}
          />
        )}

        {(activeTab === 'summary' || activeTab === 'ask') && (
          <UnifiedWorkspace
            session={activeSession}
            onSendMessage={handleSendMessage}
            isChatSending={isChatSending}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            API_BASE={API_BASE}
            user={user}
            customTitles={customTitles}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardsTab
            session={activeSession}
            user={user}
            API_BASE={API_BASE}
            onTabChange={setActiveTab}
            documents={documents}
            customTitles={customTitles}
          />
        )}

        {activeTab === 'quiz' && (
          <QuizTab
            session={activeSession}
            user={user}
            API_BASE={API_BASE}
            onTabChange={setActiveTab}
            documents={documents}
            customTitles={customTitles}
          />
        )}
      </div>

      {/* Upload Material Modal */}
      <NewSessionModal
        isOpen={isNewSessionOpen}
        onClose={() => setIsNewSessionOpen(false)}
        onUpload={handleUploadFiles}
        onSelectExisting={handleSelectExistingSession}
        existingDocs={documents}
        isProcessing={isProcessing}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#1a1a1a] text-white px-4 py-3 rounded-xl shadow-2xl border border-white/10 animate-fade-in text-xs font-medium">
          {toast.type === 'success' ? (
            <CheckCircle2 className="size-4 text-[#4ade80] shrink-0" />
          ) : (
            <AlertCircle className="size-4 text-[#f87171] shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-white/60 hover:text-white cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
