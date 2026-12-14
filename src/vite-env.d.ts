/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

interface Window {
  __ready?: boolean;
  __horloge?: { ready: boolean } & Record<string, unknown>;
}
