const config = {
  appId: 'com.chessbangla.app',
  appName: 'Chess Bangla',
  webDir: 'dist',
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
};

export default config;
