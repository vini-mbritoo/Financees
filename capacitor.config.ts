import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.financees.mobile",
  appName: "Financees",
  webDir: "public",
  backgroundColor: "#0A0B0D",
  server: {
    url: "https://financees-six.vercel.app",
    androidScheme: "https",
    allowNavigation: [
      "financees-six.vercel.app",
      "elindlqoizamiltfrgws.supabase.co",
      "*.supabase.co",
    ],
  },
  android: {
    backgroundColor: "#0A0B0D",
  },
};

export default config;
