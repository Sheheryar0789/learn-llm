import React, { useState } from 'react';

export default function SettingsView({ user, onLogout, onOpenAuth }) {
  const isGuest = !user?.email || user?.id === 'guest';

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 md:px-12 md:py-16 flex-1 bg-[#fafafa]">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a]">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-[#5f5f5b]">
          Manage your profile and how you sign in.
        </p>
      </div>

      {/* Profile Section */}
      <section className="mt-10 border-t border-[#e4e3df] pt-8 pb-10 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
        <div>
          <h2 className="text-sm font-semibold text-[#1a1a1a]">Profile</h2>
          <p className="mt-0.5 text-xs text-[#5f5f5b] leading-relaxed">
            Provided by authentication.
          </p>
        </div>

        <div className="max-w-md">
          <div className="mb-2">
            <span className="text-xs font-medium text-[#5f5f5b] block mb-1.5">Full name</span>
            <div className="flex items-center gap-2.5">
              <p className="text-sm font-semibold text-[#1a1a1a]">
                {user?.full_name || 'Guest User'}
              </p>
              <span className="text-[11px] font-medium text-[#2b5747] bg-[#e8efeb] px-2 py-0.5 rounded-full">
                {isGuest ? 'Guest Session' : 'Verified by Auth'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#888888]">
              Your name is provided by your login account and cannot be modified here.
            </p>
          </div>
        </div>
      </section>

      {/* Account Section */}
      <section className="border-t border-[#e4e3df] pt-8 pb-10 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
        <div>
          <h2 className="text-sm font-semibold text-[#1a1a1a]">Account</h2>
          <p className="mt-0.5 text-xs text-[#5f5f5b] leading-relaxed">
            Your sign-in details.
          </p>
        </div>

        <div className="max-w-md">
          <div className="mb-4">
            <span className="text-xs font-medium text-[#5f5f5b] block mb-1">Email</span>
            <p className="text-sm font-medium text-[#1a1a1a]">
              {user?.email || 'Not signed in'}
            </p>
          </div>

          <div className="mb-6">
            <span className="text-xs font-medium text-[#5f5f5b] block mb-1">Sign-in method</span>
            <p className="text-sm font-medium text-[#1a1a1a]">
              {isGuest ? 'Guest mode' : 'Supabase Email / Google account'}
            </p>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="bg-[#2b5747] hover:bg-[#234538] text-white px-5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              Sign in / Create Account
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="border border-[#e4e3df] bg-white hover:bg-[#f1f1ef] text-[#1a1a1a] px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              Sign out
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
