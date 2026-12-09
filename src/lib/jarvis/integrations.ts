export type IntegrationState =
  | "connected"
  | "not_connected"
  | "permission_required"
  | "expired"
  | "unsupported"
  | "configuration_required";

export type IntegrationDef = {
  id: string;
  label: string;
  group: string;
  docsUrl: string;
  scopes: string[];
  requiredEnv: string[];
  notes: string;
  /** Services whose API cannot be used from a browser-only build at all. */
  browserUnsupported?: boolean;
};

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "google",
    label: "Google Account",
    group: "Google",
    docsUrl: "https://developers.google.com/identity/protocols/oauth2/web-server",
    scopes: ["openid", "email", "profile"],
    requiredEnv: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URI"],
    notes:
      "Sign-in with Google needs a Web OAuth client created in Google Cloud Console and an exact authorised redirect URI.",
  },
  {
    id: "youtube",
    label: "YouTube",
    group: "Google",
    docsUrl: "https://developers.google.com/youtube/v3/guides/auth/server-side-web-apps",
    scopes: [
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube.upload",
    ],
    requiredEnv: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URI"],
    notes:
      "YouTube Data API v3 must be enabled for the Google Cloud project. Uploading additionally requires Google's API audit approval; read-only does not.",
  },
  {
    id: "drive",
    label: "Google Drive",
    group: "Google",
    docsUrl: "https://developers.google.com/drive/api/guides/about-auth",
    scopes: ["https://www.googleapis.com/auth/drive.file"],
    requiredEnv: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URI"],
    notes:
      "Drive API must be enabled. drive.file scope is least-privilege: it only reaches files JARVIS itself creates or the user picks.",
  },
  {
    id: "instagram",
    label: "Instagram",
    group: "Meta",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login",
    scopes: ["instagram_basic", "instagram_content_publish"],
    requiredEnv: ["META_APP_ID", "META_APP_SECRET", "META_REDIRECT_URI"],
    notes:
      "Requires a Meta developer app with Instagram API with Instagram Login, a Business or Creator account, and app review before publishing. JARVIS never asks for an Instagram password.",
  },
  {
    id: "push",
    label: "Background push notifications",
    group: "Infrastructure",
    docsUrl: "https://developer.mozilla.org/en-US/docs/Web/API/Push_API",
    scopes: [],
    requiredEnv: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"],
    notes:
      "Notifications while the app is fully closed need a push service with VAPID keys plus a server to send them. Only in-app and service-worker notifications work today.",
  },
];

function envPresent(name: string): boolean {
  const value = process.env[name];
  return typeof value === "string" && value.trim().length > 0;
}

export function integrationStatus() {
  return INTEGRATIONS.map((def) => {
    const missing = def.requiredEnv.filter((name) => !envPresent(name));
    let state: IntegrationState;
    if (def.browserUnsupported) state = "unsupported";
    else if (missing.length) state = "configuration_required";
    else state = "not_connected";

    return {
      id: def.id,
      label: def.label,
      group: def.group,
      state,
      connected: false,
      scopes: def.scopes,
      requiredEnv: def.requiredEnv,
      missingEnv: missing,
      docsUrl: def.docsUrl,
      notes: def.notes,
    };
  });
}
