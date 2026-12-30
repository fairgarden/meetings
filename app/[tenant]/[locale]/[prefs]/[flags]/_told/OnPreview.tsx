import { Alert } from '@fairgarden/design/feedback/alert'
import { isPreview } from '@fairgarden/meetings/lib/config'
import { Locale } from '../_locales'

/** That what is decided on a preview is told to no other app. Nothing anywhere else. */
export const OnPreview = () =>
  isPreview() ? (
    <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<Locale.OnPreview />} role="note">
      <Locale.OnPreviewNote />
    </Alert>
  ) : null
