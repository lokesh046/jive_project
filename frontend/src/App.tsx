import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { Layout } from "./components/Layout";
import { Loader } from "./components/Loader";
import { Contact } from "./pages/Contact";
import { EventDetail } from "./pages/EventDetail";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";

const Login = lazy(() => import("./pages/admin/Login").then((m) => ({ default: m.Login })));
const Dashboard = lazy(() => import("./pages/admin/Dashboard").then((m) => ({ default: m.Dashboard })));
const HeroImages = lazy(() => import("./pages/admin/HeroImages").then((m) => ({ default: m.HeroImages })));
const Contacts = lazy(() => import("./pages/admin/Contacts").then((m) => ({ default: m.Contacts })));
const EventEditor = lazy(() => import("./pages/admin/EventEditor").then((m) => ({ default: m.EventEditor })));

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<Loader />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="events/:slug" element={<EventDetail />} />
            <Route path="contact" element={<Contact />} />
            <Route path="admin/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route path="admin" element={<Dashboard />} />
              <Route path="admin/hero" element={<HeroImages />} />
              <Route path="admin/contact" element={<Contacts />} />
              <Route path="admin/events/new" element={<EventEditor />} />
              <Route path="admin/events/:id" element={<EventEditor />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
