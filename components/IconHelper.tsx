import React from 'react';
import {
  Sparkles,
  MessageSquare,
  Video,
  Image as ImageIcon,
  Search,
  LayoutTemplate,
  Layers,
  Headphones,
  FileText,
  GraduationCap,
  Network,
  Database,
  MonitorPlay,
  Music,
  Globe,
  Box,
  Code2,
  PieChart,
  Zap,
  BrainCircuit,
  Rocket,
  Gauge,
  BookOpen
} from 'lucide-react';
import { ExecutionTier } from '../types';

export const getToolIcon = (name: string): React.ReactNode => {
  const lower = name.toLowerCase();
  if (lower.includes('standard') || lower.includes('chat') || lower.includes('quellen')) {
    return <MessageSquare size={18} />;
  }
  if (lower.includes('video')) return <Video size={18} />;
  if (lower.includes('bild') || lower.includes('imagen') || lower.includes('banana')) {
    return <ImageIcon size={18} />;
  }
  if (lower.includes('infografik') || lower.includes('grafik') || lower.includes('chart')) {
    return <PieChart size={18} />;
  }
  if (lower.includes('research') || lower.includes('suche') || lower.includes('recherche')) {
    return <Search size={18} />;
  }
  if (lower.includes('canvas') || lower.includes('layout')) return <LayoutTemplate size={18} />;
  if (lower.includes('lern') || lower.includes('kartei') || lower.includes('flashcard')) {
    return <Layers size={18} />;
  }
  if (lower.includes('audio') || lower.includes('podcast') || lower.includes('sprach')) {
    return <Headphones size={18} />;
  }
  if (lower.includes('bericht') || lower.includes('report') || lower.includes('dokument')) {
    return <FileText size={18} />;
  }
  if (lower.includes('quiz') || lower.includes('frage') || lower.includes('test')) {
    return <GraduationCap size={18} />;
  }
  if (lower.includes('mindmap') || lower.includes('mind map') || lower.includes('netz')) {
    return <Network size={18} />;
  }
  if (lower.includes('code') || lower.includes('analyse')) return <Code2 size={18} />;
  if (lower.includes('tabelle') || lower.includes('table') || lower.includes('daten')) {
    return <Database size={18} />;
  }
  if (lower.includes('präsent') || lower.includes('slide') || lower.includes('folie')) {
    return <MonitorPlay size={18} />;
  }
  if (lower.includes('musik') || lower.includes('music') || lower.includes('lyria')) {
    return <Music size={18} />;
  }
  if (lower.includes('workspace') || lower.includes('integration')) return <Globe size={18} />;
  if (lower.includes('skill') || lower.includes('gem') || lower.includes('custom')) {
    return <Box size={18} />;
  }
  if (lower.includes('notebook') || lower.includes('stud')) return <BookOpen size={18} />;
  return <Sparkles size={18} />;
};

export const getModeIcon = (title: string, tier?: ExecutionTier): React.ReactNode => {
  const lower = title.toLowerCase();
  if (lower.includes('auto')) return <Sparkles size={18} />;
  if (tier === 'fast' || lower.includes('fast') || lower.includes('hydrogen') || lower.includes('flash')) {
    return <Zap size={18} />;
  }
  if (tier === 'deep' || lower.includes('pro') || lower.includes('neon') || lower.includes('carbon')) {
    return <Rocket size={18} />;
  }
  if (lower.includes('think') || lower.includes('reason')) {
    return <BrainCircuit size={18} />;
  }
  return <Gauge size={18} />;
};
