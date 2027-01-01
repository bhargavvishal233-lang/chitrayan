import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { AdminOverviewPage } from '../../pages/admin/AdminOverviewPage';
import { AdminBooksPage } from '../../pages/admin/AdminBooksPage';
import { AdminBookEditorPage } from '../../pages/admin/AdminBookEditorPage';
import { AdminStoryBuilderPage } from '../../pages/admin/AdminStoryBuilderPage';
import { AdminMediaPage } from '../../pages/admin/AdminMediaPage';
import { AdminUsersPage } from '../../pages/admin/AdminUsersPage';
import { AdminOrdersPage } from '../../pages/admin/AdminOrdersPage';
import { AdminCouponsPage } from '../../pages/admin/AdminCouponsPage';
import { AdminReviewsPage } from '../../pages/admin/AdminReviewsPage';
import { AdminContentPage } from '../../pages/admin/AdminContentPage';
import { AdminSettingsPage } from '../../pages/admin/AdminSettingsPage';

export const AdminRoutes: React.FC = () => (
  <Routes>
    <Route index element={<AdminOverviewPage mode="overview" />} />
    <Route path="books" element={<AdminBooksPage />} />
    <Route path="books/new" element={<AdminBookEditorPage />} />
    <Route path="books/:id/edit" element={<AdminBookEditorPage />} />
    <Route path="books/:id/story" element={<AdminStoryBuilderPage />} />
    <Route path="story" element={<AdminStoryBuilderPage />} />
    <Route path="media" element={<AdminMediaPage />} />
    <Route path="users" element={<AdminUsersPage />} />
    <Route path="orders" element={<AdminOrdersPage mode="orders" />} />
    <Route path="payments" element={<AdminOrdersPage mode="payments" />} />
    <Route path="analytics" element={<AdminOverviewPage mode="analytics" />} />
    <Route path="coupons" element={<AdminCouponsPage />} />
    <Route path="reviews" element={<AdminReviewsPage />} />
    <Route path="content" element={<AdminContentPage />} />
    <Route path="settings" element={<AdminSettingsPage mode="settings" />} />
    <Route path="audit-logs" element={<AdminSettingsPage mode="audit-logs" />} />
    <Route path="*" element={<AdminOverviewPage mode="overview" />} />
  </Routes>
);

export default AdminRoutes;
