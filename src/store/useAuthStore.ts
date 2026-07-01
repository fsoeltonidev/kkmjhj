import { create } from 'zustand';
import { supabase } from '../lib/supabaseClient';
import type { Session, User } from '@supabase/supabase-js';

export type UserRole = 'ADMIN' | 'KASIR' | 'MEMBER' | 'CALON';

interface AuthState {
  session: Session | null;
  user: User | null;
  role: UserRole | null;
  memberId: number | null;
  isLoading: boolean;
  setSession: (session: Session | null) => void;
  initialize: () => Promise<void>;
  signOut: () => Promise<void>;
}

const resolveRole = async (email: string | undefined): Promise<{ role: UserRole, memberId: number | null }> => {
  if (!email) return { role: 'CALON', memberId: null };

  const { data: userData } = await supabase
    .from('users')
    .select('id, roles(kode)')
    .eq('email', email)
    .single();

  const { data: memberData } = await supabase
    .from('members')
    .select('id, status')
    .eq('email', email)
    .single();

  let roleKode = (userData?.roles as any)?.kode as UserRole;
  if (!roleKode) {
    if (memberData?.status === 'AKTIF') {
      roleKode = 'MEMBER';
    } else {
      roleKode = 'CALON';
    }
  }

  return {
    role: roleKode,
    memberId: memberData?.id || null
  };
};

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  role: null,
  memberId: null,
  isLoading: true,
  setSession: async (session) => {
    if (!session) {
      set({ session: null, user: null, role: null, memberId: null });
      return;
    }
    const { role, memberId } = await resolveRole(session.user.email);
    set({ session, user: session.user, role, memberId });
  },
  initialize: async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session) {
        const { role, memberId } = await resolveRole(session.user.email);
        set({ session, user: session.user, role, memberId, isLoading: false });
      } else {
        set({ session: null, user: null, role: null, memberId: null, isLoading: false });
      }

      supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!session) {
          set({ session: null, user: null, role: null, memberId: null });
        } else {
          const { role, memberId } = await resolveRole(session.user.email);
          set({ session, user: session.user, role, memberId });
        }
      });
    } catch (error) {
      console.error('Failed to initialize auth', error);
      set({ isLoading: false });
    }
  },
  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, user: null, role: null, memberId: null });
  }
}));
