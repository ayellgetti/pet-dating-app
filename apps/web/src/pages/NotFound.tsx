import { Page } from '@pet/ui';
import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <Page title="Page not found">
      <p>
        <Link className="underline" to="/">Go to the start page</Link>
      </p>
    </Page>
  );
}
