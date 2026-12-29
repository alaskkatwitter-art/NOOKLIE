module.exports = ({ config }) => {
  if (process.env.NOOKLIE_ANDROID_VARIANT !== 'play') return config;

  const versionCode = Number(process.env.NOOKLIE_PLAY_VERSION_CODE || config.android.versionCode);
  if (!Number.isSafeInteger(versionCode) || versionCode < 13 || versionCode > 2100000000) {
    throw new Error('Set NOOKLIE_PLAY_VERSION_CODE to a valid Play Console version code.');
  }

  return {
    ...config,
    name: 'Nooklie',
    android: { ...config.android, package: 'app.nooklie', versionCode },
  };
};
