import React, {createContext,useContext,useEffect,useMemo,useState} from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';

type Profile = {
  id: string;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  full_name: string | null;
  created_at: string;
  updated_at: string;
};

type AuthState = {
  session: Session|null|undefined; 
  user: Session['user']|null;
  profile: Profile | null;
  signedIn: boolean; 
  loading: boolean;
  signInWithPassword(email:string,pw:string):Promise<void>;
  signUp(email:string,pw:string):Promise<void>;
  signOut():Promise<void>;
  updateProfile(updates: Partial<Profile>): Promise<void>;
};

const Ctx = createContext<AuthState>({
  session:undefined,user:null,profile:null,signedIn:false,loading:true,
  signInWithPassword: async()=>{}, signUp: async()=>{}, signOut: async()=>{}, updateProfile: async()=>{}
});
export const useAuth = ()=>useContext(Ctx);

export const AuthProvider:React.FC<{children:React.ReactNode}> = ({children})=>{
  const [session,setSession]=useState<AuthState['session']>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(()=>{ (async()=>{
    // CRITICAL: Set up auth state listener FIRST to avoid missing events
    const sub = supabase.auth.onAuthStateChange((_e,s)=>{
      setSession(s ?? null);
      // Fetch profile when user signs in
      if (s?.user) {
        setTimeout(() => fetchProfile(s.user.id), 0);
      } else {
        setProfile(null);
      }
    });
    
    // THEN check for existing session
    const {data} = await supabase.auth.getSession();
    setSession(data.session ?? null);
    
    // Fetch profile if already signed in
    if (data.session?.user) {
      fetchProfile(data.session.user.id);
    }
    
    return ()=>sub.data.subscription.unsubscribe();
  })(); },[]);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      
      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
        return;
      }
      
      // If no profile exists, create one
      if (!data) {
        const { data: newProfile, error: insertError } = await supabase
          .from('profiles')
          .insert({ user_id: userId })
          .select()
          .single();
        
        if (insertError) {
          console.error('Error creating profile:', insertError);
          return;
        }
        
        setProfile(newProfile);
      } else {
        setProfile(data);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  };

  const value = useMemo(()=>({
    session, 
    user: session?.user ?? null, 
    profile,
    signedIn: !!session?.user, 
    loading: session===undefined,
    async signInWithPassword(email,pw){ 
      const {error}=await supabase.auth.signInWithPassword({email,password:pw}); 
      if(error) throw error; 
    },
    async signUp(email,pw){ 
      const redirectUrl = `${window.location.origin}/auth/callback`;
      const {error}=await supabase.auth.signUp({
        email,
        password:pw,
        options: {
          emailRedirectTo: redirectUrl
        }
      }); 
      if(error) throw error; 
    },
    async signOut(){ 
      await supabase.auth.signOut();
      setProfile(null);
    },
    async updateProfile(updates: Partial<Profile>) {
      if (!session?.user) throw new Error('Not authenticated');
      
      const { error } = await supabase
        .from('profiles')
        .upsert({ 
          user_id: session.user.id,
          ...updates 
        }, { onConflict: 'user_id' });
      
      if (error) throw error;
      
      // Refresh profile data
      await fetchProfile(session.user.id);
    }
  }),[session, profile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
};