import type { CapacitorConfig } from '@capacitor/cli';

// iPhone app (App Store). The web app in dist/ is bundled inside the app, so it opens instantly and works offline.
const config: CapacitorConfig = {
  appId: 'com.kimchirating.app',
  appName: 'Kimchi Rating',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    scheme: 'Kimchi Rating',
    backgroundColor: '#ffffff',
  },
};

export default config;
