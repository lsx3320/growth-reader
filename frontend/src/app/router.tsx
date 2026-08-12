import { createBrowserRouter } from 'react-router-dom';
import AppLayout from './AppLayout';
import DashboardPage from '@/pages/DashboardPage';
import SlicePage from '@/pages/SlicePage';
import AnalysisPage from '@/pages/AnalysisPage';
import ReadingPage from '@/pages/ReadingPage';
import PersonsPage from '@/pages/PersonsPage';
import RelationsPage from '@/pages/RelationsPage';
import TimelinePage from '@/pages/TimelinePage';
import JourneyPage from '@/pages/JourneyPage';
import SettingsPage from '@/pages/SettingsPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'documents/:id/slice', element: <SlicePage /> },
      { path: 'documents/:id/analysis', element: <AnalysisPage /> },
      { path: 'documents/:id/reading', element: <ReadingPage /> },
      { path: 'documents/:id/persons', element: <PersonsPage /> },
      { path: 'documents/:id/persons/:name', element: <PersonsPage /> },
      { path: 'documents/:id/relations', element: <RelationsPage /> },
      { path: 'documents/:id/timeline', element: <TimelinePage /> },
      { path: 'documents/:id/journey', element: <JourneyPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
]);
