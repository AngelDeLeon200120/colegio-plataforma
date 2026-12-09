import { create } from 'zustand';

export const usePlatformStore = create((set) => ({
  status: 'loading',
  accessToken: null,
  admin: null,
  setSession: ({ accessToken, admin }) => set({ accessToken, admin, status: 'authenticated' }),
  clear: () => set({ accessToken: null, admin: null, status: 'anonymous' }),
}));
