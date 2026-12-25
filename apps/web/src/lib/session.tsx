import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { ErrorState, Loading } from '../components/ui';
import { api, type Directory, type Person, setCurrentUser } from './api';

interface Session extends Directory {
  user: Person;
  switchUser: (id: string) => void;
}

const SessionContext = createContext<Session | null>(null);
const STORAGE_KEY = 'purchase-requests.user';

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [userId, setUserId] = useState(() => localStorage.getItem(STORAGE_KEY));
  const directory = useQuery({ queryKey: ['directory'], queryFn: api.directory });

  if (directory.error) return <ErrorState error={directory.error} />;
  if (!directory.data) return <Loading />;
  const user = directory.data.users.find((item) => item.id === userId) ?? directory.data.users[0];
  if (!user) return <ErrorState error={new Error('No people yet. Run npm run db:seed first.')} />;
  setCurrentUser(user.id);

  const switchUser = (id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setCurrentUser(id);
    setUserId(id);
    // Permissions and inboxes differ per person, so nothing cached can be reused.
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'directory' });
  };

  return (
    <SessionContext.Provider value={{ ...directory.data, user, switchUser }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionProvider');
  return session;
}
