import React from 'react';

export default function NotFoundView({ onGoHome }) {
  return (
    <div className="min-h-screen w-full bg-[#fafafa] flex flex-col p-8 md:p-12 font-sans select-none">
      {/* Brand Header */}
      <div className="flex items-center gap-2.5">
        <img
          src="/app-icon-1x.png"
          srcSet="/app-icon-1x.png 1x, /app-icon-2x.png 2x"
          alt="Sensei"
          className="size-7 rounded-lg object-contain shadow-2xs border border-[#e4e3df]/60"
        />
        <span className="text-lg font-semibold text-[#1a1a1a] tracking-tight">Sensei</span>
      </div>

      {/* 404 Center Section */}
      <div className="flex-1 flex flex-col justify-center items-start max-w-md mx-auto w-full">
        <span className="text-xs font-semibold text-[#5f5f5b] mb-2 block">
          Error 404
        </span>
        <h1 className="text-3xl md:text-4xl font-semibold text-[#1a1a1a] tracking-tight">
          This page doesn't exist
        </h1>
        <p className="mt-3 text-sm text-[#5f5f5b] leading-relaxed">
          The link may be broken, or the page may have moved. Your documents are safe.
        </p>

        <button
          onClick={onGoHome}
          className="mt-6 bg-[#2b5747] hover:bg-[#234538] text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-2xs"
        >
          Go to your documents
        </button>
      </div>
    </div>
  );
}
