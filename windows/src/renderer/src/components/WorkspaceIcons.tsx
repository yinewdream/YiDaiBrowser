import React from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  Code2,
  Coffee,
  Flame,
  Gamepad2,
  Globe,
  GraduationCap,
  Heart,
  Music,
  Palette,
  Rocket,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';

export const WORKSPACE_ICON_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'sparkles', label: '星芒' },
  { id: 'briefcase', label: '工作' },
  { id: 'gamepad-2', label: '休閒' },
  { id: 'code-2', label: '開發' },
  { id: 'graduation-cap', label: '學習' },
  { id: 'rocket', label: '火箭' },
  { id: 'music', label: '音樂' },
  { id: 'palette', label: '設計' },
  { id: 'terminal', label: '終端' },
  { id: 'book-open', label: '閱讀' },
  { id: 'coffee', label: '咖啡' },
  { id: 'flame', label: '專注' },
  { id: 'heart', label: '喜愛' },
  { id: 'camera', label: '攝影' },
  { id: 'globe', label: '瀏覽' },
  { id: 'zap', label: '閃電' },
];

export const WORKSPACE_COLOR_OPTIONS: string[] = [
  '#38bdf8',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#14b8a6',
  '#6366f1',
  '#eab308',
];

export const WorkspaceIcon: React.FC<{ name: string; className?: string; color?: string }> = ({
  name,
  className = 'w-4 h-4',
  color,
}) => {
  const style = color ? { color } : undefined;
  switch (name) {
    case 'briefcase':
      return <Briefcase className={className} style={style} />;
    case 'gamepad-2':
      return <Gamepad2 className={className} style={style} />;
    case 'code-2':
      return <Code2 className={className} style={style} />;
    case 'graduation-cap':
      return <GraduationCap className={className} style={style} />;
    case 'music':
      return <Music className={className} style={style} />;
    case 'palette':
      return <Palette className={className} style={style} />;
    case 'rocket':
      return <Rocket className={className} style={style} />;
    case 'flame':
      return <Flame className={className} style={style} />;
    case 'heart':
      return <Heart className={className} style={style} />;
    case 'coffee':
      return <Coffee className={className} style={style} />;
    case 'terminal':
      return <Terminal className={className} style={style} />;
    case 'book-open':
      return <BookOpen className={className} style={style} />;
    case 'globe':
      return <Globe className={className} style={style} />;
    case 'camera':
      return <Camera className={className} style={style} />;
    case 'zap':
      return <Zap className={className} style={style} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} style={style} />;
  }
};
