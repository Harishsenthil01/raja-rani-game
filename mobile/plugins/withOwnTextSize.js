const { withMainActivity, withMainApplication } = require('expo/config-plugins');

/**
 * Android lets people enlarge the text of every app. The game tables are measured to the point, and with
 * larger text names, clocks and titles are cut off. So the app keeps its own text sizes, whatever the phone
 * is set to. React Native takes the setting from the application, Android's own views from the activity.
 */
const NOTE = '  // The tables are measured to the point, so the app keeps its own text sizes (plugins/withOwnTextSize.js).';
const APPLICATION = `${NOTE}
  override fun attachBaseContext(base: android.content.Context) {
    super.attachBaseContext(base.createConfigurationContext(android.content.res.Configuration().apply { fontScale = 1f }))
  }
`;
const ACTIVITY = `${NOTE}
  override fun attachBaseContext(newBase: android.content.Context) {
    applyOverrideConfiguration(android.content.res.Configuration().apply { fontScale = 1f })
    super.attachBaseContext(newBase)
  }
`;

const add = (code) => (config) => {
  const file = config.modResults;
  if (file.language !== 'kt') throw new Error('withOwnTextSize: expected a Kotlin file');
  if (file.contents.includes('withOwnTextSize')) return config;
  const start = /^class Main(?:Application|Activity)\b[^{]*\{\n/m;
  if (!start.test(file.contents)) throw new Error('withOwnTextSize: the class was not found');
  file.contents = file.contents.replace(start, (line) => `${line}${code}\n`);
  return config;
};

module.exports = (config) => withMainActivity(withMainApplication(config, add(APPLICATION)), add(ACTIVITY));
