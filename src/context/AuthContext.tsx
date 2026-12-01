import React, { createContext, useEffect, useState } from 'react';
import { onAuthStateChanged, updateProfile, type User } from 'firebase/auth';
import { auth, appCheckReady } from '../lib/firebase';
import { checkAndSeedDemo } from '../lib/demoSeeder';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    updateUserPhoto: (photoURL: string) => Promise<void>;
}


export const AuthContext = createContext<AuthContextType>({ 
    user: null, 
    loading: true,
    updateUserPhoto: async () => {} 
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (u) => {
            // Wait for App Check to be ready before releasing the app
            await appCheckReady;
            
            if (u) {
                checkAndSeedDemo(u.email || '');
            }
            setUser(u);
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    const updateUserPhoto = async (photoURL: string) => {
        if (auth.currentUser) {
            await updateProfile(auth.currentUser, { photoURL });
            // Force a refresh of the user state by cloning the current user object
            // This ensures that any components listening to the user object are re-rendered
            setUser({ ...auth.currentUser });
        }
    };

    return (
        <AuthContext.Provider value={{ user, loading, updateUserPhoto }}>
            {children}
        </AuthContext.Provider>
    );
};

