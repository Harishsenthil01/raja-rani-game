import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Google's own sign-in window on the phone (Credential Manager on Android, Google Sign-In on iPhone). The person
 * picks their account there; this app never sees a password. What comes back is a token signed by Google, and only
 * the server decides whether it is right (server/src/google.js).
 *
 * The package is only loaded when somebody taps the button, so nothing can go wrong with it before that.
 */
const google = () => require('react-native-nitro-google-signin');
const iosClientId = Constants.expoConfig?.extra?.googleIos || undefined;
/** On an iPhone, Google's window needs an id of its own, given when the app is built (GOOGLE_IOS_CLIENT_ID, app.config.js). Without it the button isn't shown there. */
export const googleHere = Platform.OS !== 'ios' || !!iosClientId;
let used = false;

/** Resolves to Google's token, or to null if the person closed the window. An error has `reason`: 'play', 'setup' or 'failed'. */
export async function askGoogle({ clientId, nonce }) {
  try {
    const { GoogleOneTapSignIn } = google();
    GoogleOneTapSignIn.configure({ webClientId: clientId, iosClientId, nonce });
    used = true;
    await GoogleOneTapSignIn.checkPlayServices(false); // without Google's own box, which says the whole app won't run
    const answer = await GoogleOneTapSignIn.presentExplicitSignIn();
    return answer.type === 'success' ? answer.data?.idToken ?? null : null;
  } catch (e) {
    if (e?.code === 'SIGN_IN_CANCELLED') return null;
    console.warn('Google sign-in:', e?.code ?? e?.message);
    throw Object.assign(new Error('google'), { reason: { PLAY_SERVICES_NOT_AVAILABLE: 'play', DEVELOPER_ERROR: 'setup' }[e?.code] ?? 'failed' });
  }
}

/** After signing out, so that the next person can pick their own account. */
export async function forgetGoogle() {
  if (!used) return;
  used = false;
  try { await google().GoogleOneTapSignIn.signOut(); } catch { /* there was nothing to forget */ }
}
