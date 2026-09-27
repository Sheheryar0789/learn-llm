import React, { useState, useRef } from 'react';
import { 
  Sun, 
  Moon, 
  Monitor, 
  Sparkles, 
  Search, 
  FileText, 
  HelpCircle, 
  Layers, 
  Type, 
  User, 
  Upload, 
  Check, 
  RotateCcw,
  ShieldCheck,
  LogOut
} from 'lucide-react';

export default function SettingsView({
  settings = {},
  onUpdateSettings,
  user,
  onUpdateProfile,
  onLogOut
}) {
  const [displayName, setDisplayName] = useState(user?.full_name || 'Student');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || '');
  const [profileSaved, setProfileSaved] = useState(false);
  const fileInputRef = useRef(null);

  // Helper to handle avatar file upload
  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('Image must be smaller than 2 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Data = event.target.result;
        setAvatarPreview(base64Data);
        if (onUpdateProfile) {
          onUpdateProfile({ full_name: displayName, avatar_url: base64Data });
        }
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 2500);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    if (onUpdateProfile) {
      onUpdateProfile({ full_name: displayName.trim(), avatar_url: avatarPreview });
    }
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10 md:px-12 md:py-14 flex-1 bg-[#fafafa] dark:bg-[#121212] font-sans-ui transition-colors">
      {/* Header */}
      <header className="pb-8 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
          Settings & Preferences
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[#5f5f5b] dark:text-[#a3a3a3]">
          Configure your study assistant defaults, reading ergonomics, and AI model parameters.
        </p>
      </header>

      <div className="divide-y divide-[#e4e3df] dark:divide-[#2e2e2e]">
        {/* 1. Theme Configuration */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Theme</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Choose your preferred interface appearance. Dark mode uses pure neutral inverse tones.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {[
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'dark', label: 'Dark', icon: Moon }
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateSettings({ theme: id })}
                className={`flex-1 sm:flex-initial h-10 px-4 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-2xs ${
                  settings.theme === id
                    ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399]'
                    : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
                }`}
              >
                <Icon className="size-4" strokeWidth={1.8} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 2. AI Personality / Mode */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">AI Personality</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Tune how Sensei explains concepts during chat and Q&A sessions.
            </p>
          </div>

          <div className="max-w-md">
            <select
              value={settings.aiPersonality || 'direct'}
              onChange={(e) => onUpdateSettings({ aiPersonality: e.target.value })}
              className="w-full h-10 px-3 bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] dark:focus:border-[#34d399] cursor-pointer shadow-2xs"
            >
              <option value="direct">Direct — Factual, concise, straight to the answer</option>
              <option value="teacher">Teacher — Structured, comprehensive with real-world analogies</option>
              <option value="socratic">Socratic — Guided hints, thoughtful inquiry, self-realization</option>
            </select>

            <p className="mt-2 text-[11px] text-[#888888] dark:text-[#737373] leading-relaxed">
              {settings.aiPersonality === 'teacher' 
                ? 'Teacher mode provides rich pedagogical context and step-by-step reasoning.'
                : settings.aiPersonality === 'socratic'
                ? 'Socratic mode prompts you with guided questions to reinforce critical thinking.'
                : 'Direct mode gets right to the point with zero conversational filler.'}
            </p>
          </div>
        </section>

        {/* 3. Search & Grounding Scope */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Search & Grounding Scope</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Control whether external browser tools can be used to augment study material.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 max-w-lg">
            {/* Strict Document Only */}
            <div
              onClick={() => onUpdateSettings({ searchScope: 'strict' })}
              className={`p-4 rounded-xl border cursor-pointer transition-colors shadow-2xs ${
                settings.searchScope === 'strict'
                  ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb]/60 dark:bg-[#1f362a]/50'
                  : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-[#2b5747] dark:text-[#34d399]" />
                  <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                    Strict Document Only
                  </span>
                </div>
                <input
                  type="radio"
                  name="searchScope"
                  checked={settings.searchScope === 'strict'}
                  onChange={() => {}}
                  className="accent-[#2b5747] dark:accent-[#34d399]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
                Refuses to answer facts outside the indexed source files. Guarantees zero out-of-domain hallucinations.
              </p>
            </div>

            {/* Hybrid / Web Augmented */}
            <div
              onClick={() => onUpdateSettings({ searchScope: 'hybrid' })}
              className={`p-4 rounded-xl border cursor-pointer transition-colors shadow-2xs ${
                settings.searchScope === 'hybrid'
                  ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb]/60 dark:bg-[#1f362a]/50'
                  : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Search className="size-4 text-[#2b5747] dark:text-[#34d399]" />
                  <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                    Hybrid / Web Augmented
                  </span>
                </div>
                <input
                  type="radio"
                  name="searchScope"
                  checked={settings.searchScope === 'hybrid'}
                  onChange={() => {}}
                  className="accent-[#2b5747] dark:accent-[#34d399]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
                Uses document context first. When additional context or verification is needed, queries external sources to supplement missing context without showing raw links.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Summary Style */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Summary Style</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Default formatting for AI-generated document study guides.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {[
              { id: 'concise', label: 'Direct & Concise', desc: 'Bullet points & high-yield takeaways' },
              { id: 'detailed', label: 'Deep & Detailed', desc: 'Comprehensive narrative review' }
            ].map(({ id, label, desc }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateSettings({ summaryStyle: id })}
                className={`flex-1 sm:flex-initial p-3.5 rounded-xl border text-left cursor-pointer transition-colors shadow-2xs ${
                  settings.summaryStyle === id
                    ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399]'
                    : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
                }`}
              >
                <div className="text-xs font-semibold">{label}</div>
                <div className="text-[11px] opacity-80 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* 5. Font Size */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Reader Font Size</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Responsive typography scale applied dynamically across reading and study interfaces.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {[
              { id: 'small', label: 'Small', desc: 'Compact' },
              { id: 'medium', label: 'Medium', desc: 'Balanced' },
              { id: 'large', label: 'Large', desc: 'Enhanced Legibility' }
            ].map(({ id, label, desc }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateSettings({ fontSize: id })}
                className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs ${
                  settings.fontSize === id
                    ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399]'
                    : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
                }`}
              >
                <Type className="size-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 6. User Profile (NO EMAIL) */}
        <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">User Profile</h2>
            <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
              Your public avatar and display name across workspaces.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="max-w-md flex flex-col gap-5">
            {/* Avatar Uploader */}
            <div>
              <span className="text-xs font-semibold text-[#5f5f5b] dark:text-[#a3a3a3] block mb-2">
                Avatar Photo
              </span>
              <div className="flex items-center gap-4">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt={displayName}
                    className="size-16 rounded-full object-cover border border-[#e4e3df] dark:border-[#2e2e2e] shadow-xs"
                  />
                ) : (
                  <div className="size-16 rounded-full bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center font-bold text-lg border border-[#e4e3df] dark:border-[#2e2e2e]">
                    {displayName ? displayName.slice(0, 2).toUpperCase() : 'ST'}
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 px-3 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Upload className="size-3.5" />
                    <span>Upload image</span>
                  </button>
                  <span className="text-[11px] text-[#888888] dark:text-[#737373]">
                    PNG, JPG, or WebP up to 2 MB
                  </span>
                </div>
              </div>
            </div>

            {/* Display Name Field */}
            <div>
              <label className="text-xs font-semibold text-[#5f5f5b] dark:text-[#a3a3a3] block mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex Smith"
                className="w-full h-10 px-3.5 bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] dark:focus:border-[#34d399] shadow-2xs"
                required
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Check className="size-3.5" />
                <span>Save Profile</span>
              </button>

              {profileSaved && (
                <span className="text-xs font-semibold text-[#2b5747] dark:text-[#34d399] inline-flex items-center gap-1">
                  <Check className="size-3.5" />
                  <span>Profile updated</span>
                </span>
              )}
            </div>
          </form>
        </section>

        {/* 7. Account Session & Log Out */}
        {user && (
          <section className="py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start border-t border-[#e4e3df] dark:border-[#2e2e2e]">
            <div>
              <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Account & Security</h2>
              <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
                Manage your active authenticated session.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={onLogOut}
                className="h-9 px-4 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
              >
                <LogOut className="size-3.5" />
                <span>Log Out of Sensei</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
