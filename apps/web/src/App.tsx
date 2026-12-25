import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { LimitsPage } from './pages/LimitsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';
import { OverviewPage } from './pages/OverviewPage';
import { RequestFormPage } from './pages/RequestFormPage';
import { RequestPage } from './pages/RequestPage';
import { RequestsPage } from './pages/RequestsPage';
import { SuppliersPage } from './pages/SuppliersPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<OverviewPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="requests/new" element={<RequestFormPage />} />
          <Route path="requests/:id" element={<RequestPage />} />
          <Route path="requests/:id/edit" element={<RequestFormPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderPage />} />
          <Route path="limits" element={<LimitsPage />} />
          <Route path="suppliers" element={<SuppliersPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
