import { ClerkProvider, useAuth } from '@clerk/clerk-expo';
import * as SecureStore from 'expo-secure-store';
import { PropsWithChildren, useEffect } from 'react';
import Constants from 'expo-constants';

// This function will handle token caching using Expo SecureStore
const tokenCache = {
  async getToken(key: string) {
    try {
      const token = await SecureStore.getItemAsync(key);
      console.log(`Token retrieved for key ${key.substring(0, 5)}...: ${token ? 'Found' : 'Not found'}`);
      return token;
    } catch (err) {
      console.error('Error retrieving token:', err);
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      console.log(`Saving token for key ${key.substring(0, 5)}...`);
      return SecureStore.setItemAsync(key, value);
    } catch (err) {
      console.error('Error saving token:', err);
      return;
    }
  },
};

// You'll need to get your publishable key from your Clerk Dashboard
// Visit: https://dashboard.clerk.com/
const publishableKey = Constants.expoConfig?.extra?.clerkPublishableKey || 
                       process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || 
                       'pk_test_ZWxlZ2FudC1ibHVlYmlyZC0yMi5jbGVyay5hY2NvdW50cy5kZXYk';

// Token debugging component
const TokenDebugger = () => {
  const { getToken } = useAuth();
  
  useEffect(() => {
    const debugToken = async () => {
      try {
        const token = await getToken();
        console.log('Current session token:', token ? `${token.substring(0, 15)}...` : 'No token');
        
        // Check if token is in JWT format (for debugging)
        if (token && token.split('.').length === 3) {
          console.log('Token appears to be in JWT format');
          
          // Decode JWT payload (second part)
          const payload = token.split('.')[1];
          const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
          const decodedData = JSON.parse(
            decodeURIComponent(
              atob(base64)
                .split('')
                .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
            )
          );
          
          console.log('Token contains user ID:', decodedData.sub);
          console.log('Token expires at:', new Date(decodedData.exp * 1000).toLocaleString());
        }
      } catch (error) {
        console.error('Error debugging token:', error);
      }
    };
    
    debugToken();
  }, []);
  
  return null;
};

export function ClerkAuthProvider({ children }: PropsWithChildren) {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <>
        <TokenDebugger />
        {children}
      </>
    </ClerkProvider>
  );
} 