import { useCallback, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { User } from 'firebase/auth';
import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GraduationCap,
  HardDrive,
  LayoutDashboard,
  Megaphone,
  Menu,
  MessageCircle,
  PhoneCall,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { Toast } from './components/UI';
import { createInitialData, STORAGE_KEY, toLocalYMD, uid } from './data/seedData';
import { AdmissionsModule } from './modules/AdmissionsModule';
import { CampaignsModule } from './modules/CampaignsModule';
import { DashboardModule } from './modules/DashboardModule';
import { DocumentsModule } from './modules/DocumentsModule';
import { FeesModule } from './modules/FeesModule';
import { FollowUpsModule } from './modules/FollowUpsModule';
import { LeadsModule } from './modules/LeadsModule';
import { ReportsModule } from './modules/ReportsModule';
import { StudentsModule } from './modules/StudentsModule';
import { UsersModule } from './modules/UsersModule';
import { WhatsAppModule } from './modules/WhatsAppModule';
import { googleSignIn, initAuth, logout } from './services/googleAuth';
import { ActivityItem, CrmDatabase, ModuleId } from './types/crm';

export default function App() {
  const [db, setDb] = useState<CrmDatabase>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as CrmDatabase;
    } catch {
      // Fallback to fresh sample dataset if storage is unavailable
    }
    return createInitialData();
  });

  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);

  // Google Workspace Auth State (access token kept strictly in memory)
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudReady, setCloudReady] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function connectCloudDatabase() {
      if (!supabase) return;
      try {
        let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        let user = sessionData.session?.user ?? null;
        if (!user) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          user = data.user;
        }
        if (!user) throw new Error('Supabase login did not return a user.');
        const { data: workspace, error: readError } = await supabase
          .from('crm_workspace')
          .select('data')
          .eq('user_id', user.id)
          .maybeSingle();
        if (readError) throw readError;
        if (cancelled) return;
        if (workspace?.data) {
          setDb(workspace.data as CrmDatabase);
        } else {
          let startingData = db;
          try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) startingData = JSON.parse(saved) as CrmDatabase;
          } catch {
            // Keep the current in-memory sample data.
          }
          const { error: insertError } = await supabase.from('crm_workspace').upsert({
            user_id: user.id,
            data: startingData,
            updated_at: new Date().toISOString(),
          });
          if (insertError) throw insertError;
          if (cancelled) return;
          setDb(startingData);
        }
        setCloudUserId(user.id);
        setCloudReady(true);
      } catch (error) {
        console.error('Supabase connection failed:', error);
        if (!cancelled) setCloudReady(false);
      }
    }
    void connectCloudDatabase();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors
    }
  }, [db]);

  useEffect(() => {
    if (!supabase || !cloudReady || !cloudUserId) return;
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.from('crm_workspace').upsert({
        user_id: cloudUserId,
        data: db,
        updated_at: new Date().toISOString(),
      });
      if (error) console.error('Supabase save failed:', error);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [db, cloudReady, cloudUserId]);

  const notify = useCallback(
    (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
      setToast({ id: Date.now(), message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  function pushActivity(
    type: ActivityItem['type'],
    message: string,
    actor?: string
  ): ActivityItem {
    const currentUser = db.users.find((u) => u.id === db.activeUserId);
    return {
      id: uid('act'),
      type,
      message,
      actor: actor || currentUser?.name || 'Admin',
      time: 'Just now',
    };
  }

  async function handleGoogleLogin() {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setNeedsAuth(false);
      notify(`Connected Google Drive (${result.user.email || result.user.displayName || 'Signed in'}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.', 'error');
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleGoogleLogout() {
    await logout();
    setGoogleUser(null);
    setNeedsAuth(true);
    notify('Disconnected Google Drive.', 'info');
  }

  const handleRequireReauth = useCallback(() => {
    setNeedsAuth(true);
  }, []);

  function handleResetDemo() {
    const fresh = createInitialData();
    setDb(fresh);
    setGlobalSearch('');
    notify('Workspace reset to initial sample data.', 'info');
  }

  const activeUser = db.users.find((u) => u.id === db.activeUserId) || db.users[0];
  const todayStr = toLocalYMD(new Date());
  const pendingFollowUpsCount = db.followUps.filter((f) => f.status === 'Pending').length;
  const overdueFollowUpsCount = db.followUps.filter(
    (f) => f.status === 'Pending' && f.dueDate < todayStr
  ).length;

  const navItems: {
    id: ModuleId;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
    alert?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'leads', label: 'Lead Management', icon: Users, count: db.leads.length },
    { id: 'students', label: 'Student Management', icon: GraduationCap, count: db.students.length },
    { id: 'admissions', label: 'Admission Management', icon: CheckSquare, count: db.admissions.length },
    {
      id: 'followups',
      label: 'Follow-ups',
      icon: PhoneCall,
      count: pendingFollowUpsCount,
      alert: overdueFollowUpsCount > 0,
    },
    { id: 'campaigns', label: 'Campaign Tracking', icon: Megaphone },
    { id: 'fees', label: 'Fee Management', icon: CreditCard },
    { id: 'documents', label: 'Drive Documents', icon: HardDrive },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'users', label: 'User Management', icon: ShieldCheck },
    { id: 'whatsapp', label: 'WhatsApp Messages', icon: MessageCircle },
  ];

  const currentNav = navItems.find((n) => n.id === activeModule);

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Collapsible Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-navy-900 text-slate-200 flex flex-col transition-all duration-200 shrink-0 border-r border-navy-800 ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        } ${mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Lockup */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-navy-800">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center text-white font-bold text-base shrink-0">
              A
            </div>
            {!sidebarCollapsed && (
              <div className="leading-tight truncate">
                <div className="font-display font-bold text-white tracking-tight text-sm whitespace-nowrap">
                  Achievia
                </div>
                <div className="text-[11px] text-teal-300 font-medium whitespace-nowrap">
                  Education CRM
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((s) => !s)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-800 transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto" aria-label="CRM Modules">
          {navItems.map((item) => {
            const active = activeModule === item.id;
            const IconComp = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveModule(item.id);
                  setMobileMenuOpen(false);
                }}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <IconComp
                    className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-teal-400'}`}
                  />
                  {!sidebarCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </div>
                {!sidebarCollapsed && item.count !== undefined && (
                  <span
                    className={`ml-2 px-1.5 py-0.5 rounded text-xs font-semibold tabular-nums ${
                      item.alert
                        ? 'bg-rose-600 text-white'
                        : active
                        ? 'bg-white/20 text-white'
                        : 'bg-navy-800 text-slate-300'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Storage Note & Reset Action */}
        <div className="p-3 border-t border-navy-800 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-3 py-2 rounded-lg bg-navy-800/80 border border-navy-700/80">
              <div className="text-xs font-semibold text-slate-200">
                {cloudReady ? 'Supabase Cloud Sync' : isSupabaseConfigured ? 'Connecting to Supabase...' : 'Browser Demo Storage'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {cloudReady ? 'Changes sync to cloud' : isSupabaseConfigured ? 'Please wait...' : 'Changes saved locally'}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleResetDemo}
            title="Reset Sample Data"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:text-white hover:bg-navy-800 border border-navy-700 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Reset Sample Data</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="hidden sm:inline font-medium text-slate-400 whitespace-nowrap">
                Achievia Education CRM
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-bold text-navy-900 truncate whitespace-nowrap">
                {currentNav?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Global Search */}
            <div className="relative hidden xl:block w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search leads, students, files..."
                className="w-full pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-colors"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Google Drive Auth Control */}
            {needsAuth ? (
              <GoogleSignInButton
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
              />
            ) : (
              <button
                type="button"
                onClick={() => setActiveModule('documents')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Drive Connected</span>
              </button>
            )}

            {/* Role / Active User Switcher */}
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-navy-900 text-teal-300 font-bold text-xs flex items-center justify-center shrink-0">
                {activeUser?.name
                  ?.split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div className="hidden sm:block">
                <select
                  aria-label="Switch active user role"
                  value={db.activeUserId}
                  onChange={(e) => {
                    const selected = db.users.find((u) => u.id === e.target.value);
                    setDb((prev) => ({ ...prev, activeUserId: e.target.value }));
                    notify(
                      `Switched workspace view to ${selected?.name} (${selected?.role})`,
                      'info'
                    );
                  }}
                  className="text-xs font-bold text-navy-900 bg-transparent focus:outline-none cursor-pointer pr-1"
                >
                  {db.users
                    .filter((u) => u.status === 'Active')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                </select>
                <div className="text-[11px] text-slate-500 leading-none">
                  {activeUser?.role} Access
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Role Context Notice when viewing as Telecaller or Manager */}
        {activeUser?.role !== 'Admin' && (
          <div className="bg-teal-50 border-b border-teal-200 px-4 lg:px-8 py-2 flex items-center justify-between gap-4 text-xs text-teal-900">
            <span>
              Viewing workspace as <strong>{activeUser?.name}</strong> ({activeUser?.role}). Use the
              account switcher in the header to return to Admin view anytime.
            </span>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeModule === 'dashboard' && (
            <DashboardModule
              db={db}
              setActiveModule={setActiveModule}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'leads' && (
            <LeadsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'students' && (
            <StudentsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'admissions' && (
            <AdmissionsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'followups' && (
            <FollowUpsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'campaigns' && (
            <CampaignsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'fees' && (
            <FeesModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'documents' && (
            <DocumentsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
              googleUser={googleUser}
              needsAuth={needsAuth}
              isLoggingIn={isLoggingIn}
              onGoogleLogin={handleGoogleLogin}
              onGoogleLogout={handleGoogleLogout}
              onRequireReauth={handleRequireReauth}
            />
          )}
          {activeModule === 'reports' && (
            <ReportsModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              needsAuth={needsAuth}
              onGoogleLogin={handleGoogleLogin}
              onRequireReauth={handleRequireReauth}
            />
          )}
          {activeModule === 'users' && (
            <UsersModule
              db={db}
              setDb={setDb}
              notify={notify}
              pushActivity={pushActivity}
              globalSearch={globalSearch}
            />
          )}
          {activeModule === 'whatsapp' && (
            <WhatsAppModule db={db} notify={notify} />
          )}
        </main>
      </div>

      <Toast toast={toast} />
    </div>
  );
}
