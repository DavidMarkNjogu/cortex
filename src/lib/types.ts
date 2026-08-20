/* =====================================================================
   AI Toolkit — Type Definitions
   Ported from code.gs v4 "JARVIS"
   ===================================================================== */

export interface ProviderConfig {
  label: string;
  shape: 'google' | 'openai';
  prefix: string;
  free: boolean;
  base: string;
  get: string;
  needsAccount?: boolean;
}

export interface ApiKey {
  id: string;
  nickname: string;
  provider: string;
  key_value: string;       // encrypted at rest in DB
  model: string | null;
  candidate_models: string[];
  enabled: boolean;
  wins: number;
  fails: number;
  resting_until: string | null;
  created_at: string;
}

export interface ApiKeyForUI {
  id: string;
  nickname: string;
  provider: string;
  company: string;
  model: string;
  choices: number;
  masked: string;
  enabled: boolean;
  resting: boolean;
  wins: number;
  fails: number;
}

export interface BadModel {
  id: string;
  provider: string;
  model: string;
  key_id: string;
  marked_at: string;
}

export interface ActionLogEntry {
  id: string;
  action_type: string;
  risk_level: 'none' | 'low' | 'medium' | 'high';
  payload: Record<string, unknown>;
  status: 'proposed' | 'confirmed' | 'cancelled' | 'executed' | 'failed';
  created_at: string;
  executed_at: string | null;
}

export interface DiagnoseResult {
  kind: 'ok' | 'rest' | 'model' | 'billing' | 'temporary' | 'permanent';
  msg?: string;
  detail?: string;
}

export interface TryOnceResult {
  ok: boolean;
  text?: string;
  why?: string;
  rest?: boolean;
  billing?: boolean;
  healed?: string;
}

export interface DiscoverResult {
  ok: boolean;
  models?: string[];
  meta?: Record<string, ModelMeta>;
  chosen?: string;
  why?: string;
}

export interface ModelMeta {
  free?: boolean;
  chat?: boolean;
  declared?: boolean;
}

export interface KeyTestResult {
  nickname: string;
  status: 'working' | 'nocredit' | 'failed' | 'off';
  note: string;
}
