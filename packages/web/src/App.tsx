import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AreaShell, PlayerShell, Protected } from './Shell';
import { Skeleton } from './ui';
import Home from './pages/Home';
import PromptsHome from './pages/Prompts';
import { AcademyGuide, AcademyHome, AcademyRedirect } from './pages/Academy';
import { useAuth } from './lib/auth';
import Explore from './pages/Explore';
import GameDetail from './pages/GameDetail';
import Auth from './pages/Auth';
import Join from './pages/Join';
import Room from './pages/Room';
import { Activity, CreatorProfile, Following, Help, NotFound, Profile, Saved } from './pages/Social';
import Settings from './pages/Settings';
import Landing from './pages/Landing';
import Contact from './pages/Contact';
import About from './pages/About';

const PromptStudio = lazy(() => import('./pages/PromptStudio'));
const Plans = lazy(() => import('./pages/Pricing'));
const PublicPricing = lazy(() => import('./pages/Pricing').then((m) => ({ default: m.PublicPricing })));
const Studio = lazy(() => import('./pages/Studio'));
const Builder = lazy(() => import('./pages/Builder'));
const Admin = lazy(() => import('./pages/Admin'));
const creatorLinks = [{ to: '/creator/studio', label: 'Prompt Studio' }, { to: '/creator', label: 'Dashboard', end: true }, { to: '/creator/games', label: 'My games' }, { to: '/creator/statements', label: 'Statements' }, { to: '/creator/plans', label: 'Plans' }];
const adminLinks = [{ to: '/admin', label: 'Overview', end: true }, { to: '/admin/review', label: 'Review queue' }, { to: '/admin/reports', label: 'Reports' }, { to: '/admin/appeals', label: 'Appeals' }, { to: '/admin/users', label: 'Users' }, { to: '/admin/creators', label: 'Creators' }, { to: '/admin/games', label: 'Games' }, { to: '/admin/fund', label: 'Creator fund' }, { to: '/admin/config', label: 'Configuration' }, { to: '/admin/audit', label: 'Audit log' }];
const fallback = <div style={{ padding: 24 }} role="status" aria-label="Loading"><Skeleton h={240} /></div>;

function HomeOrLanding() {
  const { me, loading } = useAuth();
  if (loading) return fallback;
  return me ? <Home /> : <Landing />;
}

export default function App() {
  return (
    <Suspense fallback={fallback}>
      <Routes>
        <Route element={<PlayerShell />}>
          <Route index element={<HomeOrLanding />} />
          <Route path="prompts" element={<PromptsHome />} />
          <Route path="pricing" element={<PublicPricing />} />
          <Route path="create" element={<Navigate to="/prompts" replace />} />
          <Route path="how-it-works" element={<AcademyHome />} />
          <Route path="how-it-works/:slug" element={<AcademyGuide />} />
          <Route path="academy" element={<AcademyRedirect />} />
          <Route path="academy/:slug" element={<AcademyRedirect />} />
          <Route path="explore" element={<Explore />} />
          <Route path="g/:slug" element={<GameDetail />} />
          <Route path="join/:code" element={<Join />} />
          <Route path="following" element={<Protected><Following /></Protected>} />
          <Route path="activity" element={<Protected><Activity /></Protected>} />
          <Route path="me" element={<Protected><Profile self /></Protected>} />
          <Route path="u/:username" element={<Profile />} />
          <Route path="c/:handle" element={<CreatorProfile />} />
          <Route path="saved" element={<Protected><Saved /></Protected>} />
          <Route path="settings" element={<Protected><Settings /></Protected>} />
          <Route path="help" element={<Help />} />
          <Route path="contact" element={<Contact />} />
          <Route path="about" element={<About />} />
          <Route path="auth" element={<Auth />} />
          <Route path="play/:code" element={<Protected><Room /></Protected>} />
          <Route path="creator/apply" element={<Protected><Studio page="apply" /></Protected>} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="creator" element={<Protected role="creator"><AreaShell area="Creator studio" links={creatorLinks} /></Protected>}>
          <Route index element={<Studio page="dashboard" />} />
          <Route path="games" element={<Studio page="library" />} />
          <Route path="statements" element={<Studio page="statements" />} />
          <Route path="analytics/:gameId" element={<Studio page="analytics" />} />
          <Route path="studio" element={<PromptStudio />} />
          <Route path="plans" element={<Plans />} />
          <Route path="builder" element={<Builder />} />
          <Route path="builder/:gameId/:versionId" element={<Builder />} />
        </Route>
        <Route path="admin" element={<Protected role={['admin', 'moderator']}><AreaShell area="Admin" links={adminLinks} /></Protected>}>
          <Route index element={<Admin page="overview" />} />
          <Route path="review" element={<Admin page="review" />} />
          <Route path="review/:vid" element={<Admin page="reviewOne" />} />
          <Route path="reports" element={<Admin page="reports" />} />
          <Route path="appeals" element={<Admin page="appeals" />} />
          <Route path="users" element={<Admin page="users" />} />
          <Route path="creators" element={<Admin page="creators" />} />
          <Route path="games" element={<Admin page="games" />} />
          <Route path="fund" element={<Admin page="fund" />} />
          <Route path="config" element={<Admin page="config" />} />
          <Route path="audit" element={<Admin page="audit" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
