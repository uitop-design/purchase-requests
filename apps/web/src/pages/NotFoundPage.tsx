import { Link } from 'react-router';
import { PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Link to="/" className="text-sm font-semibold text-orange-700 underline">
        Back to the overview
      </Link>
    </>
  );
}
