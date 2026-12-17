// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
/// <reference types="vite/client" />
declare global {
	interface Window {
		/** Optional config injected by the host page before the app boots.
		 * Mirrors the payload of GET /runtime-config.json. */
		__VMS_RUNTIME_CONFIG__?: {
			apiBaseUrl?: string;
			aisApiBaseUrl?: string;
		};
	}

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
