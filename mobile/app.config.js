/**
 * app.json holds the app's settings. This adds what depends on the build:
 *
 *   EXPO_PUBLIC_SERVER_URL   another game server than the one in app.json. Only a test server with a plain http://
 *                            address opens the app to unencrypted connections; a version for people is https only.
 *   GOOGLE_IOS_CLIENT_ID     Google's id of the iPhone app ("iOS" client in the Google Cloud console). Without it an
 *                            iPhone doesn't show "Continue with Google". Android doesn't need it.
 */
module.exports = ({ config }) => {
  const server = process.env.EXPO_PUBLIC_SERVER_URL || config.extra?.serverUrl || '';
  const testing = !/^https:/i.test(server);
  const googleIos = process.env.GOOGLE_IOS_CLIENT_ID || '';

  const plugins = config.plugins.map((p) => (Array.isArray(p) && p[0] === 'expo-build-properties'
    ? [p[0], { ...p[1], android: { ...p[1].android, usesCleartextTraffic: testing } }] : p));
  // iPhones come back from Google's window through an address made of that id, written backwards.
  if (googleIos) plugins.push(['react-native-nitro-google-signin', { iosUrlScheme: `com.googleusercontent.apps.${googleIos.replace(/\.apps\.googleusercontent\.com$/, '')}` }]);

  return {
    ...config,
    ios: {
      ...config.ios,
      infoPlist: { ...config.ios.infoPlist, NSAppTransportSecurity: testing ? { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } : { NSAllowsArbitraryLoads: false } },
    },
    plugins,
    extra: { ...config.extra, googleIos },
  };
};
