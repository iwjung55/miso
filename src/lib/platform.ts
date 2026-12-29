// The native target is selected at compile time. A URL parameter or page script
// must never opt the browser application into privileged native code.
export const nativeApp = import.meta.env.VITE_IOS === 'true';
