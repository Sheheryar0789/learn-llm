import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import DashboardView from './components/DashboardView';
import SessionsView from './components/SessionsView';
import SettingsView from './components/SettingsView';
import UnifiedWorkspace from './components/UnifiedWorkspace';
import NewSessionModal from './components/NewSessionModal';
import AuthModal from './components/AuthModal';
import AuthView from './components/AuthView';
import NotFoundView from './components/NotFoundView';
import { CheckCircle2, AlertCircle, X, ChevronRight } from 'lucide-react';
import { 
  supabase, 
  signInWithGoogle, 
  signInWithEmail, 
  signUpWithEmail, 
  signOutUser, 
  getSession 
} from './utils/supabase';
import { API_BASE } from './utils/config';

const DEFAULT_SETTINGS = {
  theme: 'light',
  aiPersonality: 'direct',       // 'direct' | 'teacher' | 'socratic'
  searchScope: 'strict',         // 'strict' | 'hybrid'
  summaryStyle: 'detailed',      // 'detailed' | 'concise'
  quizCount: 10,                 // 10 | 15 | 20
  quizDifficulty: 'Medium',      // 'Easy' | 'Medium' | 'Hard'
  flashcardCount: 10,            // 10 | 15 | 20
  fontSize: 'medium'             // 'small' | 'medium' | 'large'
};

export default function App() {
  // User profile: Strictly authenticated users only. Null means unauthenticated (shows AuthView)
  const [user, setUser] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      // If user came via reset token or password recovery, prioritize password reset over auto-login
      if (params.get('reset_token') || (typeof window !== 'undefined' && window.location.hash.includes('type=recovery'))) {
        return null;
      }
      const saved = localStorage.getItem('sensei_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id && parsed.id !== 'guest') return parsed;
      }
    } catch (e) {}
    return null;
  });

  // Settings
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('sensei_preferences');
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch (e) {}
    return DEFAULT_SETTINGS;
  });

  // Navigation: 'dashboard' | 'sessions' | 'settings' | 'workspace'
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeSession, setActiveSession] = useState(null);

  // Data collections (Strictly user-isolated)
  const [folders, setFolders] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [metrics, setMetrics] = useState({
    total_sessions: 0,
    total_folders: 0,
    flashcards_reviewed: 0,
    quizzes_completed: 0
  });

  // Modals & UI states
  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isChatSending, setIsChatSending] = useState(false);
  const [toast, setToast] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [resetState, setResetState] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('reset_token');
      const email = params.get('email');
      if (token) {
        return { mode: 'reset-password', token, email: email || '' };
      }
      if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
        return { mode: 'reset-password', token: 'supabase-recovery', email: email || '' };
      }
    } catch (e) {}
    return { mode: 'login', token: '', email: '' };
  });

  // Apply theme and font size to document root
  useEffect(() => {
    const root = document.documentElement;
    
    // Theme
    let isDark = false;
    if (settings.theme === 'dark') {
      isDark = true;
    } else if (settings.theme === 'light') {
      isDark = false;
    } else {
      isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    if (isDark) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }

    // Font size
    root.setAttribute('data-font-size', settings.fontSize || 'medium');

    // Save preferences
    try {
      localStorage.setItem('sensei_preferences', JSON.stringify(settings));
    } catch (e) {}
  }, [settings]);

  // Sync user profile to backend to trigger storage & store data migration from guest
  const syncProfileToBackend = async (profile) => {
    if (!profile || !profile.id || profile.id === 'guest') return;
    try {
      await fetch(`${API_BASE}/api/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile)
      });
    } catch (e) {
      console.warn("Backend profile sync notice:", e);
    }
  };

  // Fetch initial data from backend for authenticated user
  const fetchAllData = async (userId = user?.id) => {
    if (!userId || userId === 'guest') {
      setFolders([]);
      setSessions([]);
      setMetrics({
        total_sessions: 0,
        total_folders: 0,
        flashcards_reviewed: 0,
        quizzes_completed: 0
      });
      return;
    }
    try {
      // Folders
      const foldersRes = await fetch(`${API_BASE}/api/folders?user_id=${userId}`);
      if (foldersRes.ok) {
        const data = await foldersRes.json();
        if (data.folders) setFolders(data.folders);
      }

      // Sessions
      const sessionsRes = await fetch(`${API_BASE}/api/sessions?user_id=${userId}`);
      if (sessionsRes.ok) {
        const data = await sessionsRes.json();
        if (data.sessions) {
          const mapped = data.sessions.map((s) => ({
            ...s,
            chatHistory: s.chatHistory || s.chat_history || []
          }));
          setSessions(mapped);
        }
      }

      // Metrics
      const metricsRes = await fetch(`${API_BASE}/api/metrics?user_id=${userId}`);
      if (metricsRes.ok) {
        const data = await metricsRes.json();
        setMetrics(data);
      }
    } catch (e) {
      console.warn("Notice loading data from backend:", e);
    }
  };

  useEffect(() => {
    if (user?.id && user.id !== 'guest') {
      fetchAllData(user.id);
    }
  }, [user?.id]);

  // Supabase OAuth redirect & session detection
  useEffect(() => {
    const handleAuthRedirect = async () => {
      try {
        // 1. Check if OAuth redirect returned a code
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code) {
          try {
            await supabase.auth.exchangeCodeForSession(code);
          } catch (e) {
            // Fallback to backend exchange endpoint
            try {
              const res = await fetch(`${API_BASE}/api/auth/exchange-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code })
              });
              const data = await res.json();
              if (res.ok && data.user) {
                setUser(data.user);
                localStorage.setItem('sensei_profile', JSON.stringify(data.user));
                await syncProfileToBackend(data.user);
                fetchAllData(data.user.id);
              }
            } catch (backendErr) {
              console.warn("OAuth backend exchange error:", backendErr);
            }
          }
          // Clean the query string from URL
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        // 2. Hydrate session from Supabase client
        const session = await getSession();
        if (session?.user) {
          const authUser = {
            id: session.user.id,
            email: session.user.email,
            full_name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Student',
            avatar_url: session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || ''
          };
          setUser(authUser);
          localStorage.setItem('sensei_profile', JSON.stringify(authUser));
          await syncProfileToBackend(authUser);
          fetchAllData(authUser.id);
        }
      } catch (err) {
        console.error("Auth redirect handling error:", err);
      }
    };

    handleAuthRedirect();

    // 3. Listen to Supabase Auth State Changes
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setUser(null);
        setResetState({
          mode: 'reset-password',
          token: 'supabase-recovery',
          email: session?.user?.email || ''
        });
        return;
      }
      if (session?.user && resetState.mode !== 'reset-password') {
        const authUser = {
          id: session.user.id,
          email: session.user.email,
          full_name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Student',
          avatar_url: session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || ''
        };
        setUser(authUser);
        localStorage.setItem('sensei_profile', JSON.stringify(authUser));
        await syncProfileToBackend(authUser);
        fetchAllData(authUser.id);
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        localStorage.removeItem('sensei_profile');
        setFolders([]);
        setSessions([]);
        setActiveSession(null);
      }
    });

    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Settings & Profile Handlers
  const handleUpdateSettings = (newSettings) => {
    setSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      try {
        localStorage.setItem('sensei_preferences', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
    setToast({ type: 'success', message: 'Preferences updated.' });
  };

  const handleUpdateProfile = async (newProfile) => {
    if (!user) return;
    const updated = { ...user, ...newProfile };
    setUser(updated);
    try {
      localStorage.setItem('sensei_profile', JSON.stringify(updated));
      if (user.id && user.id !== 'guest') {
        await fetch(`${API_BASE}/api/profile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updated)
        });
      }
    } catch (e) {}
    setToast({ type: 'success', message: 'Profile saved.' });
  };

  const handleLogOut = async () => {
    try {
      await signOutUser();
    } catch (e) {}
    setUser(null);
    try {
      localStorage.removeItem('sensei_profile');
    } catch (e) {}
    setFolders([]);
    setSessions([]);
    setActiveSession(null);
    setActiveTab('dashboard');
    setToast({ type: 'success', message: 'Logged out successfully.' });
  };

  // AuthView Sign In / Sign Up / Google Handlers
  const handleAuthLogin = async (email, password) => {
    try {
      // 1. Authenticate with backend (enforces Google OAuth checks & password verification)
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = data.detail || 'Invalid email or password.';
        const isGoogle = detail.includes('Google') || data.is_google_user;
        return { success: false, error: detail, is_google_user: isGoogle };
      }

      let authUser = data.user;

      // 2. Also authenticate with Supabase client if available
      try {
        const { user: suUser } = await signInWithEmail(email, password);
        if (suUser) {
          authUser = {
            id: suUser.id,
            email: suUser.email,
            full_name: suUser.user_metadata?.full_name || suUser.email?.split('@')[0] || authUser?.full_name || 'Student',
            avatar_url: suUser.user_metadata?.avatar_url || authUser?.avatar_url || ''
          };
          try {
            await supabase.from('profiles').upsert({
              id: suUser.id,
              email: suUser.email,
              full_name: authUser.full_name
            });
          } catch (pErr) {}
        }
      } catch (suErr) {
        // Fall back to backend authenticated user
      }

      if (authUser) {
        setUser(authUser);
        try {
          localStorage.setItem('sensei_profile', JSON.stringify(authUser));
        } catch (e) {}
        await syncProfileToBackend(authUser);
        fetchAllData(authUser.id);
        return { success: true };
      }
      return { success: false, error: 'Could not log in.' };
    } catch (err) {
      return { success: false, error: err.message || 'Login failed.' };
    }
  };

  const handleAuthSignUp = async (email, password, fullName) => {
    try {
      let authUser = null;
      let requiresConfirmation = false;
      let errorMsg = '';

      // 1. Always register with backend DataStore so the account is immediately recognized
      try {
        const res = await fetch(`${API_BASE}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, full_name: fullName })
        });
        const data = await res.json();
        if (res.ok && data.user) {
          authUser = data.user;
        } else if (!res.ok) {
          errorMsg = data.detail || 'Sign up failed.';
        }
      } catch (backendErr) {
        console.warn("Backend signup sync error:", backendErr);
      }

      // 2. Also register with Supabase client
      try {
        const { user: suUser, session } = await signUpWithEmail(email, password, fullName);
        if (suUser) {
          authUser = {
            id: suUser.id,
            email: suUser.email,
            full_name: fullName || suUser.user_metadata?.full_name || suUser.email?.split('@')[0] || 'Student',
            avatar_url: ''
          };
          if (!session) {
            requiresConfirmation = true;
          }
          try {
            await supabase.from('profiles').upsert({
              id: suUser.id,
              email: suUser.email,
              full_name: authUser.full_name
            });
          } catch (pErr) {}
        }
      } catch (suErr) {
        if (!authUser) errorMsg = suErr.message;
      }

      if (authUser) {
        await syncProfileToBackend(authUser);
        return { success: true, requires_confirmation: true };
      }
      return { success: false, error: errorMsg || 'Sign up failed.' };
    } catch (err) {
      return { success: false, error: err.message || 'Sign up failed.' };
    }
  };

  const handleGoogleAuth = async () => {
    try {
      const redirectUri = window.location.origin;
      await signInWithGoogle(redirectUri);
    } catch (err) {
      // Fallback to backend redirect endpoint
      try {
        const redirectUri = window.location.origin;
        const res = await fetch(`${API_BASE}/api/auth/google-url?redirect_to=${encodeURIComponent(redirectUri)}`);
        const data = await res.json();
        if (res.ok && data.url) {
          window.location.href = data.url;
          return;
        }
      } catch (e) {}
      setToast({ type: 'error', message: err.message || 'Google sign-in is currently unavailable.' });
    }
  };

  // Auto-dismiss toast
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);







  // Folder Actions
  const handleCreateFolder = async (folderName) => {
    try {
      const res = await fetch(`${API_BASE}/api/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, name: folderName })
      });
      const data = await res.json();
      if (res.ok && data.folder) {
        setFolders((prev) => [...prev, data.folder]);
        fetchAllData(user.id);
        setToast({ type: 'success', message: `Folder "${folderName}" created.` });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not create folder.' });
    }
  };

  const handleRenameFolder = async (folderId, newName) => {
    try {
      const res = await fetch(`${API_BASE}/api/folders/${folderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, name: newName })
      });
      if (res.ok) {
        setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, name: newName } : f)));
        setSessions((prev) => prev.map((s) => (s.folder_id === folderId ? { ...s, folder_name: newName } : s)));
        setToast({ type: 'success', message: `Folder renamed to "${newName}".` });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not rename folder.' });
    }
  };

  const handleDeleteFolder = async (folderId) => {
    try {
      const res = await fetch(`${API_BASE}/api/folders/${folderId}?user_id=${user.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFolders((prev) => prev.filter((f) => f.id !== folderId));
        setSessions((prev) => prev.filter((s) => s.folder_id !== folderId));
        if (activeSession && activeSession.folder_id === folderId) {
          setActiveSession(null);
          setActiveTab('sessions');
        }
        fetchAllData(user.id);
        setToast({ type: 'success', message: 'Folder and contained sessions deleted.' });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not delete folder.' });
    }
  };

  // Session Actions
  const handleSelectSession = (session) => {
    setActiveSession({
      ...session,
      chatHistory: session.chatHistory || session.chat_history || []
    });
    setActiveTab('workspace');
  };

  const handleMoveSession = async (sessionId, destinationFolderId) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, folder_id: destinationFolderId })
      });
      const data = await res.json();
      if (res.ok && data.session) {
        setSessions((prev) => prev.map((s) => (s.id === sessionId ? data.session : s)));
        if (activeSession && activeSession.id === sessionId) {
          setActiveSession(data.session);
        }
        fetchAllData(user.id);
        setToast({ type: 'success', message: `Moved to folder "${data.session.folder_name}".` });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not move session.' });
    }
  };

  const handleRenameSession = async (sessionId, newTitle) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, title: newTitle })
      });
      const data = await res.json();
      if (res.ok && data.session) {
        setSessions((prev) => prev.map((s) => (s.id === sessionId ? data.session : s)));
        if (activeSession && activeSession.id === sessionId) {
          setActiveSession(data.session);
        }
        setToast({ type: 'success', message: `Session renamed to "${newTitle}".` });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not rename session.' });
    }
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}?user_id=${user.id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        if (activeSession && activeSession.id === sessionId) {
          setActiveSession(null);
          setActiveTab('sessions');
        }
        fetchAllData(user.id);
        setToast({ type: 'success', message: 'Session deleted.' });
      }
    } catch (e) {
      setToast({ type: 'error', message: 'Could not delete session.' });
    }
  };

  // Upload Multi-Document Session Handler
  const handleUploadMultiDocSession = async (files, folderId, sessionTitle) => {
    setIsProcessing(true);
    const formData = new FormData();
    formData.append('user_id', user.id);
    formData.append('folder_id', folderId || 'default');
    formData.append('session_title', sessionTitle || '');
    formData.append('summary_style', settings.summaryStyle || 'detailed');
    files.forEach((f) => formData.append('files', f));

    try {
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();

      if (res.ok && data.success && data.session) {
        const newSession = {
          ...data.session,
          chatHistory: [
            { role: 'assistant', content: data.initial_message }
          ]
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSession(newSession);
        setActiveTab('workspace');
        setIsNewSessionOpen(false);
        fetchAllData(user.id);
        setToast({
          type: 'success',
          message: `Session "${newSession.title}" indexed with ${files.length} document(s).`
        });
      } else {
        setToast({
          type: 'error',
          message: data.detail || 'Failed to process files.'
        });
      }
    } catch (e) {
      setToast({
        type: 'error',
        message: 'Upload network error: ' + e.message
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Chat Q&A Message Sender
  const handleSendMessage = async (messageText) => {
    if (!activeSession) return;
    setIsChatSending(true);

    const updatedHistory = [...(activeSession.chatHistory || []), { role: 'user', content: messageText }];
    setActiveSession({ ...activeSession, chatHistory: updatedHistory });

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          thread_id: activeSession.thread_id || 'thread-1',
          source_names: activeSession.source_names || [],
          message: messageText,
          personality: settings.aiPersonality || 'direct',
          search_scope: settings.searchScope || 'strict',
          session_id: activeSession.id
        })
      });
      const data = await res.json();

      if (res.ok && data.content) {
        setActiveSession((prev) => ({
          ...prev,
          chatHistory: [
            ...(prev.chatHistory || []),
            { role: 'assistant', content: data.content, citations: data.citations || [] }
          ]
        }));
      }
    } catch (e) {
      console.error("Error sending message:", e);
    } finally {
      setIsChatSending(false);
    }
  };

  // Strict Authentication Barrier: Zero guest access, zero unauthenticated data leaks
  if (!user || !user.id || user.id === 'guest') {
    return (
      <>
        <AuthView
          onLogin={handleAuthLogin}
          onSignUp={handleAuthSignUp}
          onGoogleAuth={handleGoogleAuth}
          API_BASE={API_BASE}
          initialMode={resetState.mode}
          initialResetToken={resetState.token}
          initialEmail={resetState.email}
        />
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#1a1a1a] dark:bg-[#222222] text-white px-4 py-3 rounded-xl shadow-2xl border border-white/10 dark:border-white/20 animate-fade-in text-xs font-medium font-sans-ui">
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
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#121212] text-[#1a1a1a] dark:text-[#f5f5f5] flex font-sans transition-colors">
      {/* Consolidated Sidebar (Dashboard, Sessions, Settings) */}
      {!isSidebarCollapsed && (
        <Sidebar
          user={user}
          activeSession={activeSession}
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (tab === 'workspace' && !activeSession) {
              setActiveTab('sessions');
            } else {
              setActiveTab(tab);
            }
          }}
          onToggleCollapse={() => setIsSidebarCollapsed(true)}
          onOpenAuth={() => setIsAuthModalOpen(true)}
        />
      )}

      {/* Floating Unhide Sidebar Button when Collapsed: Simple compact arrow, moved down */}
      {isSidebarCollapsed && (
        <button
          type="button"
          onClick={() => setIsSidebarCollapsed(false)}
          className="fixed top-16 left-3 z-40 size-8 rounded-full bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f5f5f3] dark:hover:bg-[#282828] shadow-sm cursor-pointer transition-colors flex items-center justify-center"
          title="Show sidebar"
        >
          <ChevronRight className="size-4" strokeWidth={2} />
        </button>
      )}

      {/* Main Content View Switcher */}
      <div className={`flex-1 flex flex-col min-w-0 bg-[#fafafa] dark:bg-[#121212] ${isSidebarCollapsed ? 'pt-8 md:pt-4' : ''}`}>
        {/* 1. Dashboard View */}
        {(activeTab === 'dashboard' || activeTab === 'home') && (
          <DashboardView
            metrics={metrics}
            sessions={sessions}
            user={user}
            onNewSession={() => setIsNewSessionOpen(true)}
            onSelectSession={handleSelectSession}
            onTabChange={setActiveTab}
          />
        )}

        {/* 2. Sessions View */}
        {activeTab === 'sessions' && (
          <SessionsView
            folders={folders}
            sessions={sessions}
            user={user}
            onNewSession={() => setIsNewSessionOpen(true)}
            onSelectSession={handleSelectSession}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onRenameSession={handleRenameSession}
            onMoveSession={handleMoveSession}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {/* 3. Settings View */}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            user={user}
            onUpdateProfile={handleUpdateProfile}
            onLogOut={handleLogOut}
          />
        )}

        {/* 4. Unified Session Workspace View */}
        {activeTab === 'workspace' && activeSession && (
          <UnifiedWorkspace
            session={activeSession}
            user={user}
            settings={settings}
            folders={folders}
            onSendMessage={handleSendMessage}
            isChatSending={isChatSending}
            onBack={() => setActiveTab('sessions')}
            onMoveSession={handleMoveSession}
            onRenameSession={handleRenameSession}
            API_BASE={API_BASE}
            onMetricRecorded={fetchAllData}
          />
        )}

        {/* 404 Fallback */}
        {activeTab === '404' && (
          <NotFoundView onGoHome={() => setActiveTab('dashboard')} />
        )}
      </div>

      {/* Upload Multi-Document Material Modal */}
      <NewSessionModal
        isOpen={isNewSessionOpen}
        onClose={() => setIsNewSessionOpen(false)}
        onUpload={handleUploadMultiDocSession}
        folders={folders}
        isProcessing={isProcessing}
      />

      {/* User Sign In / Sign Up Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={(authenticatedUser) => {
          setUser(authenticatedUser);
          try {
            localStorage.setItem('sensei_profile', JSON.stringify(authenticatedUser));
          } catch (e) {}
          fetchAllData(authenticatedUser.id);
          setToast({
            type: 'success',
            message: `Signed in as ${authenticatedUser.full_name || authenticatedUser.email}!`
          });
        }}
        API_BASE={API_BASE}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#1a1a1a] dark:bg-[#222222] text-white px-4 py-3 rounded-xl shadow-2xl border border-white/10 dark:border-white/20 animate-fade-in text-xs font-medium font-sans-ui">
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
