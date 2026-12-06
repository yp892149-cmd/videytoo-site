import React from 'react';
import { Link } from '../lib/router';
import { BrandLogo } from './Navbar';
import type { SiteSettings } from '../types';

interface FooterProps {
  settings: SiteSettings;
}

export function Footer({ settings }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-[#1e2233] bg-[#07080d]">
      <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-block">
              <BrandLogo />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              {settings.site_tagline ||
                'Platform berbagi dan streaming video modern berbahasa Indonesia dengan pemutar adaptif dan tautan berbagi instan.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h3 className="text-sm font-semibold text-white">Jelajahi</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li>
                  <Link to="/" className="hover:text-white transition-colors">
                    Beranda
                  </Link>
                </li>
                <li>
                  <Link to="/videos" className="hover:text-white transition-colors">
                    Semua Video
                  </Link>
                </li>
                <li>
                  <Link to="/trending" className="hover:text-white transition-colors">
                    Trending
                  </Link>
                </li>
                <li>
                  <Link to="/search" className="hover:text-white transition-colors">
                    Pencarian
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">Informasi</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li>
                  <Link to="/tentang" className="hover:text-white transition-colors">
                    Tentang Kami
                  </Link>
                </li>
                <li>
                  <Link to="/kontak" className="hover:text-white transition-colors">
                    Hubungi Kami
                  </Link>
                </li>
                <li>
                  <Link to="/privasi" className="hover:text-white transition-colors">
                    Kebijakan Privasi
                  </Link>
                </li>
                <li>
                  <Link to="/ketentuan" className="hover:text-white transition-colors">
                    Ketentuan Layanan
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">Pengelola</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li>
                  <Link to="/admin" className="hover:text-white transition-colors">
                    Panel Admin
                  </Link>
                </li>
                {settings.contact_email && (
                  <li className="pt-1 text-xs text-slate-500 break-all">
                    {settings.contact_email}
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#1e2233] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>
            © {year} {settings.footer_text || 'VIDEYTOO. Seluruh hak cipta dilindungi.'}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privasi" className="hover:text-slate-300 transition-colors">
              Privasi
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/ketentuan" className="hover:text-slate-300 transition-colors">
              Ketentuan
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/kontak" className="hover:text-slate-300 transition-colors">
              Kontak
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
