import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ToastStack, type ToastMessage } from './components/Toast';
import { Link, RouterProvider, useRouter } from './lib/router';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/StaticPages';
import { TrendingPage } from './pages/TrendingPage';
import { VideosPage } from './pages/VideosPage';
import { WatchPage } from './pages/WatchPage';
import { fetchAuthStatus, fetchBootstrap, getBackendMode } from './services/api';
import type { Advertisement, AuthStatus, Category, SiteSettings } from './types';

const INITIAL_SETTINGS: SiteSettings = {
  site_name: 'VIDEYTOO',
  site_tagline: 'Platform berbagi dan streaming video modern berbahasa Indonesia.',
  adsense_publisher_id: '',
  adsense_approved: 'false',
  adsense_enabled: 'false',
  contact_email: 'halo@videytoo.id',
  max_upload_mb: '500',
  footer_text: 'VIDEYTOO. Seluruh hak cipta dilindungi.',
};

function NotFoundPage() {
  return (
    <main className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-mono text-sm font-semibold text-violet-400">404</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-white">
        Halaman tidak ditemukan
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        Alamat yang Anda buka tidak tersedia atau telah dipindahkan.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
      >
        Kembali ke Beranda
      </Link>
    </main>
  );
}

function AppShell() {
  const { pathname } = useRouter();
  const toastIdRef = useRef(1);

  const [categories, setCategories] = useState<Category[]>([]);
  const [advertisements, setAdvertisements] = useState<Advertisement[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(INITIAL_SETTINGS);
  const [maxUploadMb, setMaxUploadMb] = useState<number>(500);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    mode: getBackendMode(),
    needsSetup: false,
    envConfigured: false,
    authenticated: false,
    admin: null,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const boot = await fetchBootstrap();
      setCategories(boot.categories);
      setAdvertisements(boot.advertisements);
      setSettings(boot.settings);
      setMaxUploadMb(boot.maxUploadMb);
    } catch {
      // Keep graceful defaults if bootstrap transiently fails
    }
  }, []);

  const loadAuthStatus = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
    } catch {
      // Unauthenticated fallback
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
    loadAuthStatus();
  }, [loadBootstrap, loadAuthStatus]);

  // Match route
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const watchMatch = /^\/watch\/([^/]+)$/.exec(cleanPath);

  let pageNode: React.ReactNode;
  if (cleanPath === '/') {
    pageNode = (
      <HomePage
        categories={categories}
        advertisements={advertisements}
        settings={settings}
        onNotify={notify}
      />
    );
  } else if (cleanPath === '/videos') {
    pageNode = (
      <VideosPage
        categories={categories}
        advertisements={advertisements}
        settings={settings}
      />
    );
  } else if (cleanPath === '/trending') {
    pageNode = <TrendingPage advertisements={advertisements} settings={settings} />;
  } else if (cleanPath === '/search' || cleanPath === '/cari') {
    pageNode = <SearchPage categories={categories} />;
  } else if (watchMatch) {
    pageNode = (
      <WatchPage
        slugOrId={decodeURIComponent(watchMatch[1])}
        advertisements={advertisements}
        settings={settings}
        onNotify={notify}
      />
    );
  } else if (cleanPath === '/admin') {
    pageNode = (
      <AdminPage
        authStatus={authStatus}
        onAuthChange={loadAuthStatus}
        categories={categories}
        advertisements={advertisements}
        settings={settings}
        maxUploadMb={maxUploadMb}
        onRefreshBootstrap={loadBootstrap}
        onSettingsUpdated={setSettings}
        onAdsUpdated={setAdvertisements}
        onNotify={notify}
      />
    );
  } else if (cleanPath === '/tentang' || cleanPath === '/about') {
    pageNode = <AboutPage />;
  } else if (cleanPath === '/privasi' || cleanPath === '/privacy') {
    pageNode = <PrivacyPage settings={settings} />;
  } else if (cleanPath === '/ketentuan' || cleanPath === '/terms') {
    pageNode = <TermsPage settings={settings} />;
  } else if (cleanPath === '/kontak' || cleanPath === '/contact') {
    pageNode = <ContactPage settings={settings} />;
  } else {
    pageNode = <NotFoundPage />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050508] text-slate-100">
      <Navbar isAdminAuthed={authStatus.authenticated} />
      <div className="flex-1">{pageNode}</div>
      <Footer settings={settings} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#050508] px-4 text-center text-slate-100">
          <div className="max-w-md rounded-2xl border border-rose-500/35 bg-[#0b0d14] p-7">
            <h1 className="font-display text-xl font-bold text-white">
              Terjadi kesalahan pada tampilan website
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-rose-200/90">
              {this.state.error.message || 'Kesalahan tidak terduga saat memuat halaman.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[40px] items-center rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <RouterProvider>
        <AppShell />
      </RouterProvider>
    </AppErrorBoundary>
  );
}
