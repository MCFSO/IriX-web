'use client';

import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'irix-theme-mode';
const MEDIA = '(prefers-color-scheme: dark)';

/**
 * 主题存放在浏览器外部存储里，用 useSyncExternalStore 订阅：
 * - 服务端快照固定返回 light，保证与预渲染结果一致，不会触发 hydration 警告
 * - 客户端首帧读取 localStorage / 系统偏好，挂载后自动切换
 */
const listeners = new Set<() => void>();
let cachedMode: ThemeMode = 'light';
let hasRead = false;

function emit() {
  listeners.forEach((listener) => listener());
}

function readMode(): ThemeMode {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia(MEDIA).matches ? 'dark' : 'light';
}

function getSnapshot(): ThemeMode {
  if (!hasRead) {
    cachedMode = readMode();
    hasRead = true;
  }
  return cachedMode;
}

function getServerSnapshot(): ThemeMode {
  return 'light';
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function writeMode(mode: ThemeMode) {
  cachedMode = mode;
  hasRead = true;
  window.localStorage.setItem(STORAGE_KEY, mode);
  emit();
}

type ThemeModeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
};

const ThemeModeContext = createContext<ThemeModeContextValue>({
  mode: 'light',
  setMode: () => {},
  toggle: () => {},
});

/** 在任意客户端组件中读写当前配色模式 */
export const useThemeMode = () => useContext(ThemeModeContext);

const SURFACE = {
  light: '#f4f6fa',
  dark: '#0b0b0f',
} as const;

export default function Providers({ children }: { children: React.ReactNode }) {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => writeMode(next), []);
  const toggle = useCallback(
    () => writeMode(mode === 'dark' ? 'light' : 'dark'),
    [mode],
  );

  const value = useMemo<ThemeModeContextValue>(
    () => ({ mode, setMode, toggle }),
    [mode, setMode, toggle],
  );

  return (
    <ThemeModeContext.Provider value={value}>
      <ConfigProvider
        locale={zhCN}
        theme={{
          algorithm:
            mode === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            colorPrimary: '#4f46e5',
            colorInfo: '#4f46e5',
            borderRadius: 10,
            fontSize: 14,
            wireframe: false,
          },
          components: {
            Layout: {
              bodyBg: SURFACE[mode],
              headerBg: 'transparent',
              footerBg: 'transparent',
              siderBg: mode === 'dark' ? '#111119' : '#ffffff',
            },
            Menu: {
              itemBg: 'transparent',
              subMenuItemBg: 'transparent',
              itemSelectedBg:
                mode === 'dark' ? 'rgba(99,102,241,0.22)' : 'rgba(79,70,229,0.10)',
              itemSelectedColor: mode === 'dark' ? '#c7d2fe' : '#4f46e5',
              itemBorderRadius: 8,
            },
            Card: {
              borderRadiusLG: 14,
            },
            Table: {
              headerBg: mode === 'dark' ? '#17171f' : '#fafafd',
              headerSplitColor: 'transparent',
            },
          },
        }}
      >
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </ThemeModeContext.Provider>
  );
}
