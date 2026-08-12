// 阅读器设置：主题/字号/行距/字体（localStorage 持久化）
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ReaderTheme = 'paper' | 'sepia' | 'night';
export type ReaderFont = 'serif' | 'kai' | 'sans';

interface ReadingSettingsState {
  theme: ReaderTheme;
  fontSize: number;
  lineHeight: number;
  font: ReaderFont;
  immersive: boolean;
  setTheme: (t: ReaderTheme) => void;
  setFontSize: (n: number) => void;
  setLineHeight: (n: number) => void;
  setFont: (f: ReaderFont) => void;
  setImmersive: (v: boolean) => void;
}

export const useReadingSettings = create<ReadingSettingsState>()(
  persist(
    (set) => ({
      theme: 'paper',
      fontSize: 17,
      lineHeight: 1.9,
      font: 'serif',
      immersive: false,
      setTheme: (theme) => set({ theme }),
      setFontSize: (fontSize) => set({ fontSize }),
      setLineHeight: (lineHeight) => set({ lineHeight }),
      setFont: (font) => set({ font }),
      setImmersive: (immersive) => set({ immersive }),
    }),
    { name: 'growth-reader-reading' }
  )
);
