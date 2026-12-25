import { ChevronDown } from 'lucide-react';
import { useSession } from '../lib/session';
import { Avatar } from './ui';

/** Stands in for a login: pick who you are, the API applies that person's rights. */
export function UserSwitcher() {
  const { user, users, departments, switchUser } = useSession();
  return (
    <div className="relative flex items-center gap-2.5 rounded-sm px-2 py-1.5 focus-within:ring-2 focus-within:ring-orange-600 hover:bg-stone-800">
      <Avatar name={user.name} className="bg-stone-700 text-white" />
      <div className="leading-tight">
        <div className="text-sm font-semibold text-white">{user.name}</div>
        <div className="text-xs text-stone-400">{user.title}</div>
      </div>
      <ChevronDown className="h-4 w-4 text-stone-400" />
      <select
        aria-label="Current user"
        className="absolute inset-0 cursor-pointer bg-white text-stone-900 opacity-0"
        value={user.id}
        onChange={(event) => switchUser(event.target.value)}
      >
        {departments.map((department) => (
          <optgroup key={department.id} label={department.name}>
            {users
              .filter((item) => item.department.id === department.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}, {item.title}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
