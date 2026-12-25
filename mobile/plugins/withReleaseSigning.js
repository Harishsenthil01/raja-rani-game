// Sign release builds with this app's own key (credentials/release.keystore) instead of the shared debug key.
// The key and its passwords live in credentials/keystore.properties, which is never committed or zipped.
// Without that file the release build falls back to the debug key, with a warning.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// raja-rani: release signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;
    g = g.replace(
      /signingConfigs\s*\{/,
      `${MARK}
    def rrKeyProps = new Properties()
    def rrKeyFile = rootProject.file('../credentials/keystore.properties')
    if (rrKeyFile.exists()) { rrKeyFile.withInputStream { rrKeyProps.load(it) } }
    else { logger.warn('credentials/keystore.properties not found: the release APK is signed with the DEBUG key.') }
    signingConfigs {
        release {
            if (rrKeyFile.exists()) {
                storeFile rootProject.file('../credentials/' + rrKeyProps['storeFile'])
                storePassword rrKeyProps['storePassword']
                keyAlias rrKeyProps['keyAlias']
                keyPassword rrKeyProps['keyPassword']
            }
        }`,
    );
    // In buildTypes.release, use the release key when it exists.
    g = g.replace(
      /(release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug/,
      `$1signingConfig rrKeyFile.exists() ? signingConfigs.release : signingConfigs.debug`,
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
