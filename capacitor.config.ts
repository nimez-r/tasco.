// Capacitor configuration for building native Android & iOS apps using bundled local web assets.
// The app runs completely offline from the bundled dist/ directory with automatic localStorage persistence.

const config = {
  appId: 'lk.tasco.app',
  appName: 'tasco.',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0A0A0A',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#050507',
    scrollEnabled: true,
  },
};

export default config;
