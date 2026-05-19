import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, User, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, updateDoc, collection, addDoc, getDocs, query, where, orderBy, serverTimestamp } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Safe lazy loading of configuration
let isFirebaseConfigured = false;
let db: any = null;
let auth: any = null;
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/drive');

let cachedAccessToken: string | null = null;

export const setCachedAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

export const getCachedAccessToken = () => {
  return cachedAccessToken;
};

export async function checkFirebaseAvailable(): Promise<boolean> {
  return isFirebaseConfigured;
}

try {
  if (firebaseConfig && firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    db = getFirestore(app);
    auth = getAuth(app);
    isFirebaseConfigured = true;
    console.log("Firebase initialized successfully with cloud credentials.");
  }
} catch (error) {
  console.warn("Firebase configuration was not detected or is unconfigured. Falling back to local offline sandbox mode.");
}

// Global Types for standard storage interface
export { db, auth, googleProvider, signInWithPopup, onAuthStateChanged };
export type { User };

// Standardized CRUD operations with robust Error Handling as requested
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

// Mandatory custom Firestore error thrower
function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || 'anonymous',
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || false,
      isAnonymous: auth?.currentUser?.isAnonymous || false,
    },
    operationType,
    path
  };
  console.error('Firestore Security Rule Violation Captured: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Unified persistence proxy. Matches Firestore methods when connected, otherwise mocks with LocalStorage.
 */
export const dbProxy = {
  // Register or get user profile
  getUserProfile: async (uid: string, email: string): Promise<{ credits: number; totalGenerated: number }> => {
    if (isFirebaseConfigured && db && auth) {
      const uDocRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(uDocRef);
        if (snap.exists()) {
          const d = snap.data();
          return { credits: d.credits ?? 0, totalGenerated: d.totalGenerated ?? 0 };
        } else {
          // Auto create initial free profile
          const profile = {
            email,
            credits: 1, // 1 Generation FREE after signup
            totalGenerated: 0,
            createdAt: serverTimestamp()
          };
          await setDoc(uDocRef, profile);
          return { credits: 1, totalGenerated: 0 };
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        return { credits: 1, totalGenerated: 0 };
      }
    } else {
      // Local Storage mock profile
      const localKey = `grade_user_${uid}`;
      const existing = localStorage.getItem(localKey);
      if (existing) {
        return JSON.parse(existing);
      } else {
        const dummy = { credits: 1, totalGenerated: 0 };
        localStorage.setItem(localKey, JSON.stringify(dummy));
        return dummy;
      }
    }
  },

  // Save updated credits / generations
  updateUserBalance: async (uid: string, credits: number, totalGenerated: number): Promise<void> => {
    if (isFirebaseConfigured && db && auth) {
      const uDocRef = doc(db, 'users', uid);
      try {
        await updateDoc(uDocRef, { credits, totalGenerated });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    } else {
      const localKey = `grade_user_${uid}`;
      localStorage.setItem(localKey, JSON.stringify({ credits, totalGenerated }));
    }
  },

  // Save generated LUT presets
  saveLutPreset: async (lutData: any): Promise<void> => {
    if (isFirebaseConfigured && db && auth) {
      const lutId = `lut_${Date.now()}`;
      const lDocRef = doc(db, 'luts', lutId);
      try {
        await setDoc(lDocRef, {
          ...lutData,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `luts/${lutId}`);
      }
    } else {
      const storageKey = `grade_luts_${lutData.userId}`;
      const existing = localStorage.getItem(storageKey);
      const items = existing ? JSON.parse(existing) : [];
      items.unshift({
        id: `lut_${Date.now()}`,
        ...lutData,
        createdAt: new Date().toISOString()
      });
      localStorage.setItem(storageKey, JSON.stringify(items));
    }
  },

  // Retrieve user LUT history
  getUserLuts: async (userId: string): Promise<any[]> => {
    if (isFirebaseConfigured && db && auth) {
      try {
        const lutsRef = collection(db, 'luts');
        const q = query(lutsRef, where('userId', '==', userId), orderBy('createdAt', 'desc'));
        const querySnap = await getDocs(q);
        const list: any[] = [];
        querySnap.forEach((doc) => {
          const data = doc.data();
          list.push({
            id: doc.id,
            ...data,
            createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString()
          });
        });
        return list;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'luts');
        return [];
      }
    } else {
      const storageKey = `grade_luts_${userId}`;
      const existing = localStorage.getItem(storageKey);
      return existing ? JSON.parse(existing) : [];
    }
  }
};
