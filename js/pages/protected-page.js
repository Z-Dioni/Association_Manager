import { requireAuth } from '../auth.js';
import { renderLayout } from '../ui.js';

export async function initialiserPageProtegee(pageActive, roles) {
  const profile = await requireAuth({ roles });
  if (!profile) {
    return null;
  }
  renderLayout(profile, pageActive);
  return profile;
}
