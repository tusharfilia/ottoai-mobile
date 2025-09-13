import React from 'react';
import { useAuth } from '@clerk/clerk-expo';
import { View, ActivityIndicator } from 'react-native';

interface AuthGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export const AuthGuard = ({ 
  children, 
  fallback 
}: AuthGuardProps) => {
  const { isLoaded, isSignedIn } = useAuth();

  // Handle loading state
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#0000ff" />
      </View>
    );
  }

  // Return children if user is signed in, otherwise return fallback
  return isSignedIn ? <>{children}</> : <>{fallback}</>;
};

export default AuthGuard; 