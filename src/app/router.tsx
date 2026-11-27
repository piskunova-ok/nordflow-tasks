import { Route, Routes } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { ProtectedRoute } from './guards/ProtectedRoute'
import { AdminUsersPage } from '../pages/AdminUsersPage'
import { DashboardPage } from '../pages/DashboardPage'
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage'
import { LoginPage } from '../pages/LoginPage'
import { MyTasksPage } from '../pages/MyTasksPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { NotificationsPage } from '../pages/NotificationsPage'
import { ProfilePage } from '../pages/ProfilePage'
import { ProjectsPage } from '../pages/ProjectsPage'
import { ResetPasswordPage } from '../pages/ResetPasswordPage'
import { TeamPage } from '../pages/TeamPage'

export function AppRouter() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<ForgotPasswordPage />} path="/forgot-password" />
      <Route element={<ResetPasswordPage />} path="/reset-password" />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route element={<DashboardPage />} index />
          <Route element={<MyTasksPage />} path="tasks" />
          <Route element={<ProjectsPage />} path="projects" />
          <Route element={<TeamPage />} path="team" />
          <Route element={<NotificationsPage />} path="notifications" />
          <Route element={<ProfilePage />} path="profile" />
          <Route element={<AdminUsersPage />} path="admin/users" />
          <Route element={<NotFoundPage />} path="*" />
        </Route>
      </Route>
    </Routes>
  )
}
