import { LogOut } from "lucide-react";
import { useAuth } from "../store/auth.ts";
import { Avatar } from "./Avatar.tsx";
import { Menu, MenuItem } from "./Menu.tsx";

export function UserMenu() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  if (!user) return null;

  return (
    <Menu
      align="right"
      width={240}
      trigger={
        <button className="btn-icon h-9 w-9 rounded-full" aria-label="Account menu">
          <Avatar id={user.id} name={user.name} size={30} />
        </button>
      }
    >
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar id={user.id} name={user.name} size={34} />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-xs text-faint">{user.email}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <MenuItem
            icon={<LogOut size={15} />}
            danger
            onClick={() => {
              close();
              void logout();
            }}
          >
            Log out
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
