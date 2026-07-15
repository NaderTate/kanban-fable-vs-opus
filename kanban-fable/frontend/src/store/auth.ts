import { create } from "zustand";
import { api, getToken, setToken } from "../lib/api.ts";
import type { BoardSummary, User } from "../lib/types.ts";

interface AuthState {
  user: User | null;
  boards: BoardSummary[];
  status: "loading" | "ready";
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, name: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setSession: (token: string, user: User) => Promise<void>;
  refreshBoards: () => Promise<void>;
  createBoard: (name: string) => Promise<BoardSummary>;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  boards: [],
  status: "loading",

  bootstrap: async () => {
    if (!getToken()) {
      set({ status: "ready", user: null });
      return;
    }
    try {
      const { user, boards } = await api.get<{ user: User; boards: BoardSummary[] }>(
        "/auth/me",
      );
      set({ user, boards, status: "ready" });
    } catch {
      setToken(null);
      set({ user: null, boards: [], status: "ready" });
    }
  },

  login: async (email, password) => {
    const { token, user } = await api.post<{ token: string; user: User }>(
      "/auth/login",
      { email, password },
    );
    setToken(token);
    set({ user });
    await get().refreshBoards();
  },

  signup: async (email, name, password) => {
    const { token, user } = await api.post<{ token: string; user: User }>(
      "/auth/signup",
      { email, name, password },
    );
    setToken(token);
    set({ user, boards: [] });
  },

  logout: async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    setToken(null);
    set({ user: null, boards: [] });
  },

  setSession: async (token, user) => {
    setToken(token);
    set({ user });
    await get().refreshBoards();
  },

  refreshBoards: async () => {
    try {
      const { boards } = await api.get<{ boards: BoardSummary[] }>("/boards");
      set({ boards });
    } catch {
      /* keep existing */
    }
  },

  createBoard: async (name) => {
    const { board, boards } = await api.post<{
      board: BoardSummary;
      boards: BoardSummary[];
    }>("/boards", { name });
    set({ boards });
    return board;
  },
}));
