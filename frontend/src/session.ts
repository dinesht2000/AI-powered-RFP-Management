import { createContext, useContext } from 'react';

export interface Account {
  username: string;
  localMailpit?: boolean;
  role: 'viewer' | 'buyer' | 'admin';
}

export const Session = createContext<Account>({ username: '', role: 'viewer' });

export function useCanEdit() {
  const { role } = useContext(Session);
  return role === 'buyer' || role === 'admin';
}
