import { useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AccountSummary } from '../components/Sidebar';
import { DEFAULT_WORKSPACE_ID, SEED_TASKS, SEED_WORKSPACES } from '../data/seedTasks';
import { auth, googleProvider } from '../lib/firebase';
import {
  AllowedEmailEntry,
  addAllowedEmail,
  checkAccountAllowed,
  ensureUserWorkspace,
  isAdminEmail,
  removeAllowedEmail,
  subscribeAllowedEmails,
  subscribeUserTasks,
  subscribeUserWorkspaces,
  syncTasksDiff,
  syncWorkspacesDiff,
} from '../lib/firestoreSync';
import { WorkspaceState } from '../types/task';
import {
  loadStoredActiveWorkspaceId,
  loadStoredTasks,
  loadStoredWorkspaces,
  saveStoredActiveWorkspaceId,
  saveStoredTasks,
  saveStoredWorkspaces,
} from '../utils/storage';
import { createInitialState, getVisibleTasks } from '../utils/taskReducer';

export type AccessStatus = 'idle' | 'checking' | 'allowed' | 'denied';

function shouldAutostartLocal(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function loadLocalInitialState(): WorkspaceState {
  const workspaces = loadStoredWorkspaces();
  const activeWsId = loadStoredActiveWorkspaceId(workspaces);
  const tasks = loadStoredTasks(workspaces[0]?.id ?? DEFAULT_WORKSPACE_ID);
  return createInitialState(tasks, workspaces, activeWsId);
}

/**
 * Manages Firebase Authentication, invite-only Gmail allowlist verification,
 * admin allowlist subscriptions, Cloud Firestore workspace/task syncing,
 * and browser-only Local Sandbox persistence.
 */
export function useWorkspaceSync() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('idle');
  const [localSandboxMode, setLocalSandboxMode] = useState<boolean>(() => shouldAutostartLocal());
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmailEntry[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadLocalInitialState());

  const isAdmin = useMemo(() => isAdminEmail(user?.email), [user?.email]);
  const cloudActive = Boolean(user && accessStatus === 'allowed' && !localSandboxMode);
  const showWorkspace = cloudActive || localSandboxMode;

  // Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setAuthBusy(false);
      if (firebaseUser) {
        setLocalSandboxMode(false);
        setAuthError(null);
        setAccessStatus('checking');
      } else {
        setAccessStatus('idle');
        setAllowedEmails([]);
      }
    });
    return () => unsubscribe();
  }, []);

  // Verify allowlist membership & attach Firestore real-time listeners only for approved accounts
  useEffect(() => {
    if (!authReady || !user || localSandboxMode) {
      setCloudLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribeWorkspaces: (() => void) | null = null;
    let unsubscribeTasks: (() => void) | null = null;
    let unsubscribeAllowlist: (() => void) | null = null;

    setAccessStatus('checking');
    setCloudLoading(true);

    checkAccountAllowed(user)
      .then(async (allowed) => {
        if (cancelled) return;
        if (!allowed) {
          setAccessStatus('denied');
          setCloudLoading(false);
          return;
        }

        setAccessStatus('allowed');
        await ensureUserWorkspace(user);
        if (cancelled) return;

        unsubscribeWorkspaces = subscribeUserWorkspaces(
          user.uid,
          (remoteWorkspaces) => {
            if (cancelled) return;
            setWorkspace((prev) => {
              const activeValid = remoteWorkspaces.some((w) => w.id === prev.activeWorkspaceId);
              const nextActiveId = activeValid ? prev.activeWorkspaceId : remoteWorkspaces[0].id;
              const visible = getVisibleTasks(
                prev.tasks,
                prev.activeBucket,
                prev.priorityFilter,
                prev.searchQuery,
                nextActiveId
              );
              const stillExists = visible.some((t) => t.id === prev.selectedTaskId);
              return {
                ...prev,
                workspaces: remoteWorkspaces,
                activeWorkspaceId: nextActiveId,
                selectedTaskId: stillExists ? prev.selectedTaskId : (visible[0]?.id ?? null),
              };
            });
          },
          (err) => {
            if (!cancelled) {
              setCloudLoading(false);
              setFatalError(err);
            }
          }
        );

        unsubscribeTasks = subscribeUserTasks(
          user.uid,
          DEFAULT_WORKSPACE_ID,
          (remoteTasks) => {
            if (cancelled) return;
            setCloudLoading(false);
            setWorkspace((prev) => {
              const bucketVisible = getVisibleTasks(
                remoteTasks,
                prev.activeBucket,
                prev.priorityFilter,
                prev.searchQuery,
                prev.activeWorkspaceId
              );
              const stillExists = bucketVisible.some((t) => t.id === prev.selectedTaskId);
              return {
                ...prev,
                tasks: remoteTasks,
                selectedTaskId: stillExists ? prev.selectedTaskId : (bucketVisible[0]?.id ?? null),
              };
            });
          },
          (err) => {
            if (!cancelled) {
              setCloudLoading(false);
              setFatalError(err);
            }
          }
        );

        if (isAdminEmail(user.email)) {
          unsubscribeAllowlist = subscribeAllowedEmails(
            user.uid,
            (entries) => {
              if (!cancelled) setAllowedEmails(entries);
            },
            (err) => {
              if (!cancelled) setFatalError(err);
            }
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCloudLoading(false);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
      unsubscribeWorkspaces?.();
      unsubscribeTasks?.();
      unsubscribeAllowlist?.();
    };
  }, [authReady, user, localSandboxMode]);

  // Persist workspaces and tasks to localStorage ONLY in local sandbox mode
  useEffect(() => {
    if (localSandboxMode && !cloudActive) {
      saveStoredWorkspaces(workspace.workspaces);
      saveStoredActiveWorkspaceId(workspace.activeWorkspaceId);
      saveStoredTasks(workspace.tasks);
    }
  }, [workspace.workspaces, workspace.activeWorkspaceId, workspace.tasks, localSandboxMode, cloudActive]);

  const applyWorkspaceMutation = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (user && accessStatus === 'allowed' && !localSandboxMode) {
          const ops: Promise<void>[] = [];
          if (next.workspaces !== prev.workspaces) {
            ops.push(syncWorkspacesDiff(user.uid, prev.workspaces, next.workspaces));
          }
          if (next.tasks !== prev.tasks) {
            ops.push(syncTasksDiff(user.uid, prev.tasks, next.tasks));
          }
          if (ops.length > 0) {
            setCloudSyncing(true);
            void Promise.all(ops)
              .catch((err) => {
                setFatalError(err instanceof Error ? err : new Error(String(err)));
              })
              .finally(() => {
                setCloudSyncing(false);
              });
          }
        }
        return next;
      });
    },
    [user, accessStatus, localSandboxMode]
  );

  const handleSignInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
      }
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setLocalSandboxMode(false);
      setAccessStatus('idle');
      setAllowedEmails([]);
      setWorkspace(loadLocalInitialState());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to sign out.');
    }
  }, []);

  const enterLocalSandbox = useCallback(() => {
    setWorkspace(loadLocalInitialState());
    setLocalSandboxMode(true);
  }, []);

  const handleResetDemo = useCallback(() => {
    setWorkspace(createInitialState(SEED_TASKS, SEED_WORKSPACES));
  }, []);

  const handleAddAllowedEmail = useCallback(
    async (email: string, note: string) => {
      if (!user || !isAdmin) {
        throw new Error('Admin access required.');
      }
      await addAllowedEmail(user.uid, email, note);
      setWorkspace((prev) => ({
        ...prev,
        lastMessage: `Approved cloud access for ${email}`,
      }));
    },
    [user, isAdmin]
  );

  const handleRemoveAllowedEmail = useCallback(
    async (email: string) => {
      if (!user || !isAdmin) {
        throw new Error('Admin access required.');
      }
      await removeAllowedEmail(email);
      setWorkspace((prev) => ({
        ...prev,
        lastMessage: `Revoked cloud access for ${email}`,
      }));
    },
    [user, isAdmin]
  );

  const accountSummary: AccountSummary = useMemo(
    () =>
      cloudActive && user
        ? {
            mode: 'cloud',
            displayName: user.displayName || user.email?.split('@')[0] || 'Google Account',
            email: user.email || '',
            syncing: cloudSyncing,
          }
        : {
            mode: 'local',
            displayName: 'Local sandbox',
            email: '',
            syncing: false,
          },
    [cloudActive, user, cloudSyncing]
  );

  return {
    authReady,
    user,
    authBusy,
    authError,
    accessStatus,
    isAdmin,
    cloudActive,
    showWorkspace,
    cloudLoading,
    fatalError,
    allowedEmails,
    accountSummary,
    workspace,
    setWorkspace,
    applyWorkspaceMutation,
    handleSignInGoogle,
    handleSignOut,
    enterLocalSandbox,
    handleResetDemo,
    handleAddAllowedEmail,
    handleRemoveAllowedEmail,
  };
}
