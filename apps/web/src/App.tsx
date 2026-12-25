import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { NotFoundPage } from './pages/NotFoundPage';
import { RequestFormPage } from './pages/RequestFormPage';
import { RequestsPage } from './pages/RequestsPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="requests" element={<RequestsPage />} />
          <Route path="requests/new" element={<RequestFormPage />} />
          <Route path="requests/:id/edit" element={<RequestFormPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
