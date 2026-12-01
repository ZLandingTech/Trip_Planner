import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';

const HomePage = lazy(() => import('./pages/HomePage'));
const PlanPage = lazy(() => import('./pages/PlanPage'));
const PlansPage = lazy(() => import('./pages/PlansPage'));
const TripPage = lazy(() => import('./pages/TripPage'));

export default function App() {
  return (
    <Suspense fallback={<div className="page-loading">加载中…</div>}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/plans/:planId" element={<PlanPage />} />
          <Route path="/trips/:jobId" element={<TripPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
