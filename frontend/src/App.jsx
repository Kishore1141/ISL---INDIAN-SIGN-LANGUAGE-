import { AnimatePresence } from "framer-motion";
import { Navigate, Route, Routes, useLocation, Link } from "react-router-dom";
import { PublicLayout, AppLayout } from "./components/Layouts.jsx";
import { PageMotion, Button, GlassCard } from "./components/ui.jsx";
import Landing from "./pages/Landing.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import TextTranslator from "./pages/TextTranslator.jsx";
import VideoTranslator from "./pages/VideoTranslator.jsx";
import History from "./pages/History.jsx";
import About from "./pages/About.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import Settings from "./pages/Settings.jsx";
import Auth from "./pages/Auth.jsx";

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <GlassCard className="p-10">
        <p className="font-display text-6xl font-extrabold text-gradient">404</p>
        <h1 className="mt-4 font-display text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-muted">The page you asked for does not exist.</p>
        <Link to="/" className="mt-6 inline-block"><Button>Back to home</Button></Link>
      </GlassCard>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={location.pathname}>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<PageMotion><Landing /></PageMotion>} />
          <Route path="/login" element={<PageMotion><Auth mode="login" /></PageMotion>} />
          <Route path="/signup" element={<PageMotion><Auth mode="signup" /></PageMotion>} />
        </Route>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<PageMotion><Dashboard /></PageMotion>} />
          <Route path="/text" element={<PageMotion><TextTranslator /></PageMotion>} />
          <Route path="/video" element={<PageMotion><VideoTranslator /></PageMotion>} />
          <Route path="/translator" element={<Navigate to="/text" replace />} />
          <Route path="/history" element={<PageMotion><History /></PageMotion>} />
          <Route path="/about" element={<PageMotion><About /></PageMotion>} />
          <Route path="/how-it-works" element={<PageMotion><HowItWorks /></PageMotion>} />
          <Route path="/settings" element={<PageMotion><Settings /></PageMotion>} />
        </Route>
        <Route path="*" element={<PublicLayout />}>
          <Route path="*" element={<PageMotion><NotFound /></PageMotion>} />
        </Route>
      </Routes>
    </AnimatePresence>
  );
}
