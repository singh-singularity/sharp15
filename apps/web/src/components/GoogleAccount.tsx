'use client';

import { BigButton, colors } from '@sharp15/ui/web';
import { useApp } from './AppContext';

/**
 * Google sign-in block. Shows nothing when Supabase build-time values are
 * missing, so the app stays usable in device-only mode.
 */
export function GoogleAccount({
  showHint = true,
  testIdPrefix = 'google',
}: {
  showHint?: boolean;
  testIdPrefix?: string;
}) {
  const { tr, authAvailable, authUser, cloudStatus, signInGoogle, signOutGoogle } = useApp();
  if (!authAvailable) return null;

  if (authUser) {
    return (
      <div data-testid={`${testIdPrefix}-account`}>
        <p
          data-testid={`${testIdPrefix}-signed-in`}
          style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}
        >
          {tr('googleSignedIn', { email: authUser.email ?? '' })}
        </p>
        <p
          role="status"
          data-testid={`${testIdPrefix}-cloud-status`}
          style={{
            fontSize: 20,
            marginBottom: 10,
            fontWeight: 700,
            color: cloudStatus === 'error' ? colors.coral : colors.inkSoft,
          }}
        >
          {cloudStatus === 'saving'
            ? tr('cloudSaving')
            : cloudStatus === 'saved'
              ? `✓ ${tr('cloudSaved')}`
              : cloudStatus === 'error'
                ? tr('cloudError')
                : ''}
        </p>
        <BigButton
          label={tr('googleSignOut')}
          variant="secondary"
          onClick={signOutGoogle}
          testId={`${testIdPrefix}-sign-out`}
        />
      </div>
    );
  }

  return (
    <div data-testid={`${testIdPrefix}-account`}>
      {showHint ? (
        <p className="s15-muted" style={{ fontSize: 20, marginBottom: 10 }}>
          {tr('googleHint')}
        </p>
      ) : null}
      <BigButton
        label={tr('googleSignIn')}
        variant="secondary"
        onClick={signInGoogle}
        testId={`${testIdPrefix}-sign-in`}
      />
    </div>
  );
}
