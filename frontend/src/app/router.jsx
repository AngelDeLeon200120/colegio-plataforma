import { createBrowserRouter, Navigate, useSearchParams } from 'react-router';
import { NotFoundPage, RouteErrorPage } from '@/components/feedback/ErrorPages';
import { AppShell } from '@/components/layout/AppShell';
import { CoursePage } from '@/features/activities/pages/CoursePage';
import { CoursesPage } from '@/features/activities/pages/CoursesPage';
import { AcademicStructurePage } from '@/features/admin/pages/AcademicStructurePage';
import { PeoplePage } from '@/features/admin/pages/PeoplePage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { useAuthStore } from '@/features/auth/store';
import { AttendancePage } from '@/features/attendance/AttendancePage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { ConductPage } from '@/features/conduct/ConductPage';
import { FamilyConductPage } from '@/features/conduct/FamilyConductPage';
import { FeedPage } from '@/features/feed/FeedPage';
import { PremiumOnly } from '@/components/layout/PremiumOnly';
import { AdminFinancePage } from '@/features/finance/pages/AdminFinancePage';
import { AdminStudentFinancePage } from '@/features/finance/pages/AdminStudentFinancePage';
import { FamilyFinancePage } from '@/features/finance/pages/FamilyFinancePage';
import { GradebookIndexPage } from '@/features/gradebook/pages/GradebookIndexPage';
import { GradebookPage } from '@/features/gradebook/pages/GradebookPage';
import { MyActivitiesPage } from '@/features/homework/pages/MyActivitiesPage';
import { MyActivityPage } from '@/features/homework/pages/MyActivityPage';
import { MeetingsPage } from '@/features/meetings/MeetingsPage';
import { MessagesPage } from '@/features/messages/MessagesPage';
import { StaffChatPage } from '@/features/staffchat/StaffChatPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { ReportCardPage } from '@/features/reportcard/ReportCardPage';
import { StudentSummaryPage } from '@/features/summary/StudentSummaryPage';
import { ReviewSubmissionsPage } from '@/features/submissions/pages/ReviewSubmissionsPage';
import { PlatformLoginPage } from '@/features/platform/PlatformLoginPage';
import { PlatformPage } from '@/features/platform/PlatformPage';

const HOME_BY_ROLE = {
  ADMIN: '/home',
  TEACHER: '/home',
  STUDENT: '/home',
  PARENT: '/home',
};

function HomeRedirect() {
  const role = useAuthStore((state) => state.user?.role);
  return <Navigate to={HOME_BY_ROLE[role] ?? '/login'} replace />;
}

/** Las actividades viven en la página de cada curso: los enlaces antiguos siguen funcionando. */
function ActivitiesRedirect() {
  const [searchParams] = useSearchParams();
  const course = searchParams.get('course');
  const status = searchParams.get('status');
  if (!/^\d+$/.test(course ?? '')) return <Navigate to="/courses" replace />;
  return <Navigate to={`/courses/${course}${status ? `?status=${encodeURIComponent(status)}` : ''}`} replace />;
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  { path: '/plataforma/login', element: <PlatformLoginPage />, errorElement: <RouteErrorPage /> },
  { path: '/plataforma', element: <PlatformPage />, errorElement: <RouteErrorPage /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: '/',
        element: <AppShell />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: 'home', element: <FeedPage /> },
          { path: 'calendar', element: <PremiumOnly><CalendarPage /></PremiumOnly> },
          { path: 'meetings', element: <PremiumOnly><MeetingsPage /></PremiumOnly> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'messages', element: <MessagesPage /> },
          { path: 'messages/:threadId', element: <MessagesPage /> },
          {
            element: <RequireAuth roles={['TEACHER', 'ADMIN']} />,
            children: [
              { path: 'courses', element: <CoursesPage /> },
              { path: 'courses/:courseId', element: <CoursePage /> },
              { path: 'conduct', element: <PremiumOnly><ConductPage /></PremiumOnly> },
              { path: 'staff-chat', element: <PremiumOnly><StaffChatPage /></PremiumOnly> },
              { path: 'activities', element: <ActivitiesRedirect /> },
              { path: 'activities/:activityId/review', element: <ReviewSubmissionsPage /> },
              { path: 'gradebook', element: <GradebookIndexPage /> },
              { path: 'courses/:courseId/gradebook', element: <GradebookPage /> },
            ],
          },
          {
            element: <RequireAuth roles={['TEACHER']} />,
            children: [{ path: 'attendance', element: <PremiumOnly><AttendancePage /></PremiumOnly> }],
          },
          {
            // Resumen: solo para estudiantes (sus cursos, tareas pendientes, notas recientes y reuniones)
            element: <RequireAuth roles={['STUDENT']} />,
            children: [{ path: 'dashboard', element: <PremiumOnly><StudentSummaryPage /></PremiumOnly> }],
          },
          {
            element: <RequireAuth roles={['STUDENT', 'PARENT']} />,
            children: [
              { path: 'my/activities', element: <MyActivitiesPage /> },
              { path: 'my/activities/:activityId', element: <MyActivityPage /> },
              { path: 'my/grades', element: <ReportCardPage /> },
              { path: 'my/conduct', element: <PremiumOnly><FamilyConductPage /></PremiumOnly> },
            ],
          },
          {
            element: <RequireAuth roles={['PARENT']} />,
            children: [
              { path: 'finance', element: <PremiumOnly><FamilyFinancePage /></PremiumOnly> },
            ],
          },
          {
            element: <RequireAuth roles={['ADMIN']} />,
            children: [
              { path: 'admin/people', element: <PeoplePage /> },
              { path: 'admin/academic', element: <AcademicStructurePage /> },
              { path: 'admin/finance', element: <PremiumOnly><AdminFinancePage /></PremiumOnly> },
              { path: 'admin/finance/:studentId', element: <PremiumOnly><AdminStudentFinancePage /></PremiumOnly> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
