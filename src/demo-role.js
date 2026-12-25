import { warnOptional } from './error-feedback.js';
export const DEMO_ROLE_KEY='mes2-demo-role-preview-v1';
const validRoles=new Set(['operator','owner','admin']);
export function getDemoRole(fallback='admin'){
  try{const role=localStorage.getItem(DEMO_ROLE_KEY);return validRoles.has(role)?role:fallback}catch{return fallback}
}
export function setDemoRole(role){if(!validRoles.has(role))return;try{localStorage.setItem(DEMO_ROLE_KEY,role)}catch{warnOptional('demo-role: opcjonalna operacja nie powiodła się.');};window.dispatchEvent(new CustomEvent('mes2-demo-role-changed',{detail:{role}}))}
