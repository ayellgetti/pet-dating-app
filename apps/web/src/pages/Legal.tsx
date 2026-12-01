import { CONSENT_VERSION, LEGAL_DRAFTS } from '@pet/types';
import { LegalDraft } from '@pet/ui';
import { useParams } from 'react-router-dom';
import { NotFound } from './NotFound';

export function Legal() {
  const draft = LEGAL_DRAFTS[useParams().doc ?? ''];
  return draft ? <LegalDraft {...draft} version={CONSENT_VERSION} /> : <NotFound />;
}
