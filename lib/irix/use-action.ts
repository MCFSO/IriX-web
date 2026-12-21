'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { App } from 'antd';
import { callIrix } from '@/lib/irix/browser';

type RunOptions = {
  /** 用来标记哪个按钮在 loading */
  key?: string;
  method?: 'GET' | 'POST';
  query?: Record<string, string | number | undefined | null>;
  body?: unknown;
  successText?: string;
  /** 成功后是否 router.refresh()，默认 true */
  refresh?: boolean;
};

/**
 * 统一的动作执行器：调用 BFF → message 提示 → 刷新服务端数据。
 */
export function useIrixAction() {
  const router = useRouter();
  const { message } = App.useApp();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const run = useCallback(
    async (path: string, options: RunOptions = {}) => {
      const key = options.key ?? path;
      setPendingKey(key);
      try {
        await callIrix(path, {
          method: options.method,
          query: options.query,
          body: options.body,
        });
        message.success(options.successText ?? '操作成功');
        if (options.refresh !== false) router.refresh();
        return true;
      } catch (error) {
        message.error(error instanceof Error ? error.message : String(error));
        return false;
      } finally {
        setPendingKey(null);
      }
    },
    [message, router],
  );

  return { run, pendingKey, message, router };
}
