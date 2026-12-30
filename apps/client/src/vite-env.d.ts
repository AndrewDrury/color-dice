interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
  /** Address of the game lobby this build belongs to; unset = no link back to it. */
  readonly VITE_LOBBY_URL?: string;
}

/** Injected by vite.config.ts: this build's id (also written to dist/version.json). */
declare const __BUILD_ID__: string;
/** Injected by vite.config.ts: the deploy number shown in Settings. */
declare const __DEPLOY_VERSION__: string;
