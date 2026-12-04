import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../lib/api.js';

export function useDemoIndicator(): {
  hasDemoData: boolean;
  isDemoAccount: boolean;
} {
  const { user } = useAuth();
  const isDemoAccount = Boolean(user?.email?.toLowerCase().endsWith('@demo.smartqueue.local'));
  const [hasDemoOrg, setHasDemoOrg] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<Array<{ name?: string; settings?: { is_demo?: boolean } }>>('/organizations')
      .then((res) => {
        if (!active || !res.success || !Array.isArray(res.data)) return;
        const found = res.data.some(
          (org) => org.settings?.is_demo === true || (org.name || '').startsWith('[DEMO]')
        );
        setHasDemoOrg(found);
      })
      .catch(() => {
        // Non-fatal check
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  return {
    hasDemoData: isDemoAccount || hasDemoOrg,
    isDemoAccount,
  };
}
