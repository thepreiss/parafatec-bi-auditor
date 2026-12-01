import { initializeApp } from 'firebase/app';
import { 
    initializeFirestore, 
    persistentLocalCache, 
    persistentMultipleTabManager 
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getAnalytics, logEvent } from 'firebase/analytics';
import { getPerformance } from 'firebase/performance';
import { initializeAppCheck, ReCaptchaV3Provider, getToken } from 'firebase/app-check';

// Exported promise to ensure App Check is ready before data access
let resolveAppCheck: (value: void | PromiseLike<void>) => void = () => {};
export const appCheckReady: Promise<void> = new Promise((resolve) => {
    resolveAppCheck = resolve;
});

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);

// Initialize App Check (ReCAPTCHA Enterprise)
// Must be initialized before other Firebase services
if (typeof window !== 'undefined') {
    const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
    const isActuallyDev = import.meta.env.DEV;
    const debugToken = import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN;

    console.log(`[Firebase] Mode: ${isActuallyDev ? 'Development' : 'Production'}`);
    console.log(`[Firebase] App ID: ${firebaseConfig.appId}`);
    
    if (siteKey) {

        if (isActuallyDev) {
            console.log("[Firebase] App Check: Entering Debug Mode (Local Dev).");
            if (debugToken) {
                console.log("[Firebase] App Check: Using provided debug token.");
                (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
            } else {
                console.log("[Firebase] App Check: Using 'true' for debug token.");
                (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
            }
        }

        try {
            const appCheck = initializeAppCheck(app, {
                provider: new ReCaptchaV3Provider(siteKey),
                isTokenAutoRefreshEnabled: true,
            });

            // Silent initialize

            // Set the promise to resolve on first token
            getToken(appCheck)
                .then((tokenResult) => {
                    const isDebug = !!(self as any).FIREBASE_APPCHECK_DEBUG_TOKEN;
                    const tokenHead = tokenResult.token.substring(0, 10);
                    console.log(`[Firebase] App Check: Ready. App: ${firebaseConfig.appId.split(':').pop()}, Source: ${isDebug ? 'Debug' : 'v3'} (${tokenHead}...)`);
                    resolveAppCheck();
                })
                .catch(err => {
                    console.warn("[Firebase] App Check: Token acquisition failed (proceeding anyway):", err);
                    resolveAppCheck();
                });
        } catch (err) {
            console.error("[Firebase] App Check initialization failed:", err);
            resolveAppCheck(); // Don't block forever if it fails
        }
    } else {
        console.warn("[Firebase] App Check NOT initialized: Missing VITE_RECAPTCHA_SITE_KEY");
        resolveAppCheck();
    }
} else {
    // If not in window (SSR?), resolve immediately
    // Though initializeAppCheck already has a check above.
}

// Initialize Services
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
    })
});

export const auth = getAuth(app);
export const analytics = getAnalytics(app);
export const perf = getPerformance(app);

/**
 * Global Error Logger to Firebase Analytics
 * Can be used as a simple replacement for Crashlytics on Web
 */
export const logError = (error: Error | string, context?: string) => {
    const errorMsg = typeof error === 'string' ? error : error.message;
    
    logEvent(analytics, 'exception', {
        description: errorMsg,
        fatal: false,
        error_context: context,
    });
};


export default app;
