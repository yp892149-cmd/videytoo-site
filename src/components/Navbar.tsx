import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useRouter } from '../lib/router';

interface NavbarProps {
  isAdminAuthed: boolean;
}

export function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="vtBrandGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="26" height="26" rx="7" fill="url(#vtBrandGrad)" />
        <path d="M11.2 9.1L19.6 14L11.2 18.9V9.1Z" fill="#FFFFFF" />
      </svg>
      <span>VIDEYTOO</span>
    </span>
  );
}

const NAV_LINKS = [
  { to: '/', label: 'Beranda' },
  { to: '/videos', label: 'Video' },
  { to: '/trending', label: 'Trending' },
  { to: '/search', label: 'Cari' },
  { to: '/tentang', label: 'Tentang' },
];

export function Navbar({ isAdminAuthed }: NavbarProps) {
  const { pathname } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (to: string) => {
    if (to === '/') return pathname === '/';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#1e2233] bg-[#050508]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="whitespace-nowrap shrink-0 focus-visible:rounded-md"
          aria-label="VIDEYTOO Beranda"
        >
          <BrandLogo />
        </Link>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative py-5 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-violet-500 to-blue-500"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#121521] border border-[#2d334a] px-4 py-2 text-xs font-semibold text-white hover:border-violet-500/70 hover:bg-[#191d2d] transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            {isAdminAuthed ? 'Dashboard Admin' : 'Admin'}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-[#1e2233] text-slate-200 hover:bg-[#121521] transition-colors"
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#1e2233] bg-[#0b0d14] px-4 py-4">
          <nav aria-label="Navigasi seluler" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-violet-600/15 text-white'
                      : 'text-slate-300 hover:bg-[#121521] hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 pt-2 border-t border-[#1e2233]">
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
              >
                {isAdminAuthed ? 'Buka Dashboard Admin' : 'Masuk Admin'}
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
