const { AndroidConfig, withAndroidManifest, withAndroidStyles } = require('expo/config-plugins');

/**
 * Two things about the Android window that app.json has no setting for.
 *
 * - The app always opens upright, however the phone is held. Only a game's table turns it sideways, from
 *   the app itself (src/lib/orientation.js). On iPhone, expo-screen-orientation's `initialOrientation`
 *   does this; `orientation` has to stay "default" there, or a game couldn't turn the phone.
 * - On phones with the three buttons at the bottom, Android puts a white strip behind them. Without it the
 *   game's own background shows, as it does on phones that use swipes.
 */
module.exports = (config) => {
  const upright = withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults).$['android:screenOrientation'] = 'portrait';
    return c;
  });
  return withAndroidStyles(upright, (c) => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
      add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'android:enforceNavigationBarContrast', value: 'false', targetApi: '29',
    });
    return c;
  });
};
