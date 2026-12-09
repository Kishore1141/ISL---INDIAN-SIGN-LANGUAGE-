import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BackToTop, ScrollProgress, ScrollToTop } from "./ScrollEffects.jsx";
import GlobalDrop from "./GlobalDrop.jsx";
import { BookOpen, History, LayoutDashboard, Languages, Menu, Settings, Video, Workflow, X, LogIn } from "lucide-react";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import { Button } from "./ui.jsx";

const APP_LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/text", label: "Text Translation", icon: Languages },
  { to: "/video", label: "Video Translation", icon: Video },
  { to: "/history", label: "History", icon: History },
  { to: "/how-it-works", label: "How It Works", icon: Workflow },
  { to: "/about", label: "About ISL", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Settings },
];

const PUBLIC_LINKS = [
  { to: "/#features", label: "Features" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/about", label: "About" },
];

function NavItems({ onNavigate }) {
  return (
    <nav aria-label="Application" className="flex flex-col gap-1">
      {APP_LINKS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `focus-ring flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
              isActive ? "bg-cyanx/15 text-cyanx shadow-glow" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`
          }
        >
          <Icon size={18} aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  return (
    <div className="ambient min-h-screen">
      <ScrollProgress />
      <GlobalDrop />
      <ScrollToTop />
      <BackToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-cyanx focus:px-3 focus:py-2 focus:text-navy-900">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-8 border-r border-white/5 bg-navy-900/70 p-5 backdrop-blur-xl lg:flex">
        <Link to="/" className="focus-ring rounded-lg"><Logo size={32} /></Link>
        <NavItems />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/5 bg-navy-900/60 px-4 py-3 backdrop-blur-xl lg:ml-64 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="focus-ring glass grid h-10 w-10 place-items-center rounded-xl lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <Link to="/" className="focus-ring rounded-lg lg:hidden"><Logo size={28} /></Link>
          <p className="hidden font-display text-sm text-muted lg:block">
            {APP_LINKS.find((l) => location.pathname.startsWith(l.to))?.label || "ISL-Voice"}
          </p>
        </div>
        <ThemeToggle />
      </header>

      <AnimatePresence>
        {open ? (
          <motion.div
            id="mobile-nav"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass fixed inset-x-3 top-16 z-40 rounded-2xl p-3 lg:hidden"
          >
            <NavItems onNavigate={() => setOpen(false)} />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main id="main" className="px-4 pb-16 pt-6 lg:ml-64 lg:px-8 lg:pt-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="ambient min-h-screen">
      <ScrollProgress />
      <GlobalDrop />
      <ScrollToTop />
      <BackToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-cyanx focus:px-3 focus:py-2 focus:text-navy-900">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-white/5 bg-navy-900/60 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <Link to="/" className="focus-ring rounded-lg"><Logo /></Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {PUBLIC_LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="focus-ring rounded-lg px-3 py-2 text-sm text-slate-300 hover:text-white">{l.label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="focus-ring hidden rounded-lg px-3 py-2 text-sm text-slate-300 hover:text-white sm:inline-flex sm:items-center sm:gap-1.5">
              <LogIn size={16} aria-hidden="true" /> Login
            </Link>
            <Link to="/text"><Button size="sm">Get Started</Button></Link>
            <ThemeToggle />
            <button
              type="button"
              className="focus-ring glass grid h-10 w-10 place-items-center rounded-xl md:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {open ? (
          <nav aria-label="Mobile" className="glass mx-3 mb-3 flex flex-col gap-1 rounded-2xl p-3 md:hidden">
            {[...PUBLIC_LINKS, { to: "/login", label: "Login" }].map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="focus-ring rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/5">{l.label}</Link>
            ))}
          </nav>
        ) : null}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-white/5 bg-navy-900/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div>
          <Logo size={30} />
          <p className="mt-4 text-sm leading-relaxed text-muted">
            ISL-Voice is an academic and accessibility project. It turns recognized Indian Sign Language glosses into
            English sentences and speech.
          </p>
        </div>
        <div>
          <h3 className="font-jakarta text-sm font-semibold text-slate-200">Explore</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link className="focus-ring rounded hover:text-white" to="/text">Text Translation</Link></li>
            <li><Link className="focus-ring rounded hover:text-white" to="/how-it-works">How It Works</Link></li>
            <li><Link className="focus-ring rounded hover:text-white" to="/about">About ISL</Link></li>
            <li><Link className="focus-ring rounded hover:text-white" to="/settings">Settings</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-jakarta text-sm font-semibold text-slate-200">Technology</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>Python, Flask, SQLite</li>
            <li>TensorFlow / Keras seq2seq</li>
            <li>Bahdanau and Luong attention</li>
            <li>React, Vite, Tailwind, Framer Motion</li>
            <li>gTTS and pyttsx3 speech</li>
          </ul>
        </div>
        <div>
          <h3 className="font-jakarta text-sm font-semibold text-slate-200">Contact</h3>
          <p className="mt-3 text-sm text-muted">[Team contact email]</p>
          <p className="mt-1 text-sm text-muted">[Institution name and address]</p>
          <p className="mt-4 text-xs text-muted">Not for medical or emergency use.</p>
        </div>
      </div>
      <div className="border-t border-white/5 px-4 py-4 text-center text-xs text-muted">
        © {new Date().getFullYear()} ISL-Voice project team. All rights reserved.
      </div>
    </footer>
  );
}
