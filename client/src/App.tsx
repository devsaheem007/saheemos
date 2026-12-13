import { lazy, Suspense, ReactNode, useEffect } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useAuth, homeFor } from './lib/store';
import { useLang } from './lib/i18n';
import { AppLayout } from './components/Layout';
import { ResourcePage } from './components/ResourcePage';
import { LogoMark } from './components/Logo';
import { R } from './lib/resources';
import { Empty } from './components/Common';

// Authentication pages
const Login = lazy(() => import('./pages/Auth').then(m => ({ default: m.Login })));
const Forgot = lazy(() => import('./pages/Auth').then(m => ({ default: m.Forgot })));
const Reset = lazy(() => import('./pages/Auth').then(m => ({ default: m.Reset })));

// Public pages
const PublicLayout = lazy(() => import('./pages/public/Public').then(m => ({ default: m.PublicLayout })));
const Home = lazy(() => import('./pages/public/Public').then(m => ({ default: m.Home })));
const About = lazy(() => import('./pages/public/Public').then(m => ({ default: m.About })));
const Academics = lazy(() => import('./pages/public/Public').then(m => ({ default: m.Academics })));
const Admissions = lazy(() => import('./pages/public/Public').then(m => ({ default: m.Admissions })));
const News = lazy(() => import('./pages/public/Public').then(m => ({ default: m.News })));
const Contact = lazy(() => import('./pages/public/Public').then(m => ({ default: m.Contact })));

// Dashboard pages
const Dashboard = lazy(() => import('./pages/Dashboard'));
const MyPortal = lazy(() => import('./pages/MyPortal'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Finance = lazy(() => import('./pages/Finance'));
const Results = lazy(() => import('./pages/Results'));
const MessagesPage = lazy(() => import('./pages/Messages'));

// Learning pages
const AssignmentsPage = lazy(() => import('./pages/Learning').then(m => ({ default: m.AssignmentsPage })));

// Application modules
const ExamsPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.ExamsPage })));
const PayrollPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.PayrollPage })));
const LibraryPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.LibraryPage })));
const LoansPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.LoansPage })));
const InventoryPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.InventoryPage })));
const LeavesPage = lazy(() => import('./pages/Modules').then(m => ({ default: m.LeavesPage })));

// Administration pages
const UsersWithCreate = lazy(() => import('./pages/Admin').then(m => ({ default: m.UsersWithCreate })));
const SettingsPage = lazy(() => import('./pages/Admin').then(m => ({ default: m.SettingsPage })));
const NotificationsPage = lazy(() => import('./pages/Admin').then(m => ({ default: m.NotificationsPage })));
const ProfilePage = lazy(() => import('./pages/Admin').then(m => ({ default: m.ProfilePage })));

function Protected({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid min-h-screen place-items-center"><LogoMark size={56} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function Generic() {
  const { key } = useParams();
  const { can } = useAuth();
  const cfg = key ? R[key] : undefined;
  if (!cfg) return <Empty title="Page not found" />;
  if (!can(cfg.key, 'r')) return <Empty title="You do not have access to this page" />;
  return <ResourcePage cfg={cfg} />;
}

function Gate({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  return can(perm, 'r') ? <>{children}</> : <Empty title="You do not have access to this page" />;
}

function Index() {
  const { user } = useAuth();
  return ['student', 'parent', 'teacher', 'class_teacher'].includes(user!.role)
    ? <Navigate to="/app/me" replace />
    : <Dashboard />;
}

export default function App() {
  const load = useAuth((s) => s.load);
  const user = useAuth((s) => s.user);
  const lang = useLang((s) => s.lang);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center"><LogoMark size={56} /></div>}>
      <Routes key={lang}>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="academics" element={<Academics />} />
          <Route path="admissions" element={<Admissions />} />
          <Route path="news" element={<News />} />
          <Route path="contact" element={<Contact />} />
        </Route>

        <Route path="/login" element={user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset/:token" element={<Reset />} />

        <Route path="/app" element={<Protected><AppLayout /></Protected>}>
          <Route index element={<Index />} />
          <Route path="me" element={<MyPortal />} />
          <Route path="attendance" element={<Gate perm="attendance"><Attendance /></Gate>} />
          <Route path="finance" element={<Gate perm="invoices"><Finance /></Gate>} />
          <Route path="results" element={<Gate perm="results"><Results /></Gate>} />
          <Route path="payroll" element={<Gate perm="payroll"><PayrollPage /></Gate>} />
          <Route path="library" element={<Gate perm="books"><LibraryPage /></Gate>} />
          <Route path="inventory" element={<Gate perm="inventory"><InventoryPage /></Gate>} />
          <Route path="leaves" element={<Gate perm="leaves"><LeavesPage /></Gate>} />
          <Route path="users" element={<Gate perm="users"><UsersWithCreate /></Gate>} />
          <Route path="settings" element={<Gate perm="settings"><SettingsPage /></Gate>} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="r/exams" element={<Gate perm="exams"><ExamsPage /></Gate>} />
          <Route path="r/assignments" element={<Gate perm="assignments"><AssignmentsPage /></Gate>} />
          <Route path="r/bookTransactions" element={<Gate perm="bookTransactions"><LoansPage /></Gate>} />
          <Route path="r/:key" element={<Generic />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
