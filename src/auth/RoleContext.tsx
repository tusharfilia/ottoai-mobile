import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth, useUser } from '@clerk/clerk-expo';

type UserRole = 'sales_rep' | 'sales_manager' | null;

interface RoleContextType {
  userRole: UserRole;
  isLoading: boolean;
}

const RoleContext = createContext<RoleContextType>({
  userRole: null,
  isLoading: true,
});

export const RoleProvider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const { isLoaded, userId } = useAuth();
  const { user } = useUser();
  const [userRole, setUserRole] = useState<UserRole>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isLoaded && user) {
      // Get role from Clerk user metadata
      const role = user.publicMetadata.role as UserRole;
      setUserRole(role || 'sales_rep'); // Default to sales_rep if no role is defined
      setIsLoading(false);
    } else if (isLoaded) {
      setIsLoading(false);
    }
  }, [isLoaded, user]);

  return (
    <RoleContext.Provider value={{ userRole, isLoading }}>
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = () => useContext(RoleContext); 