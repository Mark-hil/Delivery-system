import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.swiftsend.app",
  appName: "SwiftSend",
  webDir: "dist",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1500,
      backgroundColor: "#16A34A",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#16A34A",
    },
  },
};

export default config;

